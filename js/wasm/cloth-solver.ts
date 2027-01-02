// WebAssembly constraint kernels for the in-house cloth solver.
// Compiled with AssemblyScript; see README.md for the exact command.
// The JavaScript side owns the TypedArrays and copies them into these buffers
// once per substep. Keeping the math in f64 here mirrors JS number arithmetic
// while the arrays themselves remain f32/f64 like the JS solver.

const F32_CAP: usize = 2_000_000;
const F64_CAP: usize = 400_000;
const fbuf = new StaticArray<f32>(<i32>F32_CAP);
const dbuf = new StaticArray<f64>(<i32>F64_CAP);

export function fbase(): usize { return changetype<usize>(fbuf); }
export function dbase(): usize { return changetype<usize>(dbuf); }
export function f32cap(): i32 { return <i32>F32_CAP; }
export function f64cap(): i32 { return <i32>F64_CAP; }

@inline function ldf(p: usize, i: i32): f64 { return <f64>load<f32>(p + (<usize>i << 2)); }
@inline function stf(p: usize, i: i32, v: f64): void { store<f32>(p + (<usize>i << 2), <f32>v); }
@inline function ldi(p: usize, i: i32): i32 { return load<i32>(p + (<usize>i << 2)); }
@inline function ldu(p: usize, i: i32): u8 { return load<u8>(p + <usize>i); }
@inline function ld64(p: usize, i: i32): f64 { return load<f64>(p + (<usize>i << 3)); }
@inline function st64(p: usize, i: i32, v: f64): void { store<f64>(p + (<usize>i << 3), v); }

@inline function clampSym(v: f64, lim: f64): f64 {
    if (v > lim) return lim;
    if (v < -lim) return -lim;
    return v;
}

export function solveBend(
    px: usize, py: usize, pz: usize,
    bi: usize, bj: usize, bRest: usize, bBroken: usize, bWa: usize, bWb: usize,
    bm: i32, bendStiff: f64, reverse: i32, maxCorrection: f64
): f64 {
    let maxViol: f64 = 0;
    for (let kk = 0; kk < bm; kk++) {
        const k = reverse != 0 ? bm - 1 - kk : kk;
        if (ldu(bBroken, k) != 0) continue;
        const a = ldi(bi, k), b = ldi(bj, k);
        const wa = ldf(bWa, k), wb = ldf(bWb, k);
        if (wa == 0 && wb == 0) continue;
        const ax = ldf(px, a), ay = ldf(py, a), az = ldf(pz, a);
        const bx = ldf(px, b), by = ldf(py, b), bz = ldf(pz, b);
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const dist2 = dx * dx + dy * dy + dz * dz;
        if (dist2 < 1e-18) continue;
        const dist = Math.sqrt(dist2);
        const rest = ldf(bRest, k);
        if (dist >= rest) continue;
        const diff = (dist - rest) / dist * bendStiff;
        let cx = dx * diff, cy = dy * diff, cz = dz * diff;
        cx = clampSym(cx, maxCorrection);
        cy = clampSym(cy, maxCorrection);
        cz = clampSym(cz, maxCorrection);
        const viol = rest - dist;
        if (viol > maxViol) maxViol = viol;
        stf(px, a, ax + cx * wa); stf(py, a, ay + cy * wa); stf(pz, a, az + cz * wa);
        stf(px, b, bx - cx * wb); stf(py, b, by - cy * wb); stf(pz, b, bz - cz * wb);
    }
    return maxViol;
}

