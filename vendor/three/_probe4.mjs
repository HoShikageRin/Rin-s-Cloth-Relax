import { pathToFileURL } from 'url';
const T = await import(pathToFileURL(process.argv[2]).href);
const want = ["positionViewDirection","normalView","modelViewMatrix","modelWorldMatrix","cameraProjectionMatrix","projectionMatrix","cameraViewMatrix","screenSize","screenUV","Loop","Break","Continue","select","If","bool","attribute","uniform","texture","uv","vec2","vec4","float","mix","pow","dot","normalize","cos","length","fract","sin","min","max","clamp","abs","floor","smoothstep","time","convertToTexture","TBNViewMatrix","positionPrevious","positionGeometry","normalLocal","frontFacing","output","discard","DiscardNode","greaterThan","lessThan","equal","And","Or","Not","mat3","NodeUpdateType","NodeAccess","PassNode","PostProcessing","RenderPipeline","QuadMesh","MeshBasicNodeMaterial","RenderTarget","DepthTexture","HalfFloatType","UnsignedByteType","RGBAFormat","LinearSRGBColorSpace","NoToneMapping","SRGBColorSpace","PCFShadowMap","VSMShadowMap","PCFSoftShadowMap","ColorManagement"];
const missing = want.filter(n => T[n] === undefined);
console.log("missing:", missing.join(" ") || "(none)");
console.log("screenSize:", T.screenSize && T.screenSize.constructor.name);
const s = T.frontFacing.select(T.vec3(1,0,0), T.vec3(0,1,0));
console.log("select node:", s.constructor.name, JSON.stringify(s.ifNode && s.ifNode.toString ? "has-ifNode" : Object.keys(s)));
