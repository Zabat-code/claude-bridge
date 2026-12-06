import { ipcRenderer } from 'electron';
import { InstallXhrPatch } from './XhrPatch';
import { SendPrompt, WaitForReady } from './ClaudeUi';

InstallXhrPatch(ipcRenderer);

ipcRenderer.on('bridge:send-prompt', (_event, text: string) => {
  SendPrompt(text, ipcRenderer);
});

window.addEventListener('load', () => {
  setTimeout(() => WaitForReady(ipcRenderer), 2000);
});