export function solveStructural(
    px: usize, py: usize, pz: usize,
    ox: usize, oy: usize, oz: usize,
    si: usize, sj: usize, sRest: usize, sOrig: usize, sBroken: usize,
    sMul: usize, sWa: usize, sWb: usize, dragBase: usize,
    m: i32, effStiff: f64, compressionK: f64, springDampV: f64,
    plasticOn: i32, plasticAllow: i32, plasticRate: f64, plasticThreshold: f64,
    plasticRecovery: f64, plasticMax: f64, plasticYield: f64,
    stretchCap: f64, capNow: f64, dead: f64, sink: f64,
    reverse: i32, maxCorrection: f64
): f64 {
    let maxViol: f64 = 0;
    for (let kk = 0; kk < m; kk++) {
        const k = reverse != 0 ? m - 1 - kk : kk;
        if (ldu(sBroken, k) != 0) continue;
        const a = ldi(si, k), b = ldi(sj, k);
        const wa = ldf(sWa, k), wb = ldf(sWb, k);
        if (wa == 0 && wb == 0) continue;
        const ax = ldf(px, a), ay = ldf(py, a), az = ldf(pz, a);
        const bx = ldf(px, b), by = ldf(py, b), bz = ldf(pz, b);
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const dist2 = dx * dx + dy * dy + dz * dz;
        if (dist2 < 1e-18) continue;
        const dist = Math.sqrt(dist2);
        let rest = ldf(sRest, k);

        if (plasticOn != 0) {
            if (plasticAllow != 0 && dragBase != 0 &&
                dist > ldf(dragBase, k) * plasticYield &&
                dist > rest * plasticThreshold) {
                rest += (dist - rest * plasticThreshold) * plasticRate;
                const cap = ldf(sOrig, k) * plasticMax;
                if (rest > cap) rest = cap;
                stf(sRest, k, rest);
            } else if (plasticRecovery > 0 && rest > ldf(sOrig, k)) {
                const orig = ldf(sOrig, k);
                rest -= (rest - orig) * plasticRecovery;
                if (rest < orig) rest = orig;
                stf(sRest, k, rest);
            }
        }

        const delta = dist - rest;
        if (delta < rest * dead && delta > -rest * dead) continue;

        const limit = rest * capNow;
        const lk = ldf(sMul, k) * effStiff;
        let cx: f64 = 0, cy: f64 = 0, cz: f64 = 0;
        let hardPull: i32 = 0;
        if (dist > limit) {
            hardPull = 1;
            let pull = (dist - limit) / dist;
            if (pull > 0.98) pull = 0.98;
            cx = dx * pull; cy = dy * pull; cz = dz * pull;
            stf(ox, a, ax - (ax - ldf(ox, a)) * sink);
            stf(oy, a, ay - (ay - ldf(oy, a)) * sink);
            stf(oz, a, az - (az - ldf(oz, a)) * sink);
            stf(ox, b, bx - (bx - ldf(ox, b)) * sink);
            stf(oy, b, by - (by - ldf(oy, b)) * sink);
            stf(oz, b, bz - (bz - ldf(oz, b)) * sink);
        } else if (delta < 0) {
            let comp = lk * compressionK;
            if (comp > 1) comp = 1;
            const diff = delta * (1 / dist) * comp;
            cx = dx * diff; cy = dy * diff; cz = dz * diff;
        } else {
            const strain = dist / rest;
            let lk2 = lk;
            if (strain > 1.015) {
                const t = (strain - 1.015) / (stretchCap - 1.015 + 1e-9);
                lk2 = lk + (1 - lk) * (t > 1 ? 1 : t);
            }
            if (lk2 > 1) lk2 = 1;
            const diff = delta * (1 / dist) * lk2;
            cx = dx * diff; cy = dy * diff; cz = dz * diff;
        }

        if (springDampV > 0) {
            const rvx = (ldf(px, b) - ldf(ox, b)) - (ldf(px, a) - ldf(ox, a));
            const rvy = (ldf(py, b) - ldf(oy, b)) - (ldf(py, a) - ldf(oy, a));
            const rvz = (ldf(pz, b) - ldf(oz, b)) - (ldf(pz, a) - ldf(oz, a));
            const dot = (rvx * dx + rvy * dy + rvz * dz) / dist2;
            cx += dx * dot * springDampV;
            cy += dy * dot * springDampV;
            cz += dz * dot * springDampV;
        }

        cx = clampSym(cx, maxCorrection);
        cy = clampSym(cy, maxCorrection);
        cz = clampSym(cz, maxCorrection);

        const viol = delta < 0 ? -delta : delta;
        if (viol > maxViol) maxViol = viol;

        stf(px, a, ax + cx * wa); stf(py, a, ay + cy * wa); stf(pz, a, az + cz * wa);
        stf(px, b, bx - cx * wb); stf(py, b, by - cy * wb); stf(pz, b, bz - cz * wb);

        if (hardPull != 0) {
            stf(ox, a, ldf(px, a)); stf(oy, a, ldf(py, a)); stf(oz, a, ldf(pz, a));
            stf(ox, b, ldf(px, b)); stf(oy, b, ldf(py, b)); stf(oz, b, ldf(pz, b));
        }
    }
    return maxViol;
}

