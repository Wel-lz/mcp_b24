#!/usr/bin/env node
// Установка / обновление MCP-сервера Bitrix24 (mcp-b24) для Claude Code и/или Codex CLI.
//
//   node install.mjs --webhook https://<портал>.bitrix24.ru/rest/<id>/<секрет>/ [--client claude|codex|both|none] [--dir <путь>]
//   node install.mjs [--client ...]           # без --webhook: обновить файлы, регистрацию оставить как есть
//
// Без внешних зависимостей; требуется Node.js >= 18 и npm.

import { spawnSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const KIT = dirname(fileURLToPath(import.meta.url));
const IS_WIN = process.platform === "win32";
const EXPECTED_TOOLS = 42;

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : undefined;
};
const flag = (name) => argv.includes(`--${name}`);
if (flag("help") || flag("h")) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 7).join("\n"));
  process.exit(0);
}
const webhook = opt("webhook") ?? process.env.BX24_WEBHOOK_URL;
const client = opt("client") ?? "claude";
const NAME = opt("name") ?? "bitrix24"; // имя MCP-сервера в конфиге клиента
const dir = resolve(opt("dir") ?? join(homedir(), ".claude", "mcp-servers", "mcp_b24"));
const codexHome = process.env.CODEX_HOME ?? join(homedir(), ".codex");
const claudeHome = join(homedir(), ".claude");
const entry = join(dir, "dist", "index.js");
// В конфиги клиентов пишем пути с прямыми слэшами: `claude mcp add -e` съедает обратные.
const posix = (p) => p.replace(/\\/g, "/");

const log = (m) => console.log(`[mcp-b24] ${m}`);
const fail = (m) => { console.error(`[mcp-b24] ОШИБКА: ${m}`); process.exit(1); };

if (!["claude", "codex", "both", "none"].includes(client)) fail(`--client должен быть claude|codex|both|none, получено: ${client}`);
if (webhook && !/^https:\/\/[^/]+\/rest\/\d+\/[^/]+\/?$/.test(webhook)) {
  fail("--webhook должен иметь вид https://<портал>.bitrix24.ru/rest/<id>/<секрет>/");
}
const webhookUrl = webhook && !webhook.endsWith("/") ? `${webhook}/` : webhook;
const maskedHook = (u) => (u ? u.replace(/(\/rest\/\d+\/)[^/]+/, "$1***") : "—");

// ---------- 1. Node ----------
const major = Number(process.versions.node.split(".")[0]);
if (major < 18) fail(`нужен Node.js >= 18, установлен ${process.version}`);
log(`Node ${process.version} — ок`);

// ---------- 2. Файлы сервера ----------
if (existsSync(join(dir, ".git")) || existsSync(join(dir, "src"))) {
  fail(`${dir} — это исходный репозиторий (есть .git или src). Обновляйте его через git pull && npm run build, либо укажите другой --dir.`);
}
mkdirSync(dir, { recursive: true });
rmSync(join(dir, "dist"), { recursive: true, force: true });
cpSync(join(KIT, "server"), dir, { recursive: true });
log(`файлы сервера скопированы в ${dir}`);

// На Windows npm/claude — это .cmd-шимы, их запускают через shell одной строкой
// (массив аргументов + shell:true даёт DEP0190 в Node 22+).
const winQuote = (a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const exec = (cmd, args, opts = {}) =>
  IS_WIN
    ? spawnSync([cmd, ...args.map(winQuote)].join(" "), { ...opts, shell: true })
    : spawnSync(cmd, args, opts);
const run = (cmd, args, cwd) => exec(cmd, args, { cwd, stdio: "inherit" }).status === 0;
if (!run("npm", ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], dir)) {
  fail("npm ci завершился с ошибкой (нужен доступ к registry.npmjs.org или прокси npm)");
}
log("зависимости установлены");

