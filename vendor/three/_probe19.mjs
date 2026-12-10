import { pathToFileURL } from "url";
const w = await import(pathToFileURL(process.argv[2]).href);
const t = await import(pathToFileURL(process.argv[3]).href);
for (const n of ["sRGBTransferOETF","sRGBTransferEOTF","linearToSRGB","sRGBToLinear","convertColorSpaceToWorking","mat3","vec4","positionLocal","varying","attribute","texture","uv","uniform","Loop","vec2","float","select","mix","normalize","clamp","pow","dot"]) console.log(n, typeof t[n]);
