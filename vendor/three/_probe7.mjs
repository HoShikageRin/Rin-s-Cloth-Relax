import { pathToFileURL } from 'url';
const T = await import(pathToFileURL(process.argv[2]).href);
const want = ["positionGeometry","positionLocal","normalLocal","normalView","normalWorld","TBNViewMatrix","modelViewMatrix","cameraProjectionMatrix","cameraProjectionMatrixInverse","positionViewDirection","positionView","screenSize","screenUV","output","frontFacing","faceDirection","select","Loop","If","Break","materialOpacity","materialNormalScale","uniform","texture","uv","attribute","varying","mix","vec3","vec4","vec2","float","pow","dot","normalize","cos","sin","clamp","abs","max","min","length","fract","time","PI","Fn","toVar","greaterThan","lessThan","normalize","lessThanEqual","step","smoothstep","int","uint","vec2","If","Switch","NodeUpdateType","texture","Color","Vector2","Vector3","materialColor","discard","convertToTexture","velocity"];
console.log("missing:", want.filter(n=>T[n]===undefined).join(" ") || "(none)");
console.log("positionGeometry:", T.positionGeometry && T.positionGeometry.constructor.name);
console.log("normalView:", T.normalView && T.normalView.constructor.name, "TBN:", !!T.TBNViewMatrix);
console.log("Loop arity:", T.Loop.length, "uniform arity:", T.uniform.length);
console.log("materialOpacity:", T.materialOpacity && T.materialOpacity.constructor.name);
