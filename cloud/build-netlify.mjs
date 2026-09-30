import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)),
  out = path.join(root, "public");
// Only this allowlist is published. Never publish the project root or a private .env.
const files = [
  "style.css",
  "script.js",
  "school-logo.png",
  "fonts/NotoSansDevanagari-Regular.ttf",
  "assets/interface.js",
  "assets/interface.css",
  "assets/pdf.js",
  "assets/preview.js",
];
// Fail safely if an unexpected file is present, rather than publishing it.
const allowed = new Set([...files, "index.html", "cloud-client.js"]);
async function checkFolder(folder, prefix = "") {
  for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isSymbolicLink()) throw Error("Unexpected link in public: " + name);
    if (entry.isDirectory()) await checkFolder(path.join(folder, entry.name), name + "/");
    else if (!allowed.has(name))
      throw Error(
        "Unexpected file in public: " + name + ". Move it outside public before building.",
      );
  }
}
await fs.mkdir(out, { recursive: true });
await checkFolder(out);
for (const name of files) {
  await fs.mkdir(path.dirname(path.join(out, name)), { recursive: true });
  await fs.copyFile(path.join(root, name), path.join(out, name));
}
let html = await fs.readFile(path.join(root, "index.html"), "utf8");
html = html
  .replace(
    /    <script defer src="(?:assets\/storage|data\/initial-data|local-data)\.js"><\/script>\r?\n/g,
    "",
  )
  .replace(/    <p id="local-copy-notice"[^]*?<\/p>\r?\n/, "")
  .replace(
    '<script defer src="script.js">',
    '<script defer src="cloud-client.js"></script>\n    <script defer src="script.js">',
  );
await fs.writeFile(path.join(out, "index.html"), html);
await fs.copyFile(path.join(root, "cloud/netlify-client.js"), path.join(out, "cloud-client.js"));
console.log("Public website prepared without database seeds, credentials or server files.");
