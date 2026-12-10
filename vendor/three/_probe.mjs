import { pathToFileURL } from 'url';
const THREE = await import(pathToFileURL(process.argv[2]).href);
const want = ["vec3","mix","float","frontFacing","uniform","uv","positionLocal","positionPrevious","normalWorld","normalView","screenUV","attribute","varying","texture","Fn","If","Loop","select","pow","cos","clamp","dot","normalize","int","fract","sin","abs","max","min","length","smoothstep","faceDirection","positionGeometry","materialColor","output","discard","vec4","vec2","step","saturate","hash","time","tbn","normalMap","MeshPhysicalNodeMaterial","MeshToonNodeMaterial","MeshBasicNodeMaterial","MeshStandardNodeMaterial","ShadowMaterial","WebGPURenderer","RenderTarget","QuadMesh","PostProcessing","RenderPipeline","SpriteNodeMaterial","LineBasicNodeMaterial","PositionNode","materialOpacity","materialNormal","emissive","TBNViewMatrix","tangentView","bitangentView","screenSize","cameraViewMatrix","modelWorldMatrix","positionViewDirection","normalViewGeometry","positionView"];
const missing = want.filter(n => THREE[n] === undefined);
console.log("REVISION", THREE.REVISION);
console.log("missing:", missing.join(" ") || "(none)");
console.log("frontFacing type:", typeof THREE.frontFacing);
