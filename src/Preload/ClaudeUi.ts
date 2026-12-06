import { IpcRenderer } from 'electron';

const INPUT_SEL = 'div[contenteditable="true"][data-testid="chat-input"], div[contenteditable="true"].ProseMirror, .ProseMirror[contenteditable="true"], div[contenteditable="true"][aria-label*="Message"], textarea[placeholder*="Message"]';
const SEND_SEL = 'button[aria-label*="Send"], button[data-testid*="send"]';
const SEND_DELAY_MS = 300;
const ELEMENT_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 500;

let busy = false;
let lastHash = '';

function Sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function WaitFor(selector: string, timeout = ELEMENT_TIMEOUT_MS): Promise<Element> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      const nodes = document.querySelectorAll(selector);
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i] as HTMLElement;
        if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) return resolve(el);
      }
      if (Date.now() - start >= timeout) reject(new Error(`Timeout for ${selector}`));
      else setTimeout(check, RETRY_DELAY_MS);
    };
    check();
  });
}

function ClickSend(): void {
  const buttons = document.querySelectorAll(SEND_SEL);
  for (let i = 0; i < buttons.length; i++) {
    const btn = buttons[i] as HTMLElement;
    if (btn.offsetWidth || btn.offsetHeight || btn.getClientRects().length) {
      btn.click();
      return;
    }
  }
}

function DisableSearch(): void {
  // Claude no tiene toggle de búsqueda en la UI principal
}

function EnableDeepThink(): void {
  // Claude no tiene toggle de DeepThink en la UI principal
}

export async function SendPrompt(prompt: string, ipc: IpcRenderer): Promise<void> {
  if (busy) {
    const hash = prompt.slice(0, 100);
    if (hash === lastHash) return;
  }
  busy = true;
  lastHash = prompt.slice(0, 100);

  try {
    const input = await WaitFor(INPUT_SEL) as HTMLElement;

    DisableSearch();
    EnableDeepThink();

    input.focus();
    input.textContent = prompt;
    input.innerHTML = prompt;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await Sleep(SEND_DELAY_MS);

    ClickSend();
    busy = false;
  } catch (err) {
    ipc.send('bridge:error', (err as Error).message);
    busy = false;
  }
}

export async function WaitForReady(ipc: IpcRenderer): Promise<void> {
  const waitAndSignal = async (timeout: number) => {
    try {
      await WaitFor(INPUT_SEL, timeout);
      EnableDeepThink();
      console.log('[preload] Claude UI ready');
      ipc.send('bridge:ready');
      return true;
    } catch {
      return false;
    }
  };

  const ok = await waitAndSignal(15000);
  if (!ok) {
    console.log('[preload] UI not found, retrying...');
    await Sleep(5000);
    const ok2 = await waitAndSignal(15000);
    if (!ok2) {
      ipc.send('bridge:error', 'Claude UI not detected');
    }
  }
}
