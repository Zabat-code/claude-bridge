# claude-bridge

Una API HTTP local compatible con OpenAI que controla la interfaz web real de Claude en una ventana Electron visible. Sin API key. Sin recargas de crédito. Solo tu cuenta de Claude y una ventana Electron.

Expone `127.0.0.1:11436/v1` para que cualquier cliente compatible con OpenAI (OpenCode, Claude Code, cualquier herramienta que hable `/v1/chat/completions`) pueda usar Claude gratis, con soporte completo para llamadas a herramientas.

## Por qué existe

La API de Claude cuesta dinero. La interfaz web es gratuita. Este bridge escribe tus prompts en la página real de claude.ai, hace clic en enviar, lee la respuesta en streaming de las propias llamadas XHR de la página y la devuelve en formato SSE estándar de OpenAI. Desde la perspectiva de tu agente de codificación, parece exactamente un endpoint de OpenAI.

Las llamadas a herramientas vuelven al mismo hilo de conversación para que el modelo vea su propia salida, como haría un usuario real.

## Descargo de responsabilidad

Este proyecto no está afiliado, respaldado ni patrocinado por Anthropic ni ninguna de sus filiales. El nombre "Claude" se usa únicamente para describir el servicio con el que interopera esta herramienta.

Este software no:

- Distribuye, reempaqueta o redistribuye propiedad intelectual de Anthropic
- Saltea ningún mecanismo de autenticación, pago o control de acceso
- Modifica, hace ingeniería inversa ni manipula los servicios backend de Anthropic
- Escanea, rastrea o extrae datos de Claude más allá de lo que un usuario al escribir manualmente en la web recibiría

Es una herramienta de automatización de navegador. Abre una ventana de navegador real en claude.ai y escribe los prompts en tu nombre, exactamente como harías manualmente. Debes usar tu propia cuenta de Claude y cumplir con los Términos de Servicio de Anthropic. Eres responsable de cómo usas esta herramienta.

EL SOFTWARE SE PROPORCIONA "TAL CUAL", SIN GARANTÍA DE NINGÚN TIPO.

Este proyecto depende de la interfaz web de claude.ai, que Anthropic puede cambiar, restringir o descontinuar en cualquier momento sin previo aviso. No hay garantía de que este bridge siga funcionando. Los límites de tasa, la detección de bots u otras restricciones podrían introducirse en cualquier momento. Es una herramienta de mejor esfuerzo mantenida por la comunidad: úsalo mientras funcione, pero no construyas infraestructura crítica sobre él.

## Lo que obtienes

- Acceso gratuito a Claude a través de la interfaz web (no se requiere API key)
- Soporte completo de streaming con fragmentos delta SSE adecuados
- Bucle de llamadas a herramientas: los resultados se devuelven al mismo hilo de conversación
- Filtrado de herramientas a nivel de solicitud mediante el array `tools` de OpenAI
- Ícono de bandeja del sistema, se oculta en segundo plano, reutiliza la sesión de inicio de sesión
- Endpoint de monitoreo de cuota: `GET /v1/quota`

## Inicio rápido

```bash
git clone https://github.com/Zabat-code/claude-bridge.git
cd claude-bridge
npm install
npm run build
npm start
```

Se abre una ventana de Claude. Inicia sesión una vez, manténla visible. El bridge se ejecuta en segundo plano. Prueba `http://127.0.0.1:11436/health` para confirmar que está listo.

## Probado con

