import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import type { Db } from './db.js';
import { createDocState, applyRemote, type DocState, type NovaDocument, type Op, normalizeDocument } from '@nova/core';
import { findUserById, verifyToken } from './auth.js';
import { getRole, type Role } from './permissions.js';
import { loadDocument, saveDocument } from './repositories.js';

interface RoomMember {
  ws: WebSocket;
  userId: string;
  name: string;
  color: string;
  selection: string[];
  cursor: { x: number; y: number } | null;
  editingNode: string | null;
  joinedAt: number;
}

interface Room {
  projectId: string;
  state: DocState;
  rev: number;
  members: Map<string, RoomMember>;
  dirty: boolean;
  persistTimer: NodeJS.Timeout | null;
  lastVersionAt: number;
  opsSinceVersion: number;
}

export interface PresenceEntry {
  userId: string;
  name: string;
  color: string;
  selection: string[];
  cursor: { x: number; y: number } | null;
  editingNode: string | null;
}

export class CollabHub {
  private rooms = new Map<string, Room>();
  private wss: WebSocketServer;
  private heartbeat: NodeJS.Timeout;

  constructor(private db: Db, private secret: string) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
    this.heartbeat = setInterval(() => this.sweep(), 30_000);
    this.heartbeat.unref?.();
  }

  attach(server: Server): void {
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => this.onConnection(ws));
    });
  }

  close(): void {
    clearInterval(this.heartbeat);
    for (const room of this.rooms.values()) {
      if (room.persistTimer) clearTimeout(room.persistTimer);
      this.flush(room);
    }
    this.wss.close();
  }

  private onConnection(ws: WebSocket): void {
    let joined: { projectId: string; userId: string } | null = null;
    const alive = { value: true };
    let windowStart = Date.now();
    let messages = 0;
    (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
    ws.on('pong', () => { (ws as WebSocket & { isAlive?: boolean }).isAlive = true; });

    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - windowStart > 10_000) {
        windowStart = now;
        messages = 0;
      }
      messages += 1;
      if (messages > 240) {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      const type = String(message.type ?? '');
      if (type === 'join') {
        const token = String(message.token ?? '');
        const projectId = String(message.projectId ?? '');
        const payload = verifyToken(token, this.secret);
        if (!payload) {
          ws.send(JSON.stringify({ type: 'error', code: 'auth', message: 'Invalid or expired session.' }));
          ws.close();
          return;
        }
        const user = findUserById(this.db, payload.sub);
        if (!user) {
          ws.close();
          return;
        }
        const role = getRole(this.db, projectId, user.id);
        if (!role) {
          ws.send(JSON.stringify({ type: 'error', code: 'forbidden', message: 'You do not have access to this project.' }));
          ws.close();
          return;
        }
        const room = this.room(projectId);
        const member: RoomMember = {
          ws, userId: user.id, name: user.displayName, color: user.avatarColor,
          selection: [], cursor: null, editingNode: null, joinedAt: Date.now(),
        };
        room.members.set(user.id, member);
        joined = { projectId, userId: user.id };
        ws.send(JSON.stringify({
          type: 'init',
          projectId,
          role,
          rev: room.rev,
          doc: room.state.doc,
          clocks: room.state.clocks,
          lamport: room.state.lamport,
          presence: this.presence(projectId),
          site: room.state.site,
        }));
        this.broadcastPresence(projectId);
        return;
      }
      if (!joined) {
        ws.send(JSON.stringify({ type: 'error', code: 'not-joined', message: 'Join a project first.' }));
        return;
      }
      const room = this.rooms.get(joined.projectId);
      if (!room) return;
      const member = room.members.get(joined.userId);
      if (!member) return;
      const role: Role | null = getRole(this.db, joined.projectId, joined.userId);
      if (!role) {
        ws.close();
        return;
      }
      if (type === 'ops') {
        if (role === 'viewer' || role === 'commenter') {
          ws.send(JSON.stringify({ type: 'error', code: 'read-only', message: 'Your role cannot edit this project.' }));
          return;
        }
        const ops = Array.isArray(message.ops) ? (message.ops as Op[]).slice(0, 500) : [];
        const accepted: Op[] = [];
        for (const op of ops) {
          if (!isValidOp(op)) continue;
          applyRemote(room.state, op);
          accepted.push(op);
        }
        if (!accepted.length) return;
        room.rev += 1;
        this.markDirty(room);
        this.broadcast(joined.projectId, { type: 'ops', ops: accepted, rev: room.rev, by: joined.userId }, joined.userId);
        ws.send(JSON.stringify({ type: 'ack', rev: room.rev, count: accepted.length }));
        return;
      }
      if (type === 'selection') {
        member.selection = Array.isArray(message.ids) ? (message.ids as unknown[]).slice(0, 50).map(String) : [];
        this.broadcastPresence(joined.projectId, joined.userId);
        return;
      }
      if (type === 'cursor') {
        const x = Number(message.x);
        const y = Number(message.y);
        member.cursor = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
        this.broadcastPresence(joined.projectId, joined.userId);
        return;
      }
      if (type === 'editing') {
        member.editingNode = message.nodeId ? String(message.nodeId) : null;
        this.broadcastPresence(joined.projectId, joined.userId);
        return;
      }
      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', at: Date.now() }));
        return;
      }
      if (type === 'snapshot-request') {
        ws.send(JSON.stringify({
          type: 'snapshot',
          doc: room.state.doc,
          clocks: room.state.clocks,
          lamport: room.state.lamport,
          rev: room.rev,
        }));
      }
    });

    ws.on('close', () => {
      if (!joined) return;
      const room = this.rooms.get(joined.projectId);
      if (!room) return;
      room.members.delete(joined.userId);
      this.broadcastPresence(joined.projectId);
      if (room.members.size === 0) {
        this.flush(room);
      }
    });
    ws.on('error', () => { /* handled by close */ });
    void alive;
  }

  private sweep(): void {
    this.wss.clients.forEach((client) => {
      const socket = client as WebSocket & { isAlive?: boolean };
      if (socket.isAlive === false) {
        socket.terminate();
        return;
      }
      socket.isAlive = false;
      try {
        socket.ping();
      } catch {
        /* ignore */
      }
    });
  }

  private room(projectId: string): Room {
    const existing = this.rooms.get(projectId);
    if (existing) return existing;
    const loaded = loadDocument(this.db, projectId);
    const doc = normalizeDocument(loaded?.doc ?? {});
    const state = createDocState(doc, 'srv', (loaded?.clocks ?? {}) as never, loaded?.lamport ?? 0);
    const room: Room = {
      projectId,
      state,
      rev: loaded?.rev ?? 0,
      members: new Map(),
      dirty: false,
      persistTimer: null,
      lastVersionAt: Date.now(),
      opsSinceVersion: 0,
    };
    this.rooms.set(projectId, room);
    return room;
  }

  private markDirty(room: Room): void {
    room.dirty = true;
    room.opsSinceVersion += 1;
    if (room.persistTimer) return;
    room.persistTimer = setTimeout(() => {
      room.persistTimer = null;
      this.flush(room);
    }, 500);
    room.persistTimer.unref?.();
  }

  flush(room: Room): void {
    if (!room.dirty) return;
    saveDocument(this.db, room.projectId, room.state.doc, room.state.clocks, room.state.lamport, room.rev);
    room.dirty = false;
  }

  presence(projectId: string): PresenceEntry[] {
    const room = this.rooms.get(projectId);
    if (!room) return [];
    return [...room.members.values()].map((m) => ({
      userId: m.userId,
      name: m.name,
      color: m.color,
      selection: m.selection,
      cursor: m.cursor,
      editingNode: m.editingNode,
    }));
  }

  broadcastPresence(projectId: string, exceptUserId?: string): void {
    const presence = this.presence(projectId);
    this.broadcast(projectId, { type: 'presence', users: presence }, exceptUserId);
  }

  broadcast(projectId: string, message: unknown, exceptUserId?: string): void {
    const room = this.rooms.get(projectId);
    if (!room) return;
    const payload = JSON.stringify(message);
    for (const [userId, member] of room.members) {
      if (userId === exceptUserId) continue;
      if (member.ws.readyState === WebSocket.OPEN) {
        try {
          member.ws.send(payload);
        } catch {
          /* ignore dead sockets */
        }
      }
    }
  }

  sendToUser(userId: string, message: unknown): void {
    const payload = JSON.stringify(message);
    for (const room of this.rooms.values()) {
      const member = room.members.get(userId);
      if (member && member.ws.readyState === WebSocket.OPEN) {
        try {
          member.ws.send(payload);
        } catch {
          /* ignore */
        }
      }
    }
  }

  onlineUserIds(): string[] {
    const ids = new Set<string>();
    for (const room of this.rooms.values()) for (const userId of room.members.keys()) ids.add(userId);
    return [...ids];
  }

  isOnline(projectId: string, userId: string): boolean {
    return Boolean(this.rooms.get(projectId)?.members.get(userId));
  }

  getDoc(projectId: string): NovaDocument | null {
    return this.rooms.get(projectId)?.state.doc ?? null;
  }

  replaceDoc(projectId: string, doc: NovaDocument, rev: number, clocks: Record<string, { l: number; s: string }> = {}, lamport = 0): void {
    const room = this.room(projectId);
    room.state.doc = normalizeDocument(doc);
    room.state.clocks = clocks;
    room.state.lamport = Math.max(room.state.lamport, lamport);
    room.rev = Math.max(room.rev + 1, rev);
    this.markDirty(room);
    this.broadcast(projectId, { type: 'snapshot', doc: room.state.doc, clocks: room.state.clocks, lamport: room.state.lamport, rev: room.rev });
  }

  snapshot(projectId: string): { doc: unknown; clocks: unknown; lamport: number; rev: number } | null {
    const room = this.rooms.get(projectId);
    if (!room) return null;
    return { doc: room.state.doc, clocks: room.state.clocks, lamport: room.state.lamport, rev: room.rev };
  }

  applyExternalOps(projectId: string, ops: unknown[]): number {
    const room = this.room(projectId);
    const accepted = ops.filter(isValidOp);
    if (!accepted.length) return room.rev;
    for (const op of accepted) applyRemote(room.state, op);
    room.rev += 1;
    this.markDirty(room);
    this.broadcast(projectId, { type: 'ops', ops: accepted, rev: room.rev, by: 'server' });
    return room.rev;
  }

  async shutdown(): Promise<void> {
    for (const room of this.rooms.values()) {
      if (room.persistTimer) clearTimeout(room.persistTimer);
      this.flush(room);
    }
    for (const client of this.wss.clients) client.close();
  }
}

