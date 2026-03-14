import { copyFile } from "node:fs/promises";
import { join } from "node:path";

const distDir = join(process.cwd(), "dist");
const indexHtmlPath = join(distDir, "index.html");
const notFoundHtmlPath = join(distDir, "404.html");

await copyFile(indexHtmlPath, notFoundHtmlPath);