export function solveXPBD(
    px: usize, py: usize, pz: usize, iw: usize,
    si: usize, sj: usize, sRest: usize, sBroken: usize, sMul: usize,
    sLambda: usize, sLimitLambda: usize,
    bi: usize, bj: usize, bRest: usize, bBroken: usize, bLambda: usize,
    m: i32, bm: i32, bendOn: i32, compression: f64,
    baseAlpha: f64, bendAlpha: f64, stretchCap: f64, reverse: i32
): f64 {
    let residual: f64 = 0;
    for (let phase = 0; phase < 2; phase++) {
        const bend = phase == 0;
        if (bend && bendOn == 0) continue;
        const count = bend ? bm : m;
        const ai = bend ? bi : si, bjPtr = bend ? bj : sj;
        const rests = bend ? bRest : sRest;
        const broken = bend ? bBroken : sBroken;
        const lambdas = bend ? bLambda : sLambda;
        for (let kk = 0; kk < count; kk++) {
            const k = reverse != 0 ? count - 1 - kk : kk;
            if (ldu(broken, k) != 0) continue;
            const a = ldi(ai, k), b = ldi(bjPtr, k);
            const wa = ldf(iw, a), wb = ldf(iw, b), ws = wa + wb;
            if (ws == 0) continue;
            const mul = bend ? 1 : ldf(sMul, k);
            if (mul <= 0) continue;
            const dx = ldf(px, b) - ldf(px, a);
            const dy = ldf(py, b) - ldf(py, a);
            const dz = ldf(pz, b) - ldf(pz, a);
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < 1e-24) continue;
            const dist = Math.sqrt(d2), rest = ldf(rests, k), C = dist - rest;
            let comp: f64 = 1;
            if (!bend && C < 0) {
                comp = compression > 0 ? compression : 0;
            }
            const compDen = comp == 0 ? 1 : comp;
            const alpha = bend ? bendAlpha : baseAlpha / (mul * compDen);
            const prev = ld64(lambdas, k);
            let next: f64 = (bend || comp > 0)
                ? prev + (-C - alpha * prev) / (ws + alpha)
                : 0;
            if (bend && next < 0) next = 0;
            let dl = next - prev;
            st64(lambdas, k, next);
            if (!bend) {
                const limitC = dist + ws * dl - rest * stretchCap;
                const previousLimit = ld64(sLimitLambda, k);
                let nextLimit = previousLimit - limitC / ws;
                if (nextLimit > 0) nextLimit = 0;
                dl += nextLimit - previousLimit;
                st64(sLimitLambda, k, nextLimit);
            }
            const scale = dl / dist;
            const ax = ldf(px, a), ay = ldf(py, a), az = ldf(pz, a);
            const bx = ldf(px, b), by = ldf(py, b), bz = ldf(pz, b);
            stf(px, a, ax - wa * dx * scale); stf(py, a, ay - wa * dy * scale); stf(pz, a, az - wa * dz * scale);
            stf(px, b, bx + wb * dx * scale); stf(py, b, by + wb * dy * scale); stf(pz, b, bz + wb * dz * scale);
            const error = (bend && next == 0 && C >= 0) ? 0 : Math.abs(C + alpha * next);
            if (error > residual) residual = error;
        }
    }
    return residual;
}

export function dampXPBD(
    px: usize, py: usize, pz: usize,
    ox: usize, oy: usize, oz: usize,
    iw: usize, si: usize, sj: usize, sBroken: usize,
    m: i32, damping: f64
): void {
    if (damping == 0) return;
    for (let k = 0; k < m; k++) {
        if (ldu(sBroken, k) != 0) continue;
        const a = ldi(si, k), b = ldi(sj, k);
        const wa = ldf(iw, a), wb = ldf(iw, b);
        if (wa + wb == 0) continue;
        const dx = ldf(px, b) - ldf(px, a);
        const dy = ldf(py, b) - ldf(py, a);
        const dz = ldf(pz, b) - ldf(pz, a);
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 1e-18) continue;
        const dot = ((ldf(px, b) - ldf(ox, b) - ldf(px, a) + ldf(ox, a)) * dx +
            (ldf(py, b) - ldf(oy, b) - ldf(py, a) + ldf(oy, a)) * dy +
            (ldf(pz, b) - ldf(oz, b) - ldf(pz, a) + ldf(oz, a)) * dz) / d2;
        const t = dot * damping / (wa + wb);
        stf(ox, a, ldf(ox, a) - wa * dx * t);
        stf(oy, a, ldf(oy, a) - wa * dy * t);
        stf(oz, a, ldf(oz, a) - wa * dz * t);
        stf(ox, b, ldf(ox, b) + wb * dx * t);
        stf(oy, b, ldf(oy, b) + wb * dy * t);
        stf(oz, b, ldf(oz, b) + wb * dz * t);
    }
}