function isValidOp(op: unknown): op is Op {
  if (!op || typeof op !== 'object') return false;
  const candidate = op as Record<string, unknown>;
  const kinds = new Set(['node.add', 'node.del', 'node.move', 'node.set', 'screen.add', 'screen.del', 'screen.set', 'doc.set', 'asset.add', 'asset.del', 'component.add', 'component.del']);
  if (!kinds.has(String(candidate.k))) return false;
  if (typeof candidate.clock !== 'object' || candidate.clock === null) return false;
  const clock = candidate.clock as Record<string, unknown>;
  if (typeof clock.l !== 'number' || !Number.isFinite(clock.l) || clock.l < 0) return false;
  if (typeof clock.s !== 'string' || clock.s.length > 128) return false;
  if (JSON.stringify(candidate).length >= 512 * 1024) return false;

  const id = candidate.id;
  const safeId = typeof id === 'string' && id.length > 0 && id.length <= 160;
  const safePath = (value: unknown): boolean => {
    if (typeof value !== 'string' || value.length === 0 || value.length > 240) return false;
    if (!/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/.test(value)) return false;
    return !value.split('.').some((part) => ['__proto__', 'prototype', 'constructor'].includes(part));
  };
  const safeParent = candidate.parentId === null || (typeof candidate.parentId === 'string' && candidate.parentId.length <= 160);
  const safeOrder = typeof candidate.order === 'string' && candidate.order.length > 0 && candidate.order.length <= 240;
  const objectWithId = (value: unknown): boolean => Boolean(value) && typeof value === 'object' && typeof (value as Record<string, unknown>).id === 'string';
  const validTree = (value: unknown, depth = 0, count = { n: 0 }): boolean => {
    if (depth > 40 || !objectWithId(value)) return false;
    count.n += 1;
    if (count.n > 5000) return false;
    const node = value as Record<string, unknown>;
    if (typeof node.type !== 'string') return false;
    if (node.children === undefined) return true;
    if (!Array.isArray(node.children)) return false;
    return node.children.every((child) => validTree(child, depth + 1, count));
  };

  switch (candidate.k) {
    case 'node.add':
      return safeId && typeof candidate.screenId === 'string' && safeParent && validTree(candidate.node) && (candidate.node as Record<string, unknown>).id === id;
    case 'node.del':
      return safeId;
    case 'node.move':
      return safeId && typeof candidate.screenId === 'string' && safeParent && safeOrder;
    case 'node.set':
      return safeId && safePath(candidate.path);
    case 'screen.add': {
      const screen = candidate.screen as Record<string, unknown> | undefined;
      return objectWithId(screen) && Array.isArray(screen!.nodes) && (screen!.nodes as unknown[]).length <= 5000 && (screen!.nodes as unknown[]).every((node) => validTree(node));
    }
    case 'screen.del':
      return safeId;
    case 'screen.set':
      return safeId && safePath(candidate.path);
    case 'doc.set':
      return safePath(candidate.path);
    case 'asset.add':
      return objectWithId(candidate.asset);
    case 'asset.del':
      return safeId;
    case 'component.add':
      return objectWithId(candidate.component);
    case 'component.del':
      return safeId;
    default:
      return false;
  }
}
