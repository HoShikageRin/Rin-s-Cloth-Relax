import { pathToFileURL } from 'url';
const T = await import(pathToFileURL(process.argv[2]).href);
const want = ["vec3","mix","float","frontFacing","uniform","uv","positionLocal","positionPrevious","normalWorld","normalView","screenUV","attribute","varying","texture","Fn","If","Loop","select","pow","cos","clamp","dot","normalize","int","fract","sin","abs","max","min","length","smoothstep","faceDirection","positionGeometry","materialColor","output","discard","vec4","vec2","step","saturate","time","normalMap","materialOpacity","TBNViewMatrix","tangentView","bitangentView","screenSize","cameraViewMatrix","modelWorldMatrix","positionViewDirection","normalViewGeometry","positionView","NodeMaterial","MeshPhysicalNodeMaterial","renderOutput","ConvertNode","mat3","vec2","bool","and","or","not","uv","Time","Loop","Break","Continue","PI","frontFacing"];
const missing = want.filter(n => T[n] === undefined);
console.log("missing from tsl:", missing.join(" ") || "(none)");
console.log("vec3:", typeof T.vec3, "frontFacing:", typeof T.frontFacing);
