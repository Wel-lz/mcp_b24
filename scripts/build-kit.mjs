#!/usr/bin/env node
// Собирает установочный комплект release/mcp-b24-kit.zip из kit/ и собранного dist/.
// Запуск: npm run kit   (сначала выполняет npm run build)
//
// Структура архива:
//   mcp-b24-kit/
//     README.md  INSTALL.md  install.mjs
//     skill/bitrix24/SKILL.md
//     server/{dist,package.json,package-lock.json,LICENSE,README.md,CHANGELOG.md}

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "release");
const stage = join(out, "mcp-b24-kit");
const zip = join(out, "mcp-b24-kit.zip");

if (!existsSync(join(root, "dist", "index.js"))) {
  console.error("dist/ не собран — сначала npm run build");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(stage, "server"), { recursive: true });
cpSync(join(root, "kit"), stage, { recursive: true });
cpSync(join(root, "dist"), join(stage, "server", "dist"), {
  recursive: true,
  filter: (src) => !/\.test\.(js|d\.ts|js\.map)$/.test(src),
});
for (const f of ["package.json", "package-lock.json", "LICENSE", "README.md", "CHANGELOG.md"]) {
  cpSync(join(root, f), join(stage, "server", f));
}

// zip: bsdtar (Windows 10+ / macOS) умеет -a по расширению; на Linux — утилита zip.
let r;
if (process.platform === "win32") {
  const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  r = spawnSync(tar, ["-a", "-c", "-f", zip, "mcp-b24-kit"], { cwd: out, stdio: "inherit" });
} else if (process.platform === "darwin") {
  r = spawnSync("tar", ["-a", "-c", "-f", zip, "mcp-b24-kit"], { cwd: out, stdio: "inherit" });
} else {
  r = spawnSync("zip", ["-qr", zip, "mcp-b24-kit"], { cwd: out, stdio: "inherit" });
}
if (r.status !== 0) {
  console.error("не удалось создать zip");
  process.exit(1);
}
console.log(`готово: ${zip}`);