**[OpenCode](https://github.com/anthropics/opencode)** y otros clientes compatibles con OpenAI. Si pruebas uno y funciona (o no), abre un issue.

## Configuración para OpenCode

Agrega a `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "provider": {
    "claude": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Claude (puente local)",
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

No se necesita API key. OpenCode envía una de todas formas; el bridge la ignora.

## Cómo funciona

```
POST /v1/chat/completions  -->  Cola Express (serial, una a la vez)
                                         |
                                  Ventana Electron BrowserWindow
                                  (claude.ai, visible, maximizada)
                                         |
                                  Preload escribe el prompt, presiona Enter
                                  Parchea XMLHttpRequest para interceptar
                                  la respuesta SSE en streaming de Claude
                                         |
                                  Extrae texto de los fragmentos streaming
                                  Envía los fragmentos de vuelta vía IPC
                                         |
                                  El proceso principal da forma a OpenAI
                                  formato SSE (delta.content,
                                  finish_reason: stop | tool_calls | error)
Tú  <--  SSE stream  <--  finish_reason: stop | tool_calls | error
```

## Características

### Llamadas a herramientas

El modelo puede invocar herramientas a través de etiquetas estilo XML. Los resultados de las herramientas se devuelven al mismo hilo de conversación con retrasos aleatorios para que los turnos de seguimiento se vean naturales.

### Lista de permitidos de herramientas

Solo los nombres de herramientas reconocidos se analizan. Las etiquetas HTML y los corchetes angulares de markdown se dejan intactos en el texto. Se admite el filtrado de herramientas a nivel de solicitud mediante el array `tools` de OpenAI.

### Monitoreo de cuota

- `GET /health` — estado (`ready`/`loading`) + longitud de la cola
- `GET /v1/quota` — estado del servicio, cola, ciclo de reseteo (5 horas) y horas restantes estimadas

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/health` | Estado + longitud de la cola |
| GET | `/v1/quota` | Estado de cuota + tiempo estimado restante |
| GET | `/v1/models` | Retorna el modelo `claude-3-sonnet` |
| POST | `/v1/chat/completions` | Completados de chat (streaming y no streaming) |

## Construcción

```bash
npm run build
```

Dos compilaciones de TypeScript:

- **Main** (`tsconfig.main.json`) — Node.js, sin DOM. App, Claude, Servidor, Compartido, Scripts.
- **Preload** (`tsconfig.preload.json`) — Renderizador con DOM. Preload, Compartido.

La salida queda en `dist/` (ignorada por git). Punto de entrada: `dist/Main/App/Main.js`.

## Distribución de fuentes

```
src/
  Main/
    App/                Ciclo de vida + estado compartido
      Main.ts             Punto de entrada
      State.ts            Todo el estado mutable en un objeto
      Constants.ts        Puerto, URLs, lista de permitidos de herramientas
      TrayManager.ts      Ícono de bandeja y menú del sistema
    Claude/             Interacción con el modelo
      ClaudeWindow.ts     BrowserWindow + manejadores IPC
      PromptBuilder.ts    Mensajes de OpenAI a string de prompt
      StreamHandler.ts    Escritura SSE, vaciado, finalización
      ToolParser.ts       Análisis de etiquetas XML y tool_call
    Server/             Enfrentamiento HTTP
      ApiServer.ts        Rutas de Express
      RequestQueue.ts     Cola serializada con retrasos
  Preload/             Preload del renderizador (nodeIntegration: true)
    PreloadEntry.ts       Punto de entrada
    ClaudeUi.ts           Escritura en textarea, presionar Enter, alternar
    XhrPatch.ts           Parche de mono de XMLHttpRequest
  Shared/              Compartido entre principal y preload
    Types.ts              Todas las interfaces
  Scripts/             Utilidades independientes
    GenCerts.ts           Generador de certificados RSA (opcional)
```

## Crédito e inspiración

Este bridge sigue el patrón del proyecto [deepseek-bridge](https://github.com/kusoidev/deepseek-bridge) de kusoidev: una app Electron que expone una API Express compatible con OpenAI, usa preload con `nodeIntegration: true` y `contextIsolation: false`, y hace monkey-patch de `XMLHttpRequest` para leer respuestas en streaming desde la interfaz web.

Gracias al autor original por publicar la arquitectura que hizo posible este bridge.

---

## ¿Qué pasa si Claude o ChatGPT actualizan su web?

Este bridge es **frágil ante actualizaciones de la interfaz web**. Depende de selectores de DOM concretos (por ejemplo, `div[contenteditable="true"][data-testid="chat-input"]` para escribir, botones de envío, y la estructura de las respuestas SSE/XHR que intercala la página). Si Anthropic o OpenAI cambian sus clases CSS, IDs, la forma de empaquetar el streaming o cualquier parte del flujo de red, el preload y el `XhrPatch` dejarán de funcionar y habrá que actualizar los selectores y el parser manualmente. No hay adaptación automática: cada cambio en la web de Claude o ChatGPT puede romper el bridge hasta que alguien revise y parchee el código.

---

## Problemas conocidos con Cloudflare

La automatización de claude.ai y chatgpt.com se topa frecuentemente con Cloudflare. Se han observado timeouts (60s), respuestas HTML en lugar de JSON, y bloqueos de requests automatizados incluso con perfil real de Brave y ventana visible (head). Actualmente se requiere **inicio de sesión manual** dentro de la ventana Electron; el puente abre la sesión pero no puede eludir la verificación de Cloudflare por sí solo. Si Cloudflare cambia sus reglas de detección de bots, el bridge puede dejar de responder hasta que se encuentre una nueva forma de sortearlo.

---

## Visibilidad

Estos repositorios son **públicos**. Cualquiera puede clonarlos, hacerles fork y usarlos. No contienen credenciales, tokens, cookies ni información personal.

---

## Requisitos

- Node.js 20+
- npm
- Una cuenta de Claude

## Limitaciones

- Un solo hilo de conversación: cambiar de proyectos sin iniciar un nuevo chat en el lado de Claude filtra contexto entre ellos
- Los prompts se escriben en un elemento contenteditable real carácter por carácter; los prompts muy largos tardan un momento en enviarse
- Una solicitud a la vez: la cola es estrictamente serial
- Solo probado en Linux. Electron es multiplataforma pero macOS y Windows no están verificados
- Requiere inicio de sesión manual dentro de la ventana Electron (claude.ai)

## Licencia

MIT — ve [LICENSE](./LICENSE) para el texto completo.

Este proyecto es una herramienta de automatización de navegador. No es una obra derivada de Anthropic. No contiene, agrupa ni redistribuye ningún código, activos o materiales propietarios de Anthropic. La ventana del navegador que controla se conecta al sitio web públicamente accesible de claude.ai usando tus propias credenciales, exactamente como lo haría un humano.
