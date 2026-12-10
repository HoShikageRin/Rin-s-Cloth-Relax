import { pathToFileURL } from "url";
const w = await import(pathToFileURL(process.argv[2]).href);
const t = await import(pathToFileURL(process.argv[3]).href);
console.log("ShadowNodeMaterial:", typeof w.ShadowNodeMaterial, "PointsNodeMaterial:", typeof w.PointsNodeMaterial, "SpriteNodeMaterial:", typeof w.SpriteNodeMaterial);
console.log("DataTexture:", typeof w.DataTexture, "RedFormat:", w.RedFormat, "FloatType:", w.FloatType);
const n = t.texture(new w.Texture(), t.uv());
console.log("TextureNode .value setter:", !!Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n), "value") || "proto2", n.constructor.name);
let proto = Object.getPrototypeOf(n), found=null;
while (proto) { const d = Object.getOwnPropertyDescriptor(proto, "value"); if (d) { found = {get: !!d.get, set: !!d.set}; break; } proto = Object.getPrototypeOf(proto); }
console.log("value descriptor:", JSON.stringify(found));
console.log("toVarying method:", typeof t.uv().toVarying, "toVar:", typeof t.float(1).toVar, "If:", typeof t.If, "select:", typeof t.float(1).lessThan(2).select);
console.log("uniform vec2 value:", JSON.stringify(t.uniform(new w.Vector2(2,3)).value));
