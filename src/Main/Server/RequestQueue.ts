import { BuildClaudePrompt } from '../Claude/PromptBuilder';
import { State } from '../App/State';

function NextToolDelay(): number {
  let d: number;
  do {
    d = 4000 + 100 * Math.floor(Math.random() * 31);
  } while (d === State.lastToolDelay);
  State.lastToolDelay = d;
  return d;
}

export function ProcessQueue(): void {
  if (!State.claudeReady || State.pendingRequest) return;
  if (State.responseInProgress) return;
  if (State.requestQueue.length === 0) return;

  State.pendingRequest = State.requestQueue.shift()!;
  const { messages, res, tools } = State.pendingRequest;

  State.currentAllowedTools = null;
  if (Array.isArray(tools) && tools.length) {
    State.currentAllowedTools = new Set<string>();
    for (const tool of tools) {
      const nm = (tool.function && tool.function.name) || tool.name;
      if (nm) State.currentAllowedTools.add(String(nm).toLowerCase());
    }
  }

  const built = BuildClaudePrompt(messages);
  const userText = built.text;
  if (!userText) {
    if (res.status) res.status(400).json({ error: 'empty' });
    else res.end();
    State.pendingRequest = null;
    ProcessQueue();
    return;
  }

  State.currentStreamRes = res;
  State.streamBuffer = '';
  State.fullResponseText = '';
  State.emittedContent = '';
  State.firstDelta = true;
  State.streamDone = false;
  State.responseInProgress = true;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  if (built.kind === 'continuation') {
    const delay = NextToolDelay();
    console.log(`[claude-bridge] tool-result delay ${delay}ms`);
    setTimeout(() => {
      if (State.claudeWindow && !State.claudeWindow.isDestroyed()) {
        State.claudeWindow.webContents.send('bridge:send-prompt', userText);
      }
    }, delay);
  } else {
    State.claudeWindow!.webContents.send('bridge:send-prompt', userText);
  }
}

export function EnqueueRequest(req: typeof State.requestQueue[0]): void {
  State.requestQueue.push(req);
  ProcessQueue();
}
