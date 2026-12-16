import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { MAX_LEVEL } from './src/game/levelGenerator.ts';
import type { MultiplayerPlayerState, MultiplayerRoomState } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_ROOM_PLAYERS = 6;

interface ConnectedClient {
  ws: WebSocket;
  id: string;
  name: string;
  roomId: string | null;
}

interface InternalRoom {
  state: MultiplayerRoomState;
  clients: Map<string, ConnectedClient>;
  countdownTimer?: NodeJS.Timeout;
}

const rooms = new Map<string, InternalRoom>();

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: InternalRoom) {
  const payload = { type: 'room:state', room: room.state };
  for (const client of room.clients.values()) {
    sendJson(client.ws, payload);
  }
}

function removeClientFromRoom(client: ConnectedClient) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  if (!room) {
    client.roomId = null;
    return;
  }

  room.clients.delete(client.id);
  room.state.players = room.state.players.filter((p) => p.id !== client.id);
  client.roomId = null;

  if (room.clients.size === 0) {
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    rooms.delete(room.state.roomId);
  } else {
    if (room.state.status === 'COUNTDOWN' && room.clients.size < 2) {
      if (room.countdownTimer) clearInterval(room.countdownTimer);
      room.state.status = 'WAITING';
      room.state.countdownSec = 3;
    }
    broadcastRoom(room);
  }
}

function startRoomCountdown(room: InternalRoom) {
  if (room.state.status !== 'WAITING' || room.clients.size < 2) return;
  room.state.status = 'COUNTDOWN';
  room.state.countdownSec = 3;
  room.state.seed = `mp-${room.state.roomId}-${Date.now()}`;
  room.state.winnerId = null;
  room.state.players = room.state.players.map((p) => ({
    ...p,
    progressPct: 0,
    finished: false,
    finishTimeMs: null,
    mistakes: 0,
  }));
  broadcastRoom(room);

  if (room.countdownTimer) clearInterval(room.countdownTimer);
  room.countdownTimer = setInterval(() => {
    room.state.countdownSec -= 1;
    if (room.state.countdownSec <= 0) {
      if (room.countdownTimer) clearInterval(room.countdownTimer);
      room.state.status = 'RACING';
      room.state.countdownSec = 0;
    }
    broadcastRoom(room);
  }, 1000);
}

function createRoom(isPublic: boolean, levelNumber: number): InternalRoom {
  let code = makeRoomCode();
  while (rooms.has(code)) code = makeRoomCode();
  const clampedLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelNumber || 120)));
  const room: InternalRoom = {
    state: {
      roomId: code,
      isPublic,
      status: 'WAITING',
      levelNumber: clampedLevel,
      seed: `mp-${code}-init`,
      countdownSec: 3,
      winnerId: null,
      players: [],
    },
    clients: new Map(),
  };
  rooms.set(code, room);
  return room;
}

