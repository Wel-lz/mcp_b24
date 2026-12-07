# mcp-b24 — Документация

Полный MCP-сервер над REST API Битрикс24: **43 инструмента**, ~870 действий, webhook + OAuth 2.0, RU/EN, MIT.

**Языки:** [English](../README.md) · Русский

## Архитектура

```mermaid
flowchart TD
    A["AI-клиент<br/>Claude / Cursor / VS Code / Codex / HTTP"] -->|JSON-RPC| T["Транспорт<br/>stdio · Streamable HTTP"]
    T --> S["MCP-сервер<br/>server.ts"]
    S -->|"tools/list · tools/call"| F["Фреймворк инструментов<br/>framework.ts<br/>action → ActionMapping"]
    F -->|валидация + destructive confirm| C["Bitrix24ApiClient<br/>api-client.ts"]
    C -->|token-bucket + backoff| B[("Портал Битрикс24<br/>REST /rest/*.json")]
    C -.->|аудит JSONL| L[("BX24_AUDIT_LOG")]
    C -.->|OAuth refresh| O["oauth.bitrix.info<br/>+ client_endpoint"]
```

## Документация по аудиториям

| Документ | Аудитория | Назначение |
|---|---|---|
| [USER_GUIDE.md](./USER_GUIDE.md) | Обычные сотрудники | Установка, общение с AI-агентом, повседневные кейсы |
| [SELLER_GUIDE.md](./SELLER_GUIDE.md) | Менеджеры CRM / РОП / HR / админы | Роле-специфичные workflows и рецепты |
| [DEVELOPER_GUIDE.md](./DEVELOPER_GUIDE.md) | Разработчики | Архитектура, data-driven фреймворк, добавление инструментов, тесты, публикация |
| [TOOLS_REFERENCE.md](./TOOLS_REFERENCE.md) | Все | Полный реестр 43 инструментов и действий |
| [AUDIT_LOG.md](./AUDIT_LOG.md) | Админы / безопасники | Формат и политика JSONL-аудита |

Английские версии: [`en/`](../en/).

## Быстрый старт

### Из релиза на GitHub (этот форк — рекомендуется)

Форк `Wel-lz/mcp_b24` содержит исправления под обновление Битрикс24 «Задачи 2.0» и **не опубликован
в npm** (`npm install mcp-b24` ставит исходный 0.4.0 без них). В каждом
[релизе](https://github.com/Wel-lz/mcp_b24/releases) лежит `mcp-b24-kit.zip`: собранный сервер,
скилл `bitrix24` и установщик для **Claude Code** и **Codex CLI**.

Проще всего сказать ассистенту:

> Установи MCP для работы с Битрикс24: скачай
> https://github.com/Wel-lz/mcp_b24/releases/latest/download/mcp-b24-kit.zip,
> распакуй и следуй INSTALL.md. Мой вебхук: `https://ВАШ_ПОРТАЛ.bitrix24.ru/rest/<id>/<секрет>/`

Вручную (Node.js 18+): распакуйте архив и выполните
`node mcp-b24-kit/install.mjs --webhook "<url>" --client claude` (`codex` / `both`).
Для обновления запустите `install.mjs` из нового архива без `--webhook`.
Подробности — [`kit/INSTALL.md`](../../kit/INSTALL.md) и [`kit/README.md`](../../kit/README.md).

### Из npm (исходный пакет)

```bash
npm install -g mcp-b24
export BX24_WEBHOOK_URL="https://ВАШ_ПОРТАЛ.bitrix24.ru/rest/1/КОД/"
npx -y mcp-b24
```

Конфиги клиентов (Claude Desktop, Cursor, VS Code, Codex CLI, Cline/Roo, Docker, HTTP) — в корневом [README](../../README.md).