import { app } from 'electron';
import { CreateClaudeWindow, RegisterIpcHandlers } from '../Claude/ClaudeWindow';
import { StartServer } from '../Server/ApiServer';
import { CreateTray } from './TrayManager';
import { State } from './State';

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (State.claudeWindow && !State.claudeWindow.isDestroyed()) {
      State.claudeWindow.show();
      State.claudeWindow.focus();
    }
  });
}

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.on('render-process-gone', (_event, _webContents, details) => {
  console.error(`[claude-bridge] render-process-gone: ${details.reason} (${details.exitCode})`);
});
app.on('child-process-gone', (_event, details) => {
  console.error(`[claude-bridge] child-process-gone: ${details.type} ${details.reason} (${details.exitCode})`);
});

if (gotSingleInstanceLock) {
  app.whenReady().then(() => {
    State.claudeWindow = CreateClaudeWindow();
    RegisterIpcHandlers();
    StartServer();
    CreateTray(() => {
      if (!State.claudeWindow || State.claudeWindow.isDestroyed()) {
        State.claudeWindow = CreateClaudeWindow();
      } else {
        State.claudeWindow.show();
        State.claudeWindow.focus();
      }
    });
  });
}

app.on('window-all-closed', () => { });

app.on('before-quit', () => {
  if (State.claudeWindow && !State.claudeWindow.isDestroyed()) {
    State.claudeWindow.destroy();
  }
  if (State.tray) {
    State.tray.destroy();
    State.tray = null;
  }
});

app.on('activate', () => {
  if (!gotSingleInstanceLock) return;
  if (!State.claudeWindow || State.claudeWindow.isDestroyed()) {
    State.claudeWindow = CreateClaudeWindow();
  } else {
    State.claudeWindow.show();
  }
});
