import type { MultiplayerRoomState } from '../game/types.ts';

type Listener = (room: MultiplayerRoomState | null, playerId: string | null, error: string | null) => void;

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private room: MultiplayerRoomState | null = null;
  private playerId: string | null = null;
  private lastError: string | null = null;
  private listeners = new Set<Listener>();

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

  private ensureSocket(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }
    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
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
        this.lastError = 'Unable to connect to multiplayer server.';
        this.emit();
        reject(new Error('WebSocket error'));
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
      };
    });
  }

  private async send(payload: Record<string, unknown>) {
    const socket = await this.ensureSocket();
    socket.send(JSON.stringify(payload));
  }

  public async quickMatch(name: string, levelNumber: number) {
    await this.send({ type: 'quick_match', name, levelNumber });
  }

  public async createRoom(name: string, levelNumber: number) {
    await this.send({ type: 'create_room', name, levelNumber });
  }

  public async joinRoom(name: string, roomId: string) {
    await this.send({ type: 'join_room', name, roomId });
  }

  public async setLevel(levelNumber: number) {
    await this.send({ type: 'set_level', levelNumber });
  }

  public async setReady(ready: boolean) {
    await this.send({ type: 'ready', ready });
  }

  public sendProgress(progressPct: number, finished: boolean, timeMs: number, mistakes: number) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'progress', progressPct, finished, timeMs, mistakes }));
  }

  public async rematch() {
    await this.send({ type: 'rematch' });
  }

  public leaveRoom() {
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
