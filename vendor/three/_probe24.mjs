import { pathToFileURL } from "url";
const T = await import(pathToFileURL(process.argv[2]).href);
const names = ["Fn","uniform","attribute","texture","uv","vec2","vec3","vec4","float","int","mix","clamp","normalize","dot","pow","abs","max","min","length","fract","sin","cos","select","If","Loop","Break","time","screenUV","frontFacing","normalView","positionViewDirection","positionWorld","positionLocal","normalLocal","cameraProjectionMatrix","modelViewMatrix","normalMap","positionGeometry","output","materialColor","materialOpacity","textureSize","smoothstep","oneMinus","mat3","tangentView","bitangentView","TBNViewMatrix","faceDirection","cameraViewMatrix","cameraProjectionMatrixInverse","positionView","positionPrevious","transformNormalToView","materialReference","bool","vec3","step","saturate","sqrt","cross","negate","uniformArray","mat4","screenSize","time","TextureNode"];
const miss = names.filter(n => !(n in T));
console.log("MISSING:", miss.join(",") || "(none)");

