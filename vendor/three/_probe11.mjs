import { pathToFileURL } from "url";
const w = await import(pathToFileURL(process.argv[2]).href);
const t = await import(pathToFileURL(process.argv[3]).href);
const bn = new w.MeshBasicNodeMaterial();
console.log("basic flags:", bn.isMeshBasicMaterial, bn.isNodeMaterial, bn.isMeshBasicNodeMaterial);
const tn = new w.MeshToonNodeMaterial();
console.log("toon flags:", tn.isMeshToonMaterial, tn.isMeshToonNodeMaterial);
const pn = new w.MeshPhysicalNodeMaterial();
console.log("phys flags:", pn.isMeshPhysicalMaterial, pn.isMeshPhysicalNodeMaterial);
const sn = new w.MeshStandardNodeMaterial();
console.log("std flags:", sn.isMeshStandardMaterial, sn.isMeshStandardNodeMaterial);
console.log("TSL keys sample:", Object.keys(t).length);
for (const k of ["texture","uv","uniform","vec2","vec3","vec4","dot","mix","float","normalize","clamp","pow","cos","abs","mul","select","greaterThan","fract","sin","length","min","max","Loop","If","Fn","normalView","positionViewDirection","frontFacing","TBNViewMatrix","materialOpacity","materialColor","screenSize","output","attribute","varying","time","smoothstep","step","sqrt","oneMinus","div","sub","add","mul","vec2","materialReference","textureSize","RGBAFormat","Vector2","Color"])
  if (t[k]===undefined) console.log("MISS", k);
console.log("materialOpacity type:", t.materialOpacity.constructor.name);
console.log("vector2 uniform:", typeof t.uniform(new w.Vector2(1,1)).value);
