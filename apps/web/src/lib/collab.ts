import { API_BASE, type Presence } from './api';

export type CollabStatus = 'idle' | 'connecting' | 'online' | 'offline' | 'error';

export interface CollabHandlers {
  onInit: (message: any) => void;
  onOps: (message: any) => void;
  onPresence: (users: Presence[]) => void;
  onSnapshot: (message: any) => void;
  onNotification: (notification: any) => void;
  onComment: (message: any) => void;
  onAck?: (message: any) => void;
  onStatus: (status: CollabStatus, detail?: string) => void;
}

export class CollabClient {
  private ws: WebSocket | null = null;
  private projectId = '';
  private token = '';
  private handlers: CollabHandlers | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByUser = false;
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  connect(projectId: string, token: string, handlers: CollabHandlers): void {
    this.close();
    this.closedByUser = false;
    this.projectId = projectId;
    this.token = token;
    this.handlers = handlers;
    this.open();
  }

  private open(): void {
    if (!this.handlers || this.closedByUser) return;
    this.handlers.onStatus(this.reconnectAttempts === 0 ? 'connecting' : 'offline');
    const base = API_BASE || window.location.origin;
    const target = new URL(base, window.location.origin);
    target.protocol = target.protocol === 'https:' ? 'wss:' : 'ws:';
    target.pathname = '/ws';
    target.search = '';
    target.hash = '';
    const url = target.toString();
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      this.handlers.onStatus('error', (error as Error).message);
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.reconnectAttempts = 0;
      ws.send(JSON.stringify({ type: 'join', projectId: this.projectId, token: this.token }));
      if (this.heartbeat) clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
      }, 25000);
    };
    ws.onmessage = (event) => {
      let message: any;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      const handlers = this.handlers;
      if (!handlers) return;
      switch (message.type) {
        case 'init':
          handlers.onStatus('online');
          handlers.onInit(message);
          break;
        case 'ops':
          handlers.onOps(message);
          break;
        case 'ack':
          handlers.onAck?.(message);
          break;
        case 'presence':
          handlers.onPresence(message.users ?? []);
          break;
        case 'snapshot':
          handlers.onSnapshot(message);
          break;
        case 'notification':
          handlers.onNotification(message.notification);
          break;
        case 'comment':
        case 'comment:update':
        case 'comment:delete':
          handlers.onComment(message);
          break;
        case 'error':
          handlers.onStatus(message.code === 'forbidden' ? 'error' : 'online', message.message);
          if (message.code === 'auth' || message.code === 'forbidden') {
            this.closedByUser = true;
            ws.close();
          }
          break;
        default:
          break;
      }
    };
    ws.onclose = () => {
      if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
      if (this.closedByUser) {
        this.handlers?.onStatus('idle');
        return;
      }
      this.handlers?.onStatus('offline');
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      this.handlers?.onStatus('offline');
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUser) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delay = Math.min(15000, 800 * 2 ** this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  sendOps(ops: unknown[]): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type: 'ops', ops }));
    return true;
  }

  sendSelection(ids: string[]): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'selection', ids }));
  }

  sendCursor(x: number, y: number): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'cursor', x, y }));
  }

  sendEditing(nodeId: string | null): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'editing', nodeId }));
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

export const collab = new CollabClient();
