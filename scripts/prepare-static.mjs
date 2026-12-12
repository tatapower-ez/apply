import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const shellPath = new URL("../dist/client/_shell.html", import.meta.url);
const indexPath = new URL("../dist/client/index.html", import.meta.url);

await copyFile(shellPath, indexPath);

const adminSrc = new URL("../apply/admin/index.html", import.meta.url);
if (existsSync(adminSrc)) {
  const adminOutDir = new URL("../dist/client/apply/admin/", import.meta.url);
  await mkdir(adminOutDir, { recursive: true });
  await copyFile(adminSrc, new URL("index.html", adminOutDir));
}
