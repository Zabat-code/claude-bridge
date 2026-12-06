import { BrowserWindow, Tray } from 'electron';
import { QueuedRequest, StreamSink } from '../../Shared/Types';

export const State = {
  pendingRequest: null as QueuedRequest | null,
  requestQueue: [] as QueuedRequest[],
  requestIdSeq: 0,
  claudeWindow: null as BrowserWindow | null,
  claudeReady: false,
  currentStreamRes: null as StreamSink | null,
  streamBuffer: '',
  streamTimer: null as ReturnType<typeof setInterval> | null,
  streamDone: false,
  responseInProgress: false,
  fullResponseText: '',
  emittedContent: '',
  firstDelta: true,
  currentAllowedTools: null as Set<string> | null,
  tray: null as Tray | null,
  lastToolDelay: 0,
  lastQuotaReset: Date.now(),
};
