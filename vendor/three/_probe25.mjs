import { pathToFileURL } from "url";
const T = await import(pathToFileURL(process.argv[2]).href);
console.log("bool:", typeof T.bool, "vec3:", typeof T.vec3, "step:", typeof T.step, "sqrt:", typeof T.sqrt, "cross:", typeof T.cross, "mat4:", typeof T.mat4, "uniformArray:", typeof T.uniformArray, "negate:", typeof T.negate, "saturate:", typeof T.saturate, "screenSize:", typeof T.screenSize, "TextureNode:", typeof T.TextureNode);
