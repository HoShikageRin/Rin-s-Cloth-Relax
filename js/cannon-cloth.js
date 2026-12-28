// Cannon.js 0.6.2 GSSolver adapter. Cloth nodes have no angular degrees of
// freedom. Supply translational rows directly instead of allocating two rigid
// bodies' contact Jacobians per edge or doing all-pairs collision detection.
class Node {
    constructor(C) {
        this.velocity = new C.Vec3();
        this.vlambda = new C.Vec3();
    }
    updateSolveMassProperties() { /* effective inverse mass already includes pins */ }
}

class DistanceRow {
    constructor() {
        this.enabled = true;
        this.a = this.b = null;
        this.x = this.y = this.z = this.rhs = this.eps = 0;
        this.minForce = -Infinity;
        this.maxForce = Infinity;
    }
    computeB() { return this.rhs; }
    computeC() { return this.a.invMass + this.b.invMass + this.eps; }
    computeGWlambda() {
        const a = this.a.vlambda, b = this.b.vlambda;
        return (b.x-a.x)*this.x + (b.y-a.y)*this.y + (b.z-a.z)*this.z;
    }
    addToWlambda(impulse) {
        const a = this.a.vlambda, b = this.b.vlambda;
        const da = impulse*this.a.invMass, db = impulse*this.b.invMass;
        a.x -= da*this.x; a.y -= da*this.y; a.z -= da*this.z;
        b.x += db*this.x; b.y += db*this.y; b.z += db*this.z;
    }
}

export class CannonCloth {
    constructor(n) {
        const C = globalThis.CANNON;
        this.solver = new C.GSSolver();
        this.bodies = Array.from({length:n}, () => new Node(C));
        this.pool = [];
    }

    solve(s, pl, h, iterations, cap, stiffness) {
        const {solver, bodies, pool} = this;
        solver.iterations = iterations;
        solver.removeAllEquations();
        // Shared force/ground prediction has already advanced the positions.
        // Solve for velocity *corrections* about that prediction, not another
        // full step. This also leaves the Verlet history valid on engine swaps.
        for (let i=0; i<s.n; i++) {
            bodies[i].invMass = s.iwEff[i];
            bodies[i].velocity.set(0,0,0);
        }
        const stretchSoftness = s.xpbdCompliance(stiffness)/(h*h);
        const bendSoftness = 8*s.xpbdCompliance(pl.bend*0.05)/(h*h);
        let count = 0, residual = 0;
        for (const bend of [true,false]) {
            if (bend && pl.bend <= 0.001) continue;
            const ai=bend?s.bi:s.si, bj=bend?s.bj:s.sj;
            const rests=bend?s.bRest:s.sRest, broken=bend?s.bBroken:s.sBroken;
            for (let k=0; k<rests.length; k++) {
                if (broken[k]) continue;
                const i=ai[k], j=bj[k], a=bodies[i], b=bodies[j];
                if (!a.invMass && !b.invMass) continue;
                const x=s.px[j]-s.px[i], y=s.py[j]-s.py[i], z=s.pz[j]-s.pz[i];
                const d=Math.sqrt(x*x+y*y+z*z), rest=rests[k];
                if (d<1e-12 || (bend && d>=rest)) continue;
                const mul=bend?1:s.sMul[k]*(d<rest?pl.compression:1);
                if (mul<=0) continue;
                const row=pool[count] || (pool[count]=new DistanceRow());
                count++;
                row.a=a; row.b=b;
                row.x=x/d; row.y=y/d; row.z=z/d;
                row.minForce=bend?0:-Infinity;
                // A dragged point can demand incompatible lengths near pins.
                // Keep a little compliance instead of turning a whole patch
                // rigid, and spread large errors over multiple linearizations.
                row.eps=bend?bendSoftness:stretchSoftness/mul;
                if (!bend && d>rest*cap) {
                    row.eps=Math.min(row.eps,0.02*(a.invMass+b.invMass));
                }
                const correction=0.8*(d-rest);
                row.rhs=-Math.max(-0.5*rest,Math.min(0.5*rest,correction))/h;
                residual=Math.max(residual,Math.abs(d-rest));
                solver.addEquation(row);
            }
        }
        const used=solver.solve(h,this);
        // Many rows can push the same node. Limit the combined correction,
        // then split off excess displacement so Verlet won't launch the node
        // on the next substep. Small motions keep their original velocity.
        const cell=s.cloth.baseRestLength || 0.03;
        const maxPush=0.75*cell;
        const maxTravel=Math.min(pl.maxVelocity,0.45*cell)*h*300;
        for (let i=0; i<s.n; i++) {
            if (!s.iwEff[i]) continue;
            const v=bodies[i].velocity;
            const v2=v.x*v.x+v.y*v.y+v.z*v.z;
            const scale=v2*h*h>maxPush*maxPush ? maxPush/Math.sqrt(v2) : h;
            s.px[i]+=scale*v.x; s.py[i]+=scale*v.y; s.pz[i]+=scale*v.z;
            const dx=s.px[i]-s.ox[i], dy=s.py[i]-s.oy[i], dz=s.pz[i]-s.oz[i];
            const d2=dx*dx+dy*dy+dz*dz;
            if (d2>maxTravel*maxTravel) {
                const keep=maxTravel/Math.sqrt(d2);
                s.ox[i]=s.px[i]-keep*dx;
                s.oy[i]=s.py[i]-keep*dy;
                s.oz[i]=s.pz[i]-keep*dz;
            }
        }
        this.passes=count?Math.min(iterations,used+1):0;
        return residual;
    }
}
