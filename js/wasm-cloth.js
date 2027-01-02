// WebAssembly acceleration for the in-house cloth constraint solver.
// The JS solver keeps its TypedArrays as the source of truth; once per
// substep we copy the hot arrays into the module's static buffers, run the
// constraint passes there, and copy the changed state back. If WebAssembly or
// the local .wasm file is unavailable, callers silently stay on the JS path.

let accelerator = null;
let initPromise = null;

function align(n, a) { return (n + a - 1) & ~(a - 1); }

class WasmCloth {
    constructor(ex, views, ptrs, n, m, bm) {
        this.ex = ex;
        this.v = views;
        this.p = ptrs;
        this.n = n;
        this.m = m;
        this.bm = bm;
    }

    load(s) {
        const v = this.v;
        v.px.set(s.px); v.py.set(s.py); v.pz.set(s.pz);
        v.ox.set(s.ox); v.oy.set(s.oy); v.oz.set(s.oz);
        v.iwEff.set(s.iwEff);
        v.sRest.set(s.sRest); v.sOrig.set(s.sOrig); v.sMul.set(s.sMul);
        v.sWa.set(s.sWa); v.sWb.set(s.sWb);
        v.si.set(s.si); v.sj.set(s.sj); v.sBroken.set(s.sBroken);
        v.sLambda.set(s.sLambda); v.sLimitLambda.set(s.sLimitLambda);
        v.bi.set(s.bi); v.bj.set(s.bj);
        v.bRest.set(s.bRest); v.bWa.set(s.bWa); v.bWb.set(s.bWb);
        v.bBroken.set(s.bBroken); v.bLambda.set(s.bLambda);
        this.hasDragBase = s._plasticAllow && s._dragBase?.length === this.m;
        if (this.hasDragBase) v.dragBase.set(s._dragBase);
    }

    store(s) {
        const v = this.v;
        s.px.set(v.px); s.py.set(v.py); s.pz.set(v.pz);
        s.ox.set(v.ox); s.oy.set(v.oy); s.oz.set(v.oz);
        s.sRest.set(v.sRest); s.bRest.set(v.bRest);
        s.sLambda.set(v.sLambda); s.sLimitLambda.set(v.sLimitLambda);
        s.bLambda.set(v.bLambda);
    }

    solveBend(bendStiff, reverse, maxCorrection) {
        const p = this.p;
        return this.ex.solveBend(
            p.px, p.py, p.pz, p.bi, p.bj, p.bRest, p.bBroken, p.bWa, p.bWb,
            this.bm, bendStiff, reverse ? 1 : 0, maxCorrection
        );
    }

    solveStructural(
        effStiff, compressionK, springDampV, plasticOn, plasticAllow,
        plasticRate, plasticThreshold, plasticRecovery, plasticMax, plasticYield,
        stretchCap, capNow, dead, sink, reverse, maxCorrection
    ) {
        const p = this.p;
        const dragBasePtr = this.hasDragBase ? p.dragBase : 0;
        return this.ex.solveStructural(
            p.px, p.py, p.pz, p.ox, p.oy, p.oz,
            p.si, p.sj, p.sRest, p.sOrig, p.sBroken, p.sMul, p.sWa, p.sWb, dragBasePtr,
            this.m, effStiff, compressionK, springDampV,
            plasticOn ? 1 : 0, plasticAllow ? 1 : 0, plasticRate, plasticThreshold,
            plasticRecovery, plasticMax, plasticYield,
            stretchCap, capNow, dead, sink, reverse ? 1 : 0, maxCorrection
        );
    }

    solveXPBD(compression, baseAlpha, bendAlpha, stretchCap, reverse, bendOn) {
        const p = this.p;
        return this.ex.solveXPBD(
            p.px, p.py, p.pz, p.iwEff,
            p.si, p.sj, p.sRest, p.sBroken, p.sMul, p.sLambda, p.sLimitLambda,
            p.bi, p.bj, p.bRest, p.bBroken, p.bLambda,
            this.m, this.bm, bendOn ? 1 : 0,
            compression, baseAlpha, bendAlpha, stretchCap, reverse ? 1 : 0
        );
    }

