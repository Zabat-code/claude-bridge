# claude-bridge

A local OpenAI-compatible HTTP API that drives the real Claude web UI in a visible Electron window. No API key. No credit top-ups. Just your Claude account and an Electron window.

Exposes `127.0.0.1:11436/v1` so any OpenAI-compatible client (OpenCode, Claude Code, any tool that speaks `/v1/chat/completions`) can use Claude for free, with full tool-call support.

## Why this exists

Claude's API costs money. The web UI is free. This bridge types your prompts into the actual claude.ai page, clicks submit, reads the streaming response from the page's own XHR calls, and shapes it back into standard OpenAI SSE format. From your coding agent's perspective, it looks exactly like an OpenAI endpoint.

Tool calls loop back through the same conversation thread so the model sees its own output, just like a real user session.

## Disclaimer

This project is not affiliated with, endorsed by, or sponsored by Anthropic or any of its affiliates. The name "Claude" is used solely to describe the service this tool interoperates with.

This software does not:

- Distribute, repackage, or redistribute any Anthropic intellectual property
- Bypass any authentication, paywall, or access control mechanism
- Modify, reverse-engineer, or tamper with Anthropic's backend services
- Scrape, crawl, or extract data from Claude beyond what a user manually typing into the website would receive

It is a browser automation tool. It opens a real browser window to claude.ai and types prompts on your behalf, exactly as you would manually. You must use your own Claude account and comply with Anthropic's Terms of Service. You are responsible for how you use this tool.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

This project depends on the claude.ai web interface, which Anthropic may change, restrict, or discontinue at any time without notice. There is no guarantee this bridge will continue to work. Rate limits, bot detection, or other restrictions could be introduced at any point. This is a best-effort tool maintained by the community — use it while it works, but don't build critical infrastructure on it.

## What you get

- Free Claude access through the web UI (no API key required)
- Full streaming support with proper SSE delta chunks
- Tool-call loop: results fed back into the same conversation thread
- Request-level tool filtering via the OpenAI `tools` array
- System tray icon, hides to background, reuses login session
- Quota monitoring endpoint: `GET /v1/quota`

## Quick start

```bash
git clone https://github.com/Zabat-code/claude-bridge.git
cd claude-bridge
npm install
npm run build
npm start
```

A Claude window opens. Log in once, keep it visible. The bridge runs in the background. Hit `http://127.0.0.1:11436/health` to confirm it's ready.

## Tested with

