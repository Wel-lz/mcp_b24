# Установка / обновление MCP Битрикс24 — инструкция для ИИ-агента

Ты — Claude Code или Codex. Пользователь дал тебе этот архив и попросил установить
(или обновить) MCP-сервер для работы с Битрикс24. Выполни шаги по порядку. Вся работа
делается скриптом `install.mjs` из этой папки — не собирай и не настраивай вручную,
если скрипт отработал.

Что ставится: MCP-сервер `mcp-b24` 0.5.0 (42 инструмента `bx24_*`) и скилл `bitrix24` —
правила работы с порталом Битрикс24.

## 0. Если дали ссылку, а не папку

Комплект публикуется в релизах https://github.com/Wel-lz/mcp_b24/releases.
Последняя версия всегда лежит по адресу
`https://github.com/Wel-lz/mcp_b24/releases/latest/download/mcp-b24-kit.zip`.
Скачай и распакуй его во временную папку:

Windows (PowerShell):
```powershell
$z = "$env:TEMP\mcp-b24-kit.zip"
Invoke-WebRequest https://github.com/Wel-lz/mcp_b24/releases/latest/download/mcp-b24-kit.zip -OutFile $z
Expand-Archive $z "$env:TEMP\mcp-b24-kit-release" -Force
# install.mjs лежит в $env:TEMP\mcp-b24-kit-release\mcp-b24-kit\
```

macOS / Linux:
```bash
curl -fsSL -o /tmp/mcp-b24-kit.zip https://github.com/Wel-lz/mcp_b24/releases/latest/download/mcp-b24-kit.zip
unzip -oq /tmp/mcp-b24-kit.zip -d /tmp/mcp-b24-kit-release
# install.mjs лежит в /tmp/mcp-b24-kit-release/mcp-b24-kit/
```

## 1. Проверь окружение

- Выполни `node -v`. Нужен Node.js **18 или новее**. Если Node нет или он старее —
  остановись и попроси пользователя поставить Node.js LTS
  (Windows: `winget install OpenJS.NodeJS.LTS`). Сам ничего не ставь без согласия.
- Определи клиента: `claude --version` → Claude Code, `codex --version` → Codex.
  Если есть оба — спроси, для какого ставить (или для обоих: `--client both`).
- Распакуй архив во временную папку, если он ещё не распакован. Все команды ниже
  запускай из папки, где лежит `install.mjs`.

## 2. Установка или обновление?

- **Claude Code**: `claude mcp get bitrix24`. Код возврата 0 → сервер уже зарегистрирован.
- **Codex**: есть ли секция `[mcp_servers.bitrix24]` в `~/.codex/config.toml`
  (или `$CODEX_HOME/config.toml`).

Если сервер уже зарегистрирован и путь в регистрации ведёт в каталог с `.git` или `src` —
это машина разработчика сервера. Ничего не меняй и сообщи об этом пользователю.

## 3а. Обновление (сервер уже зарегистрирован)

```
node install.mjs --client claude        # или codex / both
```

Без `--webhook` скрипт обновит файлы и скилл, а регистрацию оставит как есть
(для Codex перезапишет секцию, сохранив прежний вебхук).
Если скрипт предупредит, что регистрация указывает на другой путь, — нужна
переустановка с вебхуком (шаг 3б).

## 3б. Новая установка

Нужен **URL входящего вебхука** пользователя, вида
`https://<портал>.bitrix24.ru/rest/<число>/<секрет>/`.

- Спроси его у пользователя. Если вебхука ещё нет — перескажи раздел «Как получить вебхук»
  из `README.md` этой папки.
- Никогда не придумывай и не подбирай URL.
- Вебхук — личный ключ доступа к порталу. Не записывай его в файлы проектов и репозитории,
  не публикуй, не отправляй во внешние сервисы. Скрипт сам положит его в конфиг клиента.

```
node install.mjs --webhook "https://<портал>.bitrix24.ru/rest/<id>/<секрет>/" --client claude
```

`--client`: `claude` (по умолчанию), `codex`, `both`, `none` (только файлы).
`--dir <путь>` — другой каталог установки (по умолчанию `~/.claude/mcp-servers/mcp_b24`).

## 4. Что делает скрипт (чтобы понимать его вывод)

1. Проверяет версию Node.
2. Копирует сервер в каталог установки и запускает `npm ci --omit=dev` (нужен интернет
   или настроенный npm-прокси).
3. Самопроверка: запускает сервер, ждёт 42 инструмента; если передан вебхук — вызывает
   `bx24_health` и требует ответа `connected`.
4. Ставит скилл в `~/.claude/skills/bitrix24/` и/или `~/.codex/skills/bitrix24/`.
5. Регистрирует сервер: `claude mcp add bitrix24 -s user ...` и/или секция
   `[mcp_servers.bitrix24]` в `config.toml` Codex (старая версия сохраняется в `config.toml.bak`).

Каждая строка вывода начинается с `[mcp-b24]`. Строка с `ОШИБКА` останавливает установку.

## 5. Завершение

1. Попроси пользователя **перезапустить** Claude Code / Codex: сервер подхватывается
   только при старте клиента.
2. После перезапуска проверь работу: `bx24_health` → `status: connected`, затем
   `bx24_users action=current` — должен вернуться сам пользователь.
3. Кратко сообщи пользователю: что установлено, куда, от чьего имени работает вебхук.

## Ошибки

| Сообщение | Что делать |
|---|---|
| `нужен Node.js >= 18` | Попросить пользователя обновить Node.js |
| `npm ci завершился с ошибкой` | Проверить интернет / настройки npm-прокси (`npm config get proxy`) |
| `bx24_health: ... AUTH` / `invalid` / `NO_AUTH_FOUND` | Вебхук неверный или удалён — попросить у пользователя новый |
| `insufficient_scope` при работе | У вебхука не хватает прав — какие нужны, см. `README.md` |
| `claude mcp add: ...` | Показать текст ошибки пользователю. Ручная регистрация — ниже |
| `... это исходный репозиторий` | Машина разработчика: не трогать, сообщить пользователю |

## Ручная регистрация (только если скрипт не смог)

Пути указывай **с прямыми слэшами** даже на Windows: `claude mcp add -e` съедает обратные.

Claude Code:
```
claude mcp add bitrix24 -s user -e BX24_WEBHOOK_URL=<url> -e BX24_CONFIRM_DESTRUCTIVE=true -- node C:/Users/<user>/.claude/mcp-servers/mcp_b24/dist/index.js
```

Codex (`~/.codex/config.toml`):
```toml
[mcp_servers.bitrix24]
command = 'node'
args = ['C:/Users/<user>/.claude/mcp-servers/mcp_b24/dist/index.js']
startup_timeout_sec = 30

[mcp_servers.bitrix24.env]
BX24_WEBHOOK_URL = '<url>'
BX24_CONFIRM_DESTRUCTIVE = 'true'
```
