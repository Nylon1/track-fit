import { copyFile,mkdir,readFile } from "node:fs/promises";
import sharp from "sharp";

const destination="dist/review-package";
await mkdir(`${destination}/assets`,{recursive:true});
const manifest = JSON.parse(await readFile("review/plugin.json","utf8"));
const cases=manifest.extensions["com.openai"].review.test_cases;
if(cases.positive.length!==5||cases.negative.length!==3) throw new Error("Review requires five positive and three negative cases.");
for(const name of ["icon","icon-dark","logo","logo-dark"]) {
  await sharp("../app/icon.png").resize(256,256).png({compressionLevel:9,palette:true,colours:48}).toFile(`${destination}/assets/${name}.png`);
}
for(const path of ["plugin.json","mcp.json"]) await copyFile(`review/${path}`,`${destination}/${path}`);
console.log("TrackFit public review package staged.");
