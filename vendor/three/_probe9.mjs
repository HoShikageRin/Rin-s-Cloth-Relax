import { pathToFileURL } from "url";
const w = await import(pathToFileURL(process.argv[2]).href);
const nm = new w.MeshPhysicalNodeMaterial();
for (const k of ["flatShading","envMapIntensity","envMap","wireframe","gradientMap","normalScale","normalMapType","alphaTest","alphaToCoverage","polygonOffset","needsUpdate","onBeforeCompile","customProgramCacheKey","clearcoatNormalScale","iridescenceThicknessMinimum","anisotropyRotation","specularIntensity","specularColor","dispersion","retroreflectivity"])
  console.log(k, "=", k in nm ? JSON.stringify(nm[k]) : "MISSING");
const tn = new w.MeshToonNodeMaterial();
console.log("toon gradientMap:", "gradientMap" in tn, "flatShading:", "flatShading" in tn);
const bn = new w.MeshBasicNodeMaterial();
console.log("basic flatShading:", "flatShading" in bn, "wireframe:", "wireframe" in bn);
const sn = new w.MeshStandardNodeMaterial();
console.log("standard envMapIntensity:", "envMapIntensity" in sn, "normalScale:", "normalScale" in sn);
console.log("ShadowMaterial is class:", typeof w.ShadowMaterial, "isNodeMaterial:", !!new w.ShadowMaterial().isNodeMaterial);
console.log("PointsMaterial:", typeof w.PointsMaterial, "=", !!new w.PointsMaterial().isPointsMaterial);
