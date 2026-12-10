import { readFileSync } from 'fs';
const src = readFileSync(process.argv[2], 'utf8');
const m = [...src.matchAll(/export \{([^}]*)\} from '\./g)];
console.log('blocks', m.length);
for (const x of m) {
  const names = x[1].split(',').map(s=>s.trim());
  const want = ['vec3','mix','float','frontFacing','uniform','uv','positionLocal','positionPrevious','normalWorld','normalView','screenUV','attribute','varying','texture','Fn','If','Loop','select','pow','cos','clamp','dot','normalize','float','int','fract','sin','abs','max','min','length','smoothstep','faceDirection','positionGeometry','materialColor','output','discard','vec4','vec2','step','saturate','hash','time','tbn'];
  const has = (n)=>names.some(k=>k===n||k.endsWith(' as '+n));
  console.log('missing:', want.filter(n=>!has(n)).join(' '));
}
