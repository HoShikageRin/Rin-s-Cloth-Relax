import * as THREE from 'three/webgpu';

// Work in one intact triangle's barycentric coordinates. Never share a new
// vertex across the opening. Cache topology, not deformed positions.
const templates = new Map();
function template(mask) {
    if (templates.has(mask)) return templates.get(mask);
    const corners = [[0, 0], [1, 0], [0, 1]], contour = [];
    for (let e = 0; e < 3; e++) {
        const a = corners[e], b = corners[(e+1)%3], c = corners[(e+2)%3];
        contour.push({x:a[0], y:a[1]});
        const kind = (mask >> (2*e)) & 3;
        if (!kind) continue;
        const profile = kind === 1 ? [[.24,.065],[.76,.065]] :
            [[.12,.04],[.26,.19],[.39,.025],[.55,.14],[.67,.035],[.81,.12],[.92,.025]];
        for (const [t, depth] of profile) {
            const coord = k => (a[k]*(1-t)+b[k]*t)*(1-depth)+c[k]*depth;
            contour.push({x:coord(0), y:coord(1)});
        }
    }
    const triangles = new globalThis.poly2tri.SweepContext(contour).triangulate().getTriangles();
    if (triangles.length !== contour.length-2) throw Error('Incomplete rim');
    const weights = triangles.flatMap(tri => tri.getPoints().map(({x,y}) => [1-x-y,x,y]));
    templates.set(mask, weights);
    return weights;
}

// Only replace front faces touching an opening. The original faces and
// particle IDs remain authoritative for simulation, history and later cuts.
export function rebuildRim(c, enabled = true) {
    const src = c.originalIndexList, idx = c.geometry.index, n = c.particles.length;
    if (c.rim) {
        for (const f of c.rim.faces) if (!c.cutFaces[f]) {
            for (let j=0;j<3;j++) idx.array[3*f+j] = src[3*f+j];
        }
        c.mesh.remove(c.rim.mesh);
        c.rim.mesh.geometry.dispose();
        c.rim = null;
        idx.needsUpdate = true;
    }
    if (!enabled || !globalThis.poly2tri || !c.cutFaces.some(Boolean)) return;
    const faces = [], vertices = [];
    try {
        const masks = new Map();
        for (let cut=0; cut<c.cutFaces.length; cut++) {
            if (!c.cutFaces[cut]) continue;
            for (let e=0; e<3; e++) {
                const a=src[3*cut+e], b=src[3*cut+(e+1)%3];
                const pair=c.facesOfEdge.get(Math.min(a,b)*n+Math.max(a,b));
                if (!pair || pair.length !== 2) continue;
                const f = pair[0] === cut ? pair[1] : pair[0];
                if (c.cutFaces[f]) continue;
                // Opposite winding on the intact side: b -> a.
                const side = src[3*f] === b ? 0 : src[3*f+1] === b ? 1 : 2;
                const kind = c.frayedFaces.has(cut) ? 2 : 1;
                masks.set(f, (masks.get(f) || 0) | (kind << (2*side)));
            }
        }
        for (const [f,mask] of masks) {
            faces.push(f);
            for (const w of template(mask)) vertices.push({offset:3*f, w});
        }
    } catch (err) {
        console.warn('Using original cloth edges', err);
        return;
    }
    if (!faces.length) return;
    const geometry = new THREE.BufferGeometry();
    for (const [key,size] of Object.entries({position:3,normal:3,prevPosition:3,uv:2,wetness:1})) {
        geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(vertices.length*size),size));
    }
    const mesh = new THREE.Mesh(geometry,c.mesh.material);
    mesh.frustumCulled = false;
    c.rim = {faces,vertices,mesh};
    updateRim(c,true);
    c.mesh.add(mesh);
    for (const f of faces) idx.array.fill(0,3*f,3*f+3);
    idx.needsUpdate = true;
}

export function updateRim(c, initial=false) {
    if (!c.rim) return;
    const {mesh,vertices} = c.rim, src=c.originalIndexList;
    mesh.material=c.mesh.material;
    mesh.castShadow=c.mesh.castShadow;
    mesh.receiveShadow=c.mesh.receiveShadow;
    mesh.renderOrder=c.mesh.renderOrder;
    const dst=mesh.geometry.attributes;
    for (const name of ['position','prevPosition','wetness','uv','normal']) {
        if (!c.geometry.attributes[name]) continue;
        if (!initial && name==='uv') continue;
        const input=c.geometry.attributes[name].array, out=dst[name], size=out.itemSize;
        let i=0;
        for (const {offset:o,w} of vertices) {
            for (let j=0;j<size;j++) out.array[i++] = w[0]*input[src[o]*size+j] +
                w[1]*input[src[o+1]*size+j] + w[2]*input[src[o+2]*size+j];
        }
        out.needsUpdate=true;
    }
    if (!c.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
    mesh.geometry.boundingSphere=null;
}