    dampXPBD(damping) {
        const p = this.p;
        this.ex.dampXPBD(
            p.px, p.py, p.pz, p.ox, p.oy, p.oz,
            p.iwEff, p.si, p.sj, p.sBroken, this.m, damping
        );
    }
}

class WasmAccelerator {
    constructor(ex) {
        this.ex = ex;
        this.memory = ex.memory;
        this.f32Base = align(ex.fbase(), 4);
        this.f64Base = align(ex.dbase(), 8);
        this.f32Cap = ex.f32cap();
        this.f64Cap = ex.f64cap();
    }

    create(solver) {
        const n = solver.n, m = solver.m, bm = solver.bm;
        const buf = this.memory.buffer;
        let off32 = 0, off64 = 0;
        const ptrs = {};
        const views = {};
        const alloc = (key, kind, len) => {
            if (kind === 'f32') {
                const ptr = this.f32Base + off32;
                if ((off32 >> 2) + len > this.f32Cap) throw new Error('wasm cloth f32 buffer full');
                off32 += len * 4;
                ptrs[key] = ptr;
                views[key] = new Float32Array(buf, ptr, len);
            } else if (kind === 'i32') {
                const ptr = this.f32Base + off32;
                if ((off32 >> 2) + len > this.f32Cap) throw new Error('wasm cloth i32 buffer full');
                off32 += len * 4;
                ptrs[key] = ptr;
                views[key] = new Int32Array(buf, ptr, len);
            } else if (kind === 'u8') {
                const ptr = this.f32Base + off32;
                if (off32 + len > this.f32Cap * 4) throw new Error('wasm cloth u8 buffer full');
                off32 += (len + 7) & ~7;
                ptrs[key] = ptr;
                views[key] = new Uint8Array(buf, ptr, len);
            } else {
                const ptr = this.f64Base + off64;
                if ((off64 >> 3) + len > this.f64Cap) throw new Error('wasm cloth f64 buffer full');
                off64 += len * 8;
                ptrs[key] = ptr;
                views[key] = new Float64Array(buf, ptr, len);
            }
        };

        alloc('px', 'f32', n); alloc('py', 'f32', n); alloc('pz', 'f32', n);
        alloc('ox', 'f32', n); alloc('oy', 'f32', n); alloc('oz', 'f32', n);
        alloc('iwEff', 'f32', n);
        alloc('sRest', 'f32', m); alloc('sOrig', 'f32', m); alloc('sMul', 'f32', m);
        alloc('sWa', 'f32', m); alloc('sWb', 'f32', m);
        alloc('si', 'i32', m); alloc('sj', 'i32', m); alloc('sBroken', 'u8', m);
        alloc('sLambda', 'f64', m); alloc('sLimitLambda', 'f64', m);
        alloc('bi', 'i32', bm); alloc('bj', 'i32', bm);
        alloc('bRest', 'f32', bm); alloc('bWa', 'f32', bm); alloc('bWb', 'f32', bm);
        alloc('bBroken', 'u8', bm); alloc('bLambda', 'f64', bm);
        alloc('dragBase', 'f32', m);

        return new WasmCloth(this.ex, views, ptrs, n, m, bm);
    }
}

/**
 * Start loading the local WASM module. Safe to call repeatedly; resolves to
 * null when the browser cannot run WebAssembly or the asset is missing.
 */
export function initWasmCloth() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
        if (typeof WebAssembly === 'undefined' || typeof fetch !== 'function') return null;
        try {
            const url = new URL('./wasm/cloth-solver.wasm', import.meta.url);
            const res = await fetch(url);
            if (!res.ok) throw new Error('wasm HTTP ' + res.status);
            const bytes = await res.arrayBuffer();
            const imports = { env: { abort() { throw new Error('wasm cloth abort'); } } };
            const { instance } = await WebAssembly.instantiate(bytes, imports);
            accelerator = new WasmAccelerator(instance.exports);
            return accelerator;
        } catch (err) {
            console.warn('[cloth] WebAssembly acceleration unavailable, using JS solver:', err);
            accelerator = null;
            return null;
        }
    })();
    return initPromise;
}

export function getWasmCloth() {
    return accelerator;
}