// ---------- 3. Самопроверка: MCP initialize + tools/list (+ bx24_health при наличии вебхука) ----------
async function selfTest(hook) {
  const env = { ...process.env, BX24_LOG_LEVEL: "error" };
  if (hook) env.BX24_WEBHOOK_URL = hook;
  else env.BX24_WEBHOOK_URL ??= "https://example.bitrix24.ru/rest/1/selftest/";
  const child = spawn(process.execPath, [entry], { env, stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  const waiters = new Map();
  child.stdout.on("data", (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try { const msg = JSON.parse(line); waiters.get(msg.id)?.(msg); } catch { /* not JSON-RPC */ }
    }
  });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d.toString(); });
  let nextId = 1;
  const rpc = (method, params) => new Promise((res, rej) => {
    const id = nextId++;
    const t = setTimeout(() => rej(new Error(`таймаут ${method}. stderr: ${stderr.slice(-400)}`)), 30000);
    waiters.set(id, (m) => { clearTimeout(t); res(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  try {
    await rpc("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "mcp-b24-installer", version: "1" } });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const list = await rpc("tools/list", {});
    const n = list.result?.tools?.length ?? 0;
    if (n !== EXPECTED_TOOLS) throw new Error(`сервер отдал ${n} инструментов, ожидалось ${EXPECTED_TOOLS}`);
    log(`сервер стартует, инструментов: ${n}`);
    if (hook) {
      const h = await rpc("tools/call", { name: "bx24_health", arguments: {} });
      const text = h.result?.content?.[0]?.text ?? "";
      let status = "?";
      try { status = JSON.parse(text).status; } catch { status = text.slice(0, 200); }
      if (status !== "connected") throw new Error(`bx24_health: ${text.slice(0, 400)}`);
      log("bx24_health: портал отвечает, вебхук рабочий");
    }
  } finally {
    child.kill();
  }
}
try { await selfTest(webhookUrl); } catch (e) { fail(`самопроверка не прошла: ${e.message}`); }

// ---------- 4. Скилл ----------
const installSkill = (root) => {
  const target = join(root, "skills", "bitrix24");
  mkdirSync(target, { recursive: true });
  copyFileSync(join(KIT, "skill", "bitrix24", "SKILL.md"), join(target, "SKILL.md"));
  log(`скилл установлен: ${join(target, "SKILL.md")}`);
};
if (client === "claude" || client === "both") installSkill(claudeHome);
if (client === "codex" || client === "both") installSkill(codexHome);

// ---------- 5. Регистрация ----------
const envVars = (hook) => ({
  BX24_WEBHOOK_URL: hook,
  BX24_CONFIRM_DESTRUCTIVE: "true",
  BX24_AUDIT_LOG: posix(join(dir, "audit.log")),
});

function registerClaude() {
  const has = exec("claude", ["--version"], { encoding: "utf8" });
  if (has.status !== 0) { log("Claude Code CLI (claude) не найден в PATH — регистрацию для Claude пропускаю"); return false; }
  const existing = exec("claude", ["mcp", "get", NAME], { encoding: "utf8" });
  if (!webhookUrl) {
    if (existing.status === 0) {
      const out = existing.stdout ?? "";
      if (!out.includes(entry) && !out.includes(posix(entry))) {
        log(`ВНИМАНИЕ: bitrix24 в Claude зарегистрирован с другим путём. Перерегистрируйте с --webhook, чтобы указать ${entry}`);
      } else log("Claude: регистрация bitrix24 уже есть и указывает на этот каталог — оставляю");
      return true;
    }
    fail("Claude: bitrix24 ещё не зарегистрирован — запустите с --webhook <url>");
  }
  if (existing.status === 0) exec("claude", ["mcp", "remove", NAME, "-s", "user"], { stdio: "ignore" });
  const args = ["mcp", "add", NAME, "-s", "user"];
  for (const [k, v] of Object.entries(envVars(webhookUrl))) args.push("-e", `${k}=${v}`);
  args.push("--", "node", posix(entry));
  const r = exec("claude", args, { encoding: "utf8" });
  if (r.status !== 0) fail(`claude mcp add: ${(r.stderr || r.stdout || "").trim()}`);
  log(`Claude: ${NAME} зарегистрирован (scope user)`);
  return true;
}

function registerCodex() {
  const cfgPath = join(codexHome, "config.toml");
  mkdirSync(codexHome, { recursive: true });
  const src = existsSync(cfgPath) ? readFileSync(cfgPath, "utf8") : "";
  let hook = webhookUrl;
  if (!hook) hook = src.match(/BX24_WEBHOOK_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
  if (!hook) fail("Codex: bitrix24 ещё не настроен — запустите с --webhook <url>");
  // убрать старые секции [mcp_servers.bitrix24] и [mcp_servers.bitrix24.*]
  const kept = [];
  let skip = false;
  for (const line of src.split(/\r?\n/)) {
    const h = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (h) skip = h[1].trim() === `mcp_servers.${NAME}` || h[1].trim().startsWith(`mcp_servers.${NAME}.`);
    if (!skip) kept.push(line);
  }
  while (kept.length && kept[kept.length - 1].trim() === "") kept.pop();
  const lit = (s) => `'${s}'`; // TOML literal string: без экранирования обратных слэшей
  const block = [
    "",
    `[mcp_servers.${NAME}]`,
    `command = ${lit("node")}`,
    `args = [${lit(posix(entry))}]`,
    "startup_timeout_sec = 30",
    "",
    `[mcp_servers.${NAME}.env]`,
    ...Object.entries(envVars(hook)).map(([k, v]) => `${k} = ${lit(v)}`),
    "",
  ];
  if (existsSync(cfgPath)) copyFileSync(cfgPath, `${cfgPath}.bak`);
  writeFileSync(cfgPath, kept.join("\n") + "\n" + block.join("\n"));
  log(`Codex: секция [mcp_servers.${NAME}] записана в ${cfgPath} (резервная копия: config.toml.bak)`);
  return true;
}

if (client === "claude" || client === "both") registerClaude();
if (client === "codex" || client === "both") registerCodex();

log(`готово. Вебхук: ${maskedHook(webhookUrl)}. Перезапустите Claude Code / Codex, чтобы подхватить сервер.`);
