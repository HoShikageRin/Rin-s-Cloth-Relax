import { pathToFileURL } from "url";
const T = await import(pathToFileURL(process.argv[2]).href);
const names = ["normalViewGeometry","normalWorldGeometry","normalGeometry","positionGeometry","tangentViewFrame","bitangentViewFrame","normalMap","materialNormal","negateOnBackSide","normalView","normalWorld","normalLocal","tangentLocal","bitangentLocal","bumpMap","transformNormalToView","Fn","varying"];
console.log(names.map(n=>n+"="+(typeof T[n])).join(" "));
