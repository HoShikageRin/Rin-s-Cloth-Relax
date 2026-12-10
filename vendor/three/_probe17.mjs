import { pathToFileURL } from "url";
const w = await import(pathToFileURL(process.argv[2]).href);
const t = await import(pathToFileURL(process.argv[3]).href);
console.log("fragmentNode default:", JSON.stringify(new w.MeshBasicNodeMaterial().fragmentNode));
console.log("NodeMaterial isNodeMaterial:", new w.NodeMaterial().isNodeMaterial);
const n = new w.MeshBasicNodeMaterial();
n.fragmentNode = t.vec4(1,0,0,1);
console.log("set fragmentNode ok:", n.fragmentNode.constructor.name);
console.log("setupOutput(source check) ->", typeof w.MeshBasicNodeMaterial.prototype.setupOutput);
// 检查 fog/premultiplied 是否在 fragmentNode 分支生效
n.fog = true;
console.log("has fog:", n.fog);
