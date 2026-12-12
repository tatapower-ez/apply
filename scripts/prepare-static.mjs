import { copyFile, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const clientDir = fileURLToPath(new URL("../dist/client", import.meta.url));
const indexPath = path.join(clientDir, "index.html");
const shellPath = path.join(clientDir, "_shell.html");

await mkdir(clientDir, { recursive: true });

if (existsSync(shellPath)) {
  await copyFile(shellPath, indexPath);
} else if (!existsSync(indexPath)) {
  const entries = await readdir(clientDir, { withFileTypes: true }).catch(() => []);
  const htmlFile = entries.find((e) => e.isFile() && e.name.endsWith(".html") && e.name !== "404.html");
  if (htmlFile) {
    await copyFile(path.join(clientDir, htmlFile.name), indexPath);
  }
}

if (existsSync(indexPath)) {
  await copyFile(indexPath, path.join(clientDir, "404.html"));
}

const adminSrc = fileURLToPath(new URL("../apply/admin/index.html", import.meta.url));
if (existsSync(adminSrc)) {
  for (const rel of ["apply/admin", "admin"]) {
    const outDir = path.join(clientDir, rel);
    await mkdir(outDir, { recursive: true });
    await copyFile(adminSrc, path.join(outDir, "index.html"));
  }
}