function addClientToRoom(room: InternalRoom, client: ConnectedClient): boolean {
  if (room.clients.size >= MAX_ROOM_PLAYERS || room.state.status === 'RACING') {
    return false;
  }
  removeClientFromRoom(client);
  client.roomId = room.state.roomId;
  room.clients.set(client.id, client);
  const playerState: MultiplayerPlayerState = {
    id: client.id,
    name: client.name,
    ready: false,
    progressPct: 0,
    finished: false,
    finishTimeMs: null,
    mistakes: 0,
  };
  room.state.players.push(playerState);
  sendJson(client.ws, { type: 'room:joined', playerId: client.id, room: room.state });
  broadcastRoom(room);
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/multiplayer/rooms', (_req, res) => {
    const publicWaiting = Array.from(rooms.values())
      .filter((r) => r.state.isPublic && r.state.status === 'WAITING' && r.clients.size < MAX_ROOM_PLAYERS)
      .map((r) => ({
        roomId: r.state.roomId,
        players: r.state.players.length,
        maxPlayers: MAX_ROOM_PLAYERS,
        levelNumber: r.state.levelNumber,
      }));
    res.json({ rooms: publicWaiting, totalOnline: Array.from(rooms.values()).reduce((sum, r) => sum + r.clients.size, 0) });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p_${Math.random().toString(36).slice(2, 10)}`;
    const client: ConnectedClient = {
      ws,
      id: clientId,
      name: 'Apex Pilot',
      roomId: null,
    };

    sendJson(ws, { type: 'connected', playerId: clientId });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          name?: string;
          roomId?: string;
          levelNumber?: number;
          ready?: boolean;
          progressPct?: number;
          finished?: boolean;
          timeMs?: number;
          mistakes?: number;
        };

        if (typeof msg.name === 'string' && msg.name.trim()) {
          client.name = msg.name.trim().slice(0, 24);
        }

        switch (msg.type) {
          case 'quick_match': {
            const targetLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(msg.levelNumber || 250)));
            const openRoom = Array.from(rooms.values()).find(
              (r) =>
                r.state.isPublic &&
                r.state.status === 'WAITING' &&
                r.clients.size < MAX_ROOM_PLAYERS,
            );
            const room = openRoom ?? createRoom(true, targetLevel);
            addClientToRoom(room, client);
            break;
          }

          case 'create_room': {
            const room = createRoom(false, msg.levelNumber || 250);
            addClientToRoom(room, client);
            break;
          }

          case 'join_room': {
            const code = (msg.roomId || '').trim().toUpperCase();
            const room = rooms.get(code);
            if (!room) {
              sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
              return;
            }
            if (!addClientToRoom(room, client)) {
              sendJson(ws, { type: 'error', message: `Room "${code}" is full or already racing.` });
            }
            break;
          }

          case 'set_level': {
            if (!client.roomId) return;
            const room = rooms.get(client.roomId);
            if (!room || room.state.status !== 'WAITING') return;
            room.state.levelNumber = Math.max(1, Math.min(MAX_LEVEL, Math.floor(msg.levelNumber || 1)));
            broadcastRoom(room);
            break;
          }

          case 'ready': {
            if (!client.roomId) return;
            const room = rooms.get(client.roomId);
            if (!room || room.state.status !== 'WAITING') return;
            const p = room.state.players.find((pl) => pl.id === client.id);
            if (p) {
              p.ready = msg.ready ?? !p.ready;
              broadcastRoom(room);
              if (room.state.players.length >= 2 && room.state.players.every((pl) => pl.ready)) {
                startRoomCountdown(room);
              }
            }
            break;
          }

          case 'progress': {
            if (!client.roomId) return;
            const room = rooms.get(client.roomId);
            if (!room || room.state.status !== 'RACING') return;
            const p = room.state.players.find((pl) => pl.id === client.id);
            if (!p) return;

            p.progressPct = Math.max(0, Math.min(100, Number(msg.progressPct ?? p.progressPct)));
            p.mistakes = Math.max(0, Math.floor(Number(msg.mistakes ?? p.mistakes)));

            if (msg.finished && !p.finished) {
              p.finished = true;
              p.progressPct = 100;
              p.finishTimeMs = Math.max(500, Math.floor(Number(msg.timeMs ?? 1000)));
              if (!room.state.winnerId) {
                room.state.winnerId = p.id;
              }
              if (room.state.players.every((pl) => pl.finished)) {
                room.state.status = 'FINISHED';
              }
            }
            broadcastRoom(room);
            break;
          }

          case 'rematch': {
            if (!client.roomId) return;
            const room = rooms.get(client.roomId);
            if (!room) return;
            room.state.status = 'WAITING';
            room.state.winnerId = null;
            room.state.players = room.state.players.map((pl) => ({
              ...pl,
              ready: pl.id === client.id,
              progressPct: 0,
              finished: false,
              finishTimeMs: null,
              mistakes: 0,
            }));
            broadcastRoom(room);
            break;
          }

          case 'leave': {
            removeClientFromRoom(client);
            break;
          }
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Zigzag Apex server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
