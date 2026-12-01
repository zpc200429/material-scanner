"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");

async function main() {
    const root = __dirname;
    const dist = path.join(root, "dist");
    const assets = ["index.html", "style.css", "scan.js", "app.js", "install.js", "app.webmanifest", "icon.svg"];
    const files = await Promise.all(assets.map((name) => fs.readFile(path.join(root, name))));
    const worker = await fs.readFile(path.join(root, "service-worker.js"), "utf8");
    const hash = createHash("sha256").update(worker);
    files.forEach((content) => hash.update(content));
    await fs.mkdir(dist, { recursive: true });
    await Promise.all(assets.map((name, index) => fs.writeFile(path.join(dist, name), files[index])));
    await fs.writeFile(path.join(dist, "service-worker.js"), worker.replace("__BUILD_VERSION__", hash.digest("hex").slice(0, 12)));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
