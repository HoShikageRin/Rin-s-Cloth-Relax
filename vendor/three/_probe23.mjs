import { pathToFileURL } from "url";
const W = await import(pathToFileURL(process.argv[2]).href);
const T = await import(pathToFileURL(process.argv[3]).href);
// check node material: can we set normalMap to a Texture and normalNode to a node?
const m = new W.MeshPhysicalNodeMaterial();
console.log("normalMap type:", typeof m.normalMap, "normalNode:", m.normalNode);
// build a small graph similar to what we plan
const tex = new W.Texture();
const uvN = T.uv().mul(T.uniform(new W.Vector2(2,2)));
const tNode = T.texture(tex, uvN);
const mapN = tNode.xyz.mul(2).sub(1);
const scaleN = T.uniform(new W.Vector2(1,1));
const nm = T.normalMap(tex, scaleN);
console.log("normalMap(tex,vec2) ok:", nm.constructor.name);
const nm2 = T.normalMap(tex);
console.log("normalMap(tex) ok:", nm2.constructor.name);
console.log("maskNode discard pattern:", typeof T.bool);
console.log("output node:", typeof T.output, T.output.constructor.name);
console.log("frontFacing:", T.frontFacing.constructor.name, "isNode:", T.frontFacing.isNode);
console.log("vec4(3,1).rgb:", typeof T.vec4(1,2,3,1).rgb);
console.log("node .and:", typeof T.float(1).and(T.float(1)), ".or:", typeof T.float(1).or(T.float(1)));
console.log("Loop:", typeof T.Loop);
console.log("Convert name:", typeof T.vec3(1).length);
console.log("select on nodes:", typeof T.float(1).select, typeof T.select);
console.log("Fn:", typeof T.Fn);
console.log("uniform value:", (T.uniform(new W.Vector2(1,2))).value.x);
console.log("texture value setter:", Object.getOwnPropertyDescriptor(Object.getPrototypeOf(T.texture(tex)),"value"));
