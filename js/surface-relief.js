// Tile coordinates are in turns. Relief is in texel heights at 256 px/tile.
const turn = 2 * Math.PI;
const { abs, floor, min, max, sqrt, exp } = Math;
const sin = x => Math.sin(turn * x);
const cos = x => Math.cos(turn * x);
const frac = x => x - floor(x);
const local = x => frac(x + 0.5) - 0.5;
const sq = x => x * x;
const bell = x => exp(-x * x);
const radius = (x, y) => sqrt(x*x + y*y);
const mix = (a,b,t) => a + (b-a)*t;
const smooth = t => t*t*(3-2*t);
const ramp = t => smooth(min(1,max(0,t)));
const cord = (x, width) => sqrt(max(0, 1 - sq(x / width)));

// Wrap lattice indices, not the noise result: both edges share the same features.
function hash(x, y, w, h) {
    x = (x % w + w) % w;
    y = (y % h + h) % h;
    let n = Math.imul(x + 19, 374761393) ^ Math.imul(y + 71, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(u,v,w,h=w) {
    const x=u*w, y=v*h, i=floor(x), j=floor(y), a=smooth(x-i);
    return mix(mix(hash(i,j,w,h),hash(i+1,j,w,h),a),
        mix(hash(i,j+1,w,h),hash(i+1,j+1,w,h),a),smooth(y-j)) - 0.5;
}
function grain(u,v) { return noise(u,v,112); }
function cloud(u,v) { return noise(u,v,4)*0.64 + noise(u,v,9)*0.26 + noise(u,v,19)*0.1; }

// Distances to the nearest two irregular seeds give rounded grains and creases.
function cell(u,v,n) {
    const x=u*n, y=v*n;
    let first=10, second=10, id=0;
    for(let j=floor(y)-1;j<=floor(y)+1;j++) for(let i=floor(x)-1;i<=floor(x)+1;i++) {
        const a=hash(i,j,n,n), b=hash(j+7,i+3,n,n);
        const d=sq(x-i-0.22-0.56*a)+sq(y-j-0.22-0.56*b);
        if(d<first) { second=first; first=d; id=a; }
        else if(d<second) second=d;
    }
    return { edge:sqrt(second)-sqrt(first), d:sqrt(first), id };
}

// Warp/weft crowns swap height at crossings. A twill floats over several picks.
function weave(x,y,width=0.49,over=cos(x/2)*cos(y/2),strands=1) {
    const a=cord(local(x),width), b=cord(local(y),width);
    const warp=a*(1+0.28*over+0.06*cos(strands*x+y));
    const weft=b*(1-0.28*over+0.06*cos(strands*y-x));
    return max(warp,weft)+0.13*min(warp,weft);
}
function twill(x,y) { return weave(x,y,0.52,cos((x-y)/4),3); }
function loops(x,y) {
    const s=abs(local(x)), t=local(y);
    const loop=cord(s-0.24+0.115*sin(t),0.122);
    return loop*(1+0.24*cos(t)+0.09*sin(3*t+2*s)) + 0.42*cord(local(y-0.5),0.16)*bell(s*4);
}
function cable(u,v) {
    const x=local(u*2), y=v*2;
    const strand = side => {
        const d=x+side*0.173*sin(y);
        return cord(d,0.155)*(3.6+side*1.15*cos(y)+0.55*loops(d*9,6*y+side*3*d)+0.19*cos(28*d+3*y));
    };
    return max(strand(1),strand(-1))+1.6*loops(u*12,v*8)*ramp((abs(x)-0.3)*10);
}
function hexEdge(u,v,n,m) {
    const x=u*n, y=v*m;
    const face=(a,b)=>max(abs(a),0.5*abs(a)+1.5*abs(b));
    return 0.5-min(face(local(x),local(y)),face(local(x-0.5),local(y-0.5)));
}
const squareEdge=(u,v)=>min(abs(local(4*u)),abs(local(4*v)));
const honeyEdge=(u,v)=>hexEdge(u,v,5,3);
function quilt(u,v,button) {
    const x=local(2*(u+v)), y=local(2*(u-v));
    const dome=sqrt(abs(sin(x/2)*sin(y/2)));
    const seam=bell(x*22)+bell(y*22);
    if (!button) return 8*dome-1.6*seam;
    const r=radius(x,y);
    return 13*dome-seam-4*bell(r*5)+4*ramp((0.085-r)*45)-bell(65*(r-0.052))
        +0.75*bell(r*4)*sin(2*Math.atan2(y,x)/Math.PI+2*r);
}
function hide(u,v,n) {
    const {edge,d}=cell(u+0.24*cloud(u,v)/n,v+0.32*noise(v,u,17)/n,n);
    return (2.4*ramp(edge*5)-1.4*d+0.38*grain(u,v))*10/n;
}
function crease(u,v,n) { return cell(u+noise(u,v,12)*0.023,v+noise(v,u,9)*0.023,n).edge; }
function fibres(u,v) { return noise(u+0.009*sin(4*v+sin(3*u)),v,96,11); }
function tuft(u,v) { return 2.8*bell(cell(u,v,13).d*2.5)+1.6*noise(u,v,35)+0.65*grain(u,v); }
function rings(u,v) { return radius(sin(u/2),sin(v/2))/Math.PI; }

const relief = {
    weave: (u,v)=>5*weave(6*u,6*v),
    square_weave: (u,v)=>6*weave(4*u,4*v,0.46,cos(2*u)*cos(2*v),5),
    stripe: (u,v)=>3*cos(5*v)+0.4*cos(10*v),
    twill: (u,v)=>4*twill(12*u,12*v)+1.6*cos(3*(u-v))+0.45*grain(u,v),
    herringbone: (u,v)=>{
        const chevron=cos(3*v-1.5*abs(local(2*u)));
        return 4*weave(12*u,12*v,0.52,chevron,3)+1.8*chevron;
    },
    basket: (u,v)=>5*weave(4*(u+v),4*(v-u),0.48,cos(2*(u+v))*cos(2*(v-u)),3),
    knit: (u,v)=>5*loops(4*u,4*v)+0.38*fibres(u,v),
    corduroy: (u,v)=>5*cord(local(6*u),0.46)+0.88*fibres(u,v),
    flax: (u,v)=>3.3*weave(10*u+0.22*noise(u,v,4),10*v+0.3*noise(v,u,5),0.46)+1.6*noise(u,v,38,4)+grain(u,v)*0.45,
    cashmere: (u,v)=>2.8*cloud(u,v)+1.1*noise(u,v,31,13)+0.4*fibres(u,v),
    noise: (u,v)=>1.2*grain(u,v),
    stone: (u,v)=>3.5*bell(2*cell(u,v,16).d)+1.7*noise(u,v,36)+0.72*grain(u,v),
    washed_cotton: (u,v)=>2.5*weave(10*u+cloud(u,v),10*v+cloud(v,u))+4*cloud(u,v)+0.67*grain(u,v),
    polyester: (u,v)=>0.96*weave(16*u,16*v,0.55)+0.18*cos(48*u),
    tr_blend: (u,v)=>1.9*twill(20*u,20*v)+0.58*cos(5*(u-v)),
    worsted_wool: (u,v)=>2.8*twill(16*u,-16*v)+0.87*cos(4*(u+v))+0.65*fibres(u,v),
    batik: (u,v)=>1.3*weave(14*u,14*v)-3.4*bell(crease(u,v,5)*20)-0.93*bell(crease(v,u,11)*12),
    tie_dye: (u,v)=>2.8*sin(9*rings(u,v)+0.85*cloud(u,v))+1.6*weave(10*u,10*v),
    gauze: (u,v)=>3*weave(7*u+0.08*sin(7*v),8*v,0.15,cos(7*u)*cos(4*v),7),
    felt: (u,v)=>2.3*noise(u,v,18)+0.68*(fibres(u,v)+fibres(v,u))+0.6*grain(u,v),
    fluff: (u,v)=>2.7*noise(u,v,46,7)+1.45*fibres(u+0.024*sin(4*v),v),
    leather: (u,v)=>hide(u,v,21),
    real_leather: (u,v)=>0.64*hide(u+0.022*noise(u,v,9),v+0.021*noise(v,u,12),14)+0.48*hide(v,u,30)+3*cloud(u,v)+0.32*grain(u,v),
    suede: (u,v)=>3*noise(u,v,6,3)+0.7*noise(u,v,68,24)+0.46*grain(u,v),
    wrinkle: (u,v)=>4*abs(noise(u,v,8,4)+0.24*noise(u,v,17))+2*abs(sin(4*v+1.8*cloud(u,v))),
    diamond: (u,v)=>quilt(u,v,false),
    puffyQuilt: (u,v)=>quilt(u,v,true),
    vinyl_banner: (u,v)=>1.65*weave(8*u,8*v,0.57)+0.37*grain(u,v),
    bubble_wrap: (u,v)=>{
        const r=radius(local(4*u+0.5*Math.round(4*v)),local(4*v));
        return 10*cord(r,0.405)-1.7*bell((r-0.43)*42);
    },
    plastic_wrap: (u,v)=>2.5*bell(local(4*u+0.95*cloud(u,v)+2*v)*16)+0.7*abs(sin(9*u+3*v+noise(u,v,6))),
    rice_paper: (u,v)=>2*cloud(u,v)+1.6*max(0,noise(u+v,v,84,5)-0.19)+1.2*max(0,fibres(v,u)-0.23)+0.33*grain(u,v),
    carbon: (u,v)=>4.6*weave(8*u,8*v,0.51,cos(2*(u+v)),7),
    oxford: (u,v)=>3.9*weave(6*u,8*v,0.52,cos(3*u)*cos(4*v),2)+0.45*cos(12*u),
    sateen: (u,v)=>2*weave(10*u,10*v,0.55,0.55+0.65*cos(2*u-4*v),2)+0.55*cos(2*u-4*v),
    jersey: (u,v)=>2.45*loops(8*u,7*v),
    rib_knit: (u,v)=>2.6*cos(4*u)+2.4*loops(12*u,6*v),
    cable_knit:cable,
    hook: (u,v)=>{
        const x=local(5*u+0.5*Math.round(6*v)), y=local(6*v);
        return 3.4*cord(radius(x,y*0.87)-0.315,0.108)*(1+0.18*cos(5*x+3*y))+1.2*cord(local(6*v-0.5),0.07);
    },
    plisse: (u,v)=>11*abs(local(6*u))+1.1*sin(6*u),
    tweed: (u,v)=>3.5*twill(8*u,8*v)+2.4*noise(u,v,23,15)+1.15*grain(u,v),
    devore: (u,v)=>ramp(0.5+3*cloud(u,v)+0.46*cos(2*u+sin(2*v)))*(3+2.8*weave(8*u,8*v)+fibres(u,v)),
    glitter: (u,v)=>{const {d,id}=cell(u,v,22);return id>0.42 ? ramp((0.36-d)*12)*(1.3+id+0.85*sin(22*u+id)) : 0;},
    fleece:tuft,
    habotai: (u,v)=>1.7*weave(10*u,10*v,0.56)+2.6*cloud(u,v),
    silk_habotai: (u,v)=>1.15*weave(18*u,18*v,0.53)+0.16*fibres(u,v),
    mesh: (u,v)=>6*weave(4*u,4*v,0.184),
    hex: (u,v)=>5*cord(honeyEdge(u,v),0.14),
    tulle: (u,v)=>2.4*cord(hexEdge(u,v,9,6),0.085),
    mesh_fine: (u,v)=>2.35*weave(12*u,12*v,0.22),
    fishnet: (u,v)=>4.6*weave(4*u+3*v,4*u-3*v,0.095,cos(4*u)*cos(3*v)),
    duck_canvas: (u,v)=>4.1*weave(8*u,8*v,0.54,cos(4*u)*cos(4*v),3)+0.54*grain(u,v),
    banner_mesh: (u,v)=>4.1*weave(5*u,8*v,0.29,cos(5*u)*cos(4*v),3),
    aluminium: (u,v)=>5*abs(noise(u,v,9)+0.45*noise(u,v,19))+4*crease(u,v,7)+1.5*crease(v,u,16),
    bamboo: (u,v)=>5*cord(local(6*v),0.49)+0.57*noise(u,v,3,75)+2.8*cord(local(2*u+0.012*sin(3*v)),0.026)*cos(3*v),
    cork: (u,v)=>{const {edge,id}=cell(u,v,15);return (1.6*id+1)*ramp(edge*6)+1.3*noise(u,v,46)+0.45*grain(u,v);},
    perforated: (u,v)=>-3.2*ramp((0.31-radius(local(7*u),local(7*v)))*14)
};
relief.mesh_solid=relief.mesh;
relief.hex_solid=relief.hex;

// Reuse lattice corners across texels. Duplicate the first column and row at the seam.
const detailTiles = new Map();
function detailNoise(u,v,w,h=w) {
    const stride=w+1, key=w*256+h;
    let tile=detailTiles.get(key);
    if(!tile) {
        tile=new Float32Array(stride*(h+1));
        for(let j=0;j<=h;j++) for(let i=0;i<=w;i++) tile[j*stride+i]=hash(i,j,w,h)-0.5;
        detailTiles.set(key,tile);
    }
    const x=frac(u)*w, y=frac(v)*h, i=floor(x), j=floor(y), k=j*stride+i, t=smooth(x-i);
    return mix(mix(tile[k],tile[k+1],t),mix(tile[k+stride],tile[k+stride+1],t),smooth(y-j));
}
// Overlay heights: use periodic phases, or fade a local feature before its cell ends.
function wavelet(x,y,frequency) {
    const d=radius(local(x),local(y));
    return cos(frequency*d)*ramp((0.49-d)*4.5);
}
function stitch(x,y) {
    const d=local(x), t=local(y);
    return bell(d*14)*(1.6*bell(t*3.6)-1.9)-0.7*bell(d*8);
}
function crochetLink(x,y) {
    const t=local(y), s=local(x+0.12*sin(t));
    const oval=radius(s*(1+0.28*sin(t)),t*0.68);
    return bell(18*(oval-0.254))*(1.8+0.48*sin(t)+0.2*cos(5*s+4*t));
}
function shingle(x,y) {
    const s=local(x), lip=1.32-1.68*s*s-y;
    return ramp(y*1.5)*ramp(lip*12)*ramp((0.5-abs(s))*14)
        *(2.5+0.9*bell(s*12)+0.38*bell((lip-0.14)*17));
}
const details = {
    sand:(u,v)=>{
        const grit=detailNoise(u+0.31,v,124);
        return 1.55*grit+1.18*max(0,grit)+0.65*detailNoise(u-v,v,73);
    },
    fiber:(u,v)=>{
        const y=v+0.012*sin(2*u+0.4*sin(4*v))+0.018*detailNoise(u,v,5,8);
        return 1.9*detailNoise(u,y,6,98)+0.85*detailNoise(u,y,3,43)+0.24*cos(83*y+2*u);
    },
    cloud:(u,v)=>{
        const x=u+0.13*detailNoise(v,u,3), y=v+0.1*detailNoise(u,v,4);
        return 15*detailNoise(x,y,4)+5*detailNoise(x,y,7)+1.6*detailNoise(x,y,13);
    },
    crack:(u,v)=>{
        const d=cell(u+0.021*detailNoise(u,v,21),v+0.013*detailNoise(v,u,27),7).edge;
        return -3.6*bell(13*d)+0.52*bell(15*(d-0.125))+0.57*detailNoise(u,v,112);
    },
    ripple:(u,v)=>2.3*wavelet(u-0.34,v-0.43,12)+1.65*wavelet(u-0.72,v-0.77,16)
        +1.25*wavelet(u-0.83,v-0.16,10),
    cellular:(u,v)=>{
        const {edge,d}=cell(u+v,v,10);
        return 1.7*ramp(edge*6)+1.2*bell((edge-0.12)*12)+1.7*bell(d*5);
    },
    wood:(u,v)=>{
        const y=v+0.024*sin(u)+0.035*detailNoise(u,v,4,7), r=radius(local(u)*0.62,local(y));
        const ring=15*y+0.86*bell(8*r)*sin(y);
        return 0.95*cos(ring)-1.35*bell(7*local(ring-0.35))+0.85*detailNoise(u,y,4,83)
            +1.5*bell(9*r)*cos(33*r);
    },
    marble:(u,v)=>{
        const vein=2*u-v+1.18*detailNoise(u,v,4)+0.36*detailNoise(v,u,9)+0.09*detailNoise(u,v,24);
        return 2.25*bell(10*local(vein))+1.2*bell(19*local(vein+0.48*detailNoise(v,u,6)))+3*detailNoise(u,v,5);
    },
    rusty:(u,v)=>{
        const wear=detailNoise(u,v,6)+0.54*detailNoise(v,u,15)+0.33*detailNoise(u,v,41);
        return ramp(9*wear)*(2.2+1.65*detailNoise(u,v,112))+0.93*bell(16*wear);
    },
    weaveNode:(u,v)=>{
        const x=10*u, y=10*v, a=local(x), b=local(y), over=cos(x/2)*cos(y/2);
        return 0.78*(bell(9*a)+bell(9*b))+2.3*bell(4*radius(a,b))*cos(2*(a+b*over));
    },
    quilted:(u,v)=>{
        const x=4*u+0.09*sin(3*v), y=3*v+0.09*sin(4*u);
        return 5.5*sq(sin(x/2)*sin(y/2))+stitch(x,9*y)+stitch(y,7*x);
    },
    velvet_pile:(u,v)=>{
        const x=u+0.022*detailNoise(v,u,7), nap=detailNoise(x,v,93,39);
        return (1.5+0.88*detailNoise(u,v,8))*nap+0.52*detailNoise(v,x,102)+1.8*detailNoise(u,v,12);
    },
    corduroy_soft:(u,v)=>{
        const x=u+0.002*sin(3*v), gap=local(14*x);
        return -2.25*bell(5*gap)+(1-0.78*bell(6*gap))*detailNoise(x,v,97,21);
    },
    mesh_fine:(u,v)=>{
        const x=local(14*(u+v)), y=local(14*(u-v));
        return -1.55*ramp((0.384-radius(x,y))*8)+0.4*cos(28*u)*cos(28*v);
    },
    hook:(u,v)=>max(crochetLink(8*u,6*v),crochetLink(8*u+0.5,6*v+0.5)),
    cable_knit:(u,v)=>{
        const x=local(5*u), y=3*v, a=0.19*sin(y), h=0.65*cos(y);
        const left=bell(9*(x-a))*(2+h+0.32*cos(11*x-6*y));
        const right=bell(9*(x+a))*(2-h+0.32*cos(11*x+6*y));
        return max(left,right)+0.52*bell(10*(abs(x)-0.38));
    },
    snake:(u,v)=>{
        const y=v*12, j=floor(y), x=9*u+j*0.5;
        return max(shingle(x,y-j),shingle(x+0.5,y-j+1));
    },
    leaves:(u,v)=>{
        const y=local(3*v), x=abs(local(4*u+0.21*sin(y)));
        const blade=ramp(18*(0.38*cos(y/2)-x))*ramp((0.5-abs(y))*12);
        const branch=local(7*y+4*x+5*x*x);
        return blade*(0.86+2.1*bell(34*x)+1.23*bell(8*branch)+0.42*bell(7*local(3*branch-9*x)));
    },
    camouflage:(u,v)=>{
        const patches=detailNoise(u,v,5,8)+0.45*detailNoise(u,v,12,19)+0.15*detailNoise(v,u,31);
        return 1.6*ramp(24*(patches+0.19))+1.8*ramp(24*(patches-0.07))+1.4*ramp(26*(patches-0.27));
    },
    rain_streak:(u,v)=>{
        const x=23*u+0.31*sin(v)+0.08*sin(3*v), i=Math.round(x), seed=hash(i,0,23,1);
        const t=frac(2*v+seed+2*u), d=local(x), len=0.29+0.6*seed;
        return ramp((0.47-abs(d))*10)*ramp(t*12)*ramp(26*(len-t))
            *(1.5*bell(9*d)*t/len+2.6*bell(4.5*d)*bell(19*(len-t-0.06)));
    },
    sandstone:(u,v)=>{
        const bed=v+0.043*sin(u)+0.032*detailNoise(u,v,4,6);
        return 1.9*detailNoise(u,bed,3,33)+0.73*detailNoise(u,v,112)-1.3*bell(10*local(8*bed+0.34*sin(3*u)));
    },
    crumple:(u,v)=>{
        const fold=detailNoise(u,v,7)+0.33*detailNoise(v,u,13), cross=detailNoise(u+v,v,11);
        return 7*abs(fold)-1.43*bell(22*fold)+3.4*abs(cross)+0.8*bell(17*cross);
    },
    glitter:(u,v)=>{
        const x=u*36, y=v*36, i=floor(x), j=floor(y), seed=hash(i,j,36,36);
        if(seed<0.56) return 0;
        const a=frac(x)-0.25-0.5*hash(j,i+7,36,36), b=frac(y)-0.25-0.5*hash(i+3,j,36,36);
        return ramp(16*(0.24-max(abs(a),abs(b))))*(1.8+4*a*sin(seed)+4*b*cos(seed));
    },
    honeycomb:(u,v)=>{
        const edge=hexEdge(v,u,9,5);
        return -1.9*ramp((edge-0.065)*8)+0.65*bell(21*(edge-0.075));
    },
    fleece:(u,v)=>{
        const curl=detailNoise(u,v,47), bunch=detailNoise(u+0.012*curl,v,17);
        return 2.6*ramp(2.9*(bunch+0.21))+1.1*curl+0.88*abs(detailNoise(v,u,93))+0.62*bell(11*curl);
    }
};

// Open and solid meshes share the same cross section. Only open meshes cut out pixels.
export function surfacePixels(name, overlay=false) {
    const sample=(overlay ? details : relief)[name];
    if (!sample) throw new Error(`Unknown surface: ${name}`);
    const size=256, mask=size-1;
    const heights=new Float32Array(size*size);
    const normal=new Uint8ClampedArray(size*size*4);
    const alpha=(!overlay && (name==='mesh' || name==='hex')) ? new Uint8ClampedArray(normal.length) : null;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
        const u=(x+0.5)/size, v=(y+0.5)/size, i=y*size+x;
        heights[i]=sample(u,v);
        if(alpha) {
            const margin=name==='mesh' ? (0.184-squareEdge(u,v))/4 : (0.14-honeyEdge(u,v))/5;
            const coverage=255*ramp(0.5+margin*size);
            alpha[4*i]=alpha[4*i+1]=alpha[4*i+2]=coverage;
            alpha[4*i+3]=255;
        }
    }
    // CanvasTexture flips Y on upload. Negate the U slope, keep the canvas Y slope.
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
        const i=(y*size+x)*4;
        const dx=(heights[y*size+((x-1)&mask)]-heights[y*size+((x+1)&mask)])*0.5;
        const dy=(heights[((y+1)&mask)*size+x]-heights[((y-1)&mask)*size+x])*0.5;
        const k=127.5/sqrt(1+dx*dx+dy*dy);
        normal[i]=127.5+k*dx; normal[i+1]=127.5+k*dy;
        normal[i+2]=127.5+k; normal[i+3]=255;
    }
    return { size, normal, alpha };
}
