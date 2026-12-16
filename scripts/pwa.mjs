import { readFile, readdir, writeFile } from "node:fs/promises";

// Include lazy chunks so a first offline launch can open every tab.
const version = (await readFile(".next/BUILD_ID", "utf8")).trim();
const assets = (await readdir(".next/static", { recursive: true }))
  .filter(path => /\.(js|css)$/.test(path))
  .map(path => "/_next/static/" + path.replaceAll("\\", "/"))
  .sort();
if (!assets.length) throw Error("Missing Next.js assets");
await writeFile("public/sw-assets.js", "self.bundle = " + JSON.stringify({ version, assets }) + ";\n");
