import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const directory = "dist/hosting";
await mkdir(`${directory}/runtime`, { recursive: true });
const manifest = JSON.parse(await readFile("package.json", "utf8"));
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
manifest.engines.node = "22.x";
lock.packages[""].engines.node = "22.x";
delete manifest.scripts;
await Promise.all([
  copyFile("dist/app.mjs", `${directory}/runtime/server.mjs`),
  copyFile("dist/widget.html", `${directory}/runtime/widget.html`),
  writeFile(`${directory}/app.mjs`, [
    'import express from "express";',
    'import gateway from "./runtime/server.mjs";',
    "const app = express();",
    'app.disable("x-powered-by");',
    "app.use(gateway);",
    "export default app;",
    "",
  ].join("\n")),
  writeFile(`${directory}/package.json`, JSON.stringify(manifest, null, 2) + "\n"),
  writeFile(`${directory}/package-lock.json`, JSON.stringify(lock, null, 2) + "\n"),
  writeFile(`${directory}/vercel.json`, JSON.stringify({ framework:"express", regions:["lhr1"], installCommand:"npm ci --omit=dev" }, null, 2) + "\n"),
]);