**[OpenCode](https://github.com/anthropics/opencode)** and other OpenAI-compatible clients. If you test one and it does (or doesn't), open an issue.

## Setup for OpenCode

Add to `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "provider": {
    "claude": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Claude (local bridge)",
      "options": { "baseURL": "http://127.0.0.1:11436/v1" },
      "models": {
        "claude-3-sonnet": {
          "max_tokens": 8192,
          "context_length": 200000
        }
      }
    }
  },
  "model": "claude/claude-3-sonnet"
}
```

No API key needed. OpenCode sends one anyway; the bridge ignores it.

## How it works

```
POST /v1/chat/completions  -->  Express queue (serial, one at a time)
                                          |
                                   Electron BrowserWindow
                                   (claude.ai, visible, maximized)
                                          |
                                   Preload types prompt, clicks Enter
                                   Patches XMLHttpRequest to intercept
                                   Claude's streaming SSE response
                                          |
                                   Extracts text from streaming chunks
                                   Sends chunks back via IPC
                                          |
                                   Main process shapes into OpenAI
                                   SSE format (delta.content,
                                   finish_reason: stop | tool_calls | error)
You  <--  SSE stream  <--  finish_reason: stop | tool_calls | error
```

## Features

### Tool calls

The model can invoke tools through XML-style tags. Tool results are fed back into the same conversation thread with randomized delays so follow-up turns look natural.

### Tool allowlist

Only recognized tool names are parsed. HTML tags and markdown angle brackets are left in the prose untouched. Request-level tool filtering via the OpenAI `tools` array is supported.

### Quota monitoring

- `GET /health` — status (`ready`/`loading`) + queue length
- `GET /v1/quota` — service status, queue, reset cycle (5 hours), and estimated remaining hours

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Status + queue length |
| GET | `/v1/quota` | Quota status + estimated remaining time |
| GET | `/v1/models` | Returns `claude-3-sonnet` model |
| POST | `/v1/chat/completions` | Chat completions (streaming + non-streaming) |

## Building

```bash
npm run build
```

Two TypeScript compilations:

- **Main** (`tsconfig.main.json`) — Node.js, no DOM. App, Claude, Server, Shared, Scripts.
- **Preload** (`tsconfig.preload.json`) — Renderer with DOM. Preload, Shared.

Output lands in `dist/` (gitignored). Entry point: `dist/Main/App/Main.js`.

## Source layout

```
src/
  Main/
    App/                Lifecycle + shared state
      Main.ts             Entry point
      State.ts            All mutable state in one object
      Constants.ts        Port, URLs, tool allowlist
      TrayManager.ts      System tray icon and menu
    Claude/            Model interaction
      ClaudeWindow.ts    BrowserWindow + IPC handlers
      PromptBuilder.ts   OpenAI messages to prompt string
      StreamHandler.ts   SSE writing, flush, finish
      ToolParser.ts      XML + tool_call tag parsing
    Server/             HTTP-facing
      ApiServer.ts        Express routes
      RequestQueue.ts     Serialized queue with delays
  Preload/             Renderer preload (nodeIntegration: true)
    PreloadEntry.ts       Entry point
    ClaudeUi.ts           Textarea typing, Enter submit
    XhrPatch.ts           XMLHttpRequest monkey-patch
  Shared/              Shared between main and preload
    Types.ts              All interfaces
  Scripts/             Standalone utilities
    GenCerts.ts           RSA certificate generator (optional)
```

---

## Report — Inspiration / Inspiración

**English:** This bridge follows the pattern of [deepseek-bridge](https://github.com/kusoidev/deepseek-bridge) by kusoidev: an Electron app that exposes an Express API compatible with OpenAI, uses preload with `nodeIntegration: true` and `contextIsolation: false`, and monkey-patches `XMLHttpRequest` to read streaming responses from the web UI. Thanks to the original author for publishing the architecture that made this bridge possible.

**Español:** Este bridge sigue el patrón del proyecto [deepseek-bridge](https://github.com/kusoidev/deepseek-bridge) de kusoidev: una app Electron que expone una API Express compatible con OpenAI, usa preload con `nodeIntegration: true` y `contextIsolation: false`, y hace monkey-patch de `XMLHttpRequest` para leer respuestas en streaming desde la interfaz web. Gracias al autor original por publicar la arquitectura que hizo posible este bridge.

---

## Report — What breaks on updates / Qué se rompe al actualizar

**English:** This bridge is **fragile against web UI updates**. It depends on concrete DOM selectors (for example, `div[contenteditable="true"][data-testid="chat-input"]` for typing, submit buttons, and the SSE/XHR response structure that interleaves the page). If Anthropic changes their CSS classes, IDs, how they package streaming, or any part of the network flow, the preload and `XhrPatch` will stop working and selectors/parser must be updated manually. There is no automatic adaptation: every change to Claude's web UI can break the bridge until someone reviews and patches the code.

**Español:** Este bridge es **frágil ante actualizaciones de la interfaz web**. Depende de selectores de DOM concretos (por ejemplo, `div[contenteditable="true"][data-testid="chat-input"]` para escribir, botones de envío y la estructura de las respuestas SSE/XHR que intercala la página). Si Anthropic cambia sus clases CSS, IDs, la forma de empaquetar el streaming o cualquier parte del flujo de red, el preload y el `XhrPatch` dejarán de funcionar y habrá que actualizar los selectores y el parser manualmente. No hay adaptación automática: cada cambio en la web de Claude puede romper el bridge hasta que alguien revise y parchee el código.

---

## Report — Cloudflare issues / Problemas conocidos con Cloudflare

**English:** Automation of claude.ai frequently hits Cloudflare. We have observed 60s timeouts, HTML responses instead of JSON, and blocks on automated requests even with a real Brave profile and visible (headed) window. Currently **manual login** inside the Electron window is required; the bridge opens the session but cannot bypass Cloudflare verification on its own. If Cloudflare changes its bot-detection rules, the bridge may stop responding until a new way around it is found.

**Español:** La automatización de claude.ai se topa frecuentemente con Cloudflare. Se han observado timeouts (60s), respuestas HTML en lugar de JSON y bloqueos de requests automatizados incluso con perfil real de Brave y ventana visible (head). Actualmente se requiere **inicio de sesión manual** dentro de la ventana Electron; el puente abre la sesión pero no puede eludir la verificación de Cloudflare por sí solo. Si Cloudflare cambia sus reglas de detección de bots, el bridge puede dejar de responder hasta que se encuentre una nueva forma de sortearlo.

---

## Visibility / Visibilidad

**English:** These repositories are **public**. Anyone can clone, fork, and use them. They contain no credentials, tokens, cookies, or personal information.

**Español:** Estos repositorios son **públicos**. Cualquiera puede clonarlos, hacerles fork y usarlos. No contienen credenciales, tokens, cookies ni información personal.

---

## Requirements

- Node.js 20+
- npm
- A Claude account

## Limitations

- Single conversation thread — switching projects without starting a new chat on the Claude side leaks context between them
- Prompts are typed into a real contenteditable element character by character; very long prompts take a moment to submit
- One request at a time — the queue is strictly serial
- Only tested on Linux. Electron is cross-platform but macOS and Windows are not verified
- Requires manual login inside the Electron window (claude.ai)

## License

MIT — see [LICENSE](./LICENSE) for full text.

This project is a browser automation tool. It is not a derivative work of Anthropic. It does not contain, bundle, or redistribute any Anthropic code, assets, or proprietary materials. The browser window it controls connects to the publicly accessible claude.ai website using the user's own credentials, exactly as a human would.
