import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

await mkdir("dist", { recursive: true });
const [client, html, css, enquiryCss] = await Promise.all([
  build({ entryPoints: ["src/widget.ts"], bundle: true, write: false, format: "iife", target: "es2022", minify: true }),
  readFile("src/widget.html", "utf8"),
  readFile("src/widget.css", "utf8"),
  readFile("../lib/enquiries/styles.css", "utf8"),
  build({ entryPoints: ["src/server.ts"], outfile: "dist/app.mjs", bundle: true, format: "esm", platform: "node", packages: "external", target: "node22" }),
]);

const script = client.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
await writeFile("dist/widget.html", html.replace("/* TRACKFIT_CSS */", () => css + "\n" + enquiryCss).replace("/* TRACKFIT_SCRIPT */", () => script));
