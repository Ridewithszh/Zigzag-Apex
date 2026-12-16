import type { MultiplayerPlayerState, MultiplayerRoomState } from '../game/types.ts';

type Listener = (room: MultiplayerRoomState | null, playerId: string | null, error: string | null) => void;

const BOT_NAMES = ['Nova-X', 'Vortex', 'Pulse-9', 'Kinetix', 'ApexBot'];

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private room: MultiplayerRoomState | null = null;
  private playerId: string | null = null;
  private lastError: string | null = null;
  private listeners = new Set<Listener>();
  private localMode = false;
  private localCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private localRaceTimer: ReturnType<typeof setInterval> | null = null;
  private botSpeeds = new Map<string, number>();

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.room, this.playerId, this.lastError);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    for (const fn of this.listeners) {
      fn(this.room, this.playerId, this.lastError);
    }
  }

  private isStaticHost(): boolean {
    if (typeof window === 'undefined') return false;
    const h = window.location.hostname.toLowerCase();
    return h.endsWith('.github.io') || h.includes('crazygames') || window.location.protocol === 'file:';
  }

  private clearLocalTimers() {
    if (this.localCountdownTimer) {
      clearInterval(this.localCountdownTimer);
      this.localCountdownTimer = null;
    }
    if (this.localRaceTimer) {
      clearInterval(this.localRaceTimer);
      this.localRaceTimer = null;
    }
  }

  private createLocalRoom(name: string, levelNumber: number, isPublic: boolean, forcedCode?: string) {
    this.clearLocalTimers();
    this.localMode = true;
    const myId = 'p-local-1';
    this.playerId = myId;
    const code = (forcedCode || makeRoomCode()).toUpperCase();
    const lv = Math.max(1, Math.min(10000, Math.floor(levelNumber || 1)));
    const rivalCount = isPublic ? 5 : 2;

    const players: MultiplayerPlayerState[] = [
      {
        id: myId,
        name: name.trim() || 'Apex Pilot',
        ready: false,
        progressPct: 0,
        finished: false,
        finishTimeMs: null,
        mistakes: 0,
      },
    ];

    this.botSpeeds.clear();
    for (let i = 0; i < rivalCount; i++) {
      const bid = `bot-${i + 1}`;
      this.botSpeeds.set(bid, 2.2 + Math.random() * 1.4);
      players.push({
        id: bid,
        name: BOT_NAMES[i % BOT_NAMES.length],
        ready: true,
        progressPct: 0,
        finished: false,
        finishTimeMs: null,
        mistakes: 0,
      });
    }

    this.room = {
      roomId: code,
      isPublic,
      status: 'WAITING',
      levelNumber: lv,
      seed: `mp-${code}-${lv}`,
      countdownSec: 3,
      winnerId: null,
      players,
    };
    this.lastError = null;
    this.emit();
  }

  private startLocalCountdown() {
    if (!this.room) return;
    this.clearLocalTimers();
    this.room = {
      ...this.room,
      status: 'COUNTDOWN',
      countdownSec: 3,
      seed: `mp-${this.room.roomId}-${Date.now()}`,
      winnerId: null,
      players: this.room.players.map((p) => ({
        ...p,
        progressPct: 0,
        finished: false,
        finishTimeMs: null,
        mistakes: 0,
      })),
    };
    this.emit();

    this.localCountdownTimer = setInterval(() => {
      if (!this.room) {
        this.clearLocalTimers();
        return;
      }
      const nextSec = this.room.countdownSec - 1;
      if (nextSec <= 0) {
        if (this.localCountdownTimer) {
          clearInterval(this.localCountdownTimer);
          this.localCountdownTimer = null;
        }
        this.room = {
          ...this.room,
          status: 'RACING',
          countdownSec: 0,
        };
        this.emit();
        this.startLocalBotRaceLoop();
      } else {
        this.room = { ...this.room, countdownSec: nextSec };
        this.emit();
      }
    }, 800);
  }

  private startLocalBotRaceLoop() {
    if (this.localRaceTimer) clearInterval(this.localRaceTimer);
    const startMs = Date.now();
    this.localRaceTimer = setInterval(() => {
      if (!this.room || this.room.status !== 'RACING') {
        if (this.localRaceTimer) {
          clearInterval(this.localRaceTimer);
          this.localRaceTimer = null;
        }
        return;
      }
      let winnerId = this.room.winnerId;
      let anyRunning = false;
      const nextPlayers = this.room.players.map((p) => {
        if (!p.id.startsWith('bot-')) {
          if (!p.finished) anyRunning = true;
          return p;
        }
        if (p.finished) return p;
        anyRunning = true;
        const spd = this.botSpeeds.get(p.id) ?? 2.6;
        const nextPct = Math.min(100, p.progressPct + spd * 0.25);
        const fin = nextPct >= 100;
        if (fin && !winnerId) winnerId = p.id;
        return {
          ...p,
          progressPct: nextPct,
          finished: fin,
          finishTimeMs: fin ? Date.now() - startMs : null,
        };
      });
      this.room = {
        ...this.room,
        winnerId,
        status: anyRunning ? 'RACING' : 'FINISHED',
        players: nextPlayers,
      };
      this.emit();
    }, 250);
  }

  private ensureSocket(): Promise<WebSocket> {
    if (this.localMode || this.isStaticHost()) {
      this.localMode = true;
      return Promise.reject(new Error('STATIC_HOST'));
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const socket = new WebSocket(url);
      this.ws = socket;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.localMode = true;
          try {
            socket.close();
          } catch {
            // Ignore
          }
          reject(new Error('WS_TIMEOUT'));
        }
      }, 1500);

      socket.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.lastError = null;
        resolve(socket);
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            playerId?: string;
            room?: MultiplayerRoomState;
            message?: string;
          };
          if (msg.type === 'connected' && msg.playerId) {
            this.playerId = msg.playerId;
            this.emit();
          } else if ((msg.type === 'room:joined' || msg.type === 'room:state') && msg.room) {
            if (msg.playerId) this.playerId = msg.playerId;
            this.room = msg.room;
            this.lastError = null;
            this.emit();
          } else if (msg.type === 'error' && msg.message) {
            this.lastError = msg.message;
            this.emit();
          }
        } catch {
          // Ignore invalid JSON
        }
      };

      socket.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.localMode = true;
        reject(new Error('WS_FALLBACK'));
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
      };
    });
  }

  private async sendOrFallback(payload: Record<string, unknown>, fallbackFn: () => void) {
    try {
      const socket = await this.ensureSocket();
      socket.send(JSON.stringify(payload));
    } catch {
      fallbackFn();
    }
  }

  public async quickMatch(name: string, levelNumber: number) {
    await this.sendOrFallback(
      { type: 'quick_match', name, levelNumber },
      () => this.createLocalRoom(name, levelNumber, true),
    );
  }

  public async createRoom(name: string, levelNumber: number) {
    await this.sendOrFallback(
      { type: 'create_room', name, levelNumber },
      () => this.createLocalRoom(name, levelNumber, false),
    );
  }

  public async joinRoom(name: string, roomId: string) {
    await this.sendOrFallback(
      { type: 'join_room', name, roomId },
      () => this.createLocalRoom(name, 1, false, roomId),
    );
  }

  public async setLevel(levelNumber: number) {
    await this.sendOrFallback(
      { type: 'set_level', levelNumber },
      () => {
        if (!this.room) return;
        const lv = Math.max(1, Math.min(10000, Math.floor(levelNumber || 1)));
        this.room = { ...this.room, levelNumber: lv };
        this.emit();
      },
    );
  }

  public async setReady(ready: boolean) {
    await this.sendOrFallback(
      { type: 'ready', ready },
      () => {
        if (!this.room || !this.playerId) return;
        this.room = {
          ...this.room,
          players: this.room.players.map((p) => (p.id === this.playerId ? { ...p, ready } : p)),
        };
        this.emit();
        if (ready && this.room.players.every((p) => p.ready)) {
          this.startLocalCountdown();
        }
      },
    );
  }

  public sendProgress(progressPct: number, finished: boolean, timeMs: number, mistakes: number) {
    if (this.localMode && this.room && this.playerId) {
      let winnerId = this.room.winnerId;
      if (finished && !winnerId) winnerId = this.playerId;
      this.room = {
        ...this.room,
        winnerId,
        players: this.room.players.map((p) =>
          p.id === this.playerId
            ? {
                ...p,
                progressPct,
                finished,
                finishTimeMs: finished ? timeMs : null,
                mistakes,
              }
            : p,
        ),
      };
      this.emit();
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'progress', progressPct, finished, timeMs, mistakes }));
  }

  public async rematch() {
    await this.sendOrFallback(
      { type: 'rematch' },
      () => {
        if (!this.room) return;
        this.clearLocalTimers();
        this.room = {
          ...this.room,
          status: 'WAITING',
          countdownSec: 3,
          winnerId: null,
          players: this.room.players.map((p) => ({
            ...p,
            ready: p.id.startsWith('bot-'),
            progressPct: 0,
            finished: false,
            finishTimeMs: null,
            mistakes: 0,
          })),
        };
        this.emit();
      },
    );
  }

  public leaveRoom() {
    this.clearLocalTimers();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave' }));
    }
    this.room = null;
    this.lastError = null;
    this.emit();
  }

  public getState() {
    return { room: this.room, playerId: this.playerId, error: this.lastError };
  }
}

export const multiplayerClient = new MultiplayerClient();
