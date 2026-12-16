import { soundEngine } from '../utils/audio.ts';

interface CrazyGamesSDKv3 {
  init: () => Promise<void>;
  environment: 'crazygames' | 'local' | 'disabled';
  game: {
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    loadingStart?: () => void;
    loadingStop?: () => void;
    sdkGameLoadingStart?: () => void;
    sdkGameLoadingStop?: () => void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?: (cb: (settings: { muteAudio?: boolean }) => void) => void;
  };
  ad: {
    requestAd: (
      type: 'midgame' | 'rewarded',
      callbacks?: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      },
    ) => void;
  };
  user: {
    isUserAccountAvailable?: boolean;
    getUser: () => Promise<{ username: string; profilePictureUrl?: string } | null>;
    showAuthPrompt?: () => Promise<{ username: string; profilePictureUrl?: string } | null>;
  };
  data: {
    setItem: (key: string, value: string) => void;
    getItem: (key: string) => string | null;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

class CrazyGamesBridge {
  private initPromise: Promise<void> | null = null;
  private sdkReady = false;
  private environment: 'crazygames' | 'standalone' = 'standalone';
  private pendingQueue: Array<() => void> = [];

  private waitForSdk(maxAttempts = 60, intervalMs = 50): Promise<CrazyGamesSDKv3 | null> {
    return new Promise((resolve) => {
      let attempts = 0;
      const poll = () => {
        const sdk = window.CrazyGames?.SDK;
        if (sdk) {
          resolve(sdk);
          return;
        }
        attempts++;
        if (attempts >= maxAttempts) {
          resolve(null);
          return;
        }
        setTimeout(poll, intervalMs);
      };
      poll();
    });
  }

  private runWhenReady(fn: (sdk: CrazyGamesSDKv3) => void): void {
    const sdk = window.CrazyGames?.SDK;
    if (this.sdkReady && sdk) {
      try {
        fn(sdk);
      } catch {
        // No-op outside portal
      }
      return;
    }
    this.pendingQueue.push(() => {
      const readySdk = window.CrazyGames?.SDK;
      if (this.sdkReady && readySdk) {
        try {
          fn(readySdk);
        } catch {
          // No-op
        }
      }
    });
  }

  private flushQueue(): void {
    const queued = this.pendingQueue.splice(0, this.pendingQueue.length);
    for (const task of queued) {
      task();
    }
  }

  public init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        const sdk = await this.waitForSdk();
        if (!sdk) {
          this.pendingQueue.length = 0;
          return;
        }
        await sdk.init();
        if (sdk.environment === 'disabled') {
          this.sdkReady = false;
          this.environment = 'standalone';
          this.pendingQueue.length = 0;
          return;
        }
        this.sdkReady = true;
        this.environment = sdk.environment === 'crazygames' ? 'crazygames' : 'standalone';

        if (typeof sdk.game?.loadingStop === 'function') {
          sdk.game.loadingStop();
        } else if (typeof sdk.game?.sdkGameLoadingStop === 'function') {
          sdk.game.sdkGameLoadingStop();
        }

        const settings = sdk.game?.settings;
        if (settings && typeof settings.muteAudio === 'boolean') {
          soundEngine.setAdMuted(settings.muteAudio);
        }
        sdk.game?.addSettingsChangeListener?.((next) => {
          if (next && typeof next.muteAudio === 'boolean') {
            soundEngine.setAdMuted(next.muteAudio);
          }
        });

        this.flushQueue();
      } catch {
        this.sdkReady = false;
        this.environment = 'standalone';
        this.pendingQueue.length = 0;
      }
    })();
    return this.initPromise;
  }

  public isCrazyGames(): boolean {
    return this.sdkReady && this.environment === 'crazygames';
  }

  public async getUser(): Promise<{ username: string; profilePictureUrl?: string } | null> {
    try {
      await this.init();
      const sdk = window.CrazyGames?.SDK;
      if (!this.sdkReady || !sdk?.user?.getUser) return null;
      return await sdk.user.getUser();
    } catch {
      return null;
    }
  }

  public async promptAuth(): Promise<{ username: string; profilePictureUrl?: string } | null> {
    try {
      await this.init();
      const sdk = window.CrazyGames?.SDK;
      if (!this.sdkReady || !sdk?.user?.showAuthPrompt) return null;
      return await sdk.user.showAuthPrompt();
    } catch {
      return null;
    }
  }

  public gameplayStart(): void {
    this.runWhenReady((sdk) => {
      sdk.game?.gameplayStart?.();
    });
  }

  public gameplayStop(): void {
    this.runWhenReady((sdk) => {
      sdk.game?.gameplayStop?.();
    });
  }

  public happytime(): void {
    this.runWhenReady((sdk) => {
      sdk.game?.happytime?.();
    });
  }

  public requestRewardedAd(): Promise<boolean> {
    return new Promise((resolve) => {
      const sdk = window.CrazyGames?.SDK;
      if (!this.sdkReady || !sdk?.ad || this.environment !== 'crazygames') {
        resolve(true);
        return;
      }
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        soundEngine.setAdMuted(false);
        resolve(ok);
      };
      try {
        soundEngine.setAdMuted(true);
        sdk.ad.requestAd('rewarded', {
          adStarted: () => {
            soundEngine.setAdMuted(true);
          },
          adFinished: () => finish(true),
          adError: () => finish(false),
        });
      } catch {
        finish(false);
      }
    });
  }

  public requestMidgameAd(): Promise<void> {
    return new Promise((resolve) => {
      const sdk = window.CrazyGames?.SDK;
      if (!this.sdkReady || !sdk?.ad || this.environment !== 'crazygames') {
        resolve();
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        soundEngine.setAdMuted(false);
        resolve();
      };
      try {
        soundEngine.setAdMuted(true);
        sdk.ad.requestAd('midgame', {
          adStarted: () => {
            soundEngine.setAdMuted(true);
          },
          adFinished: finish,
          adError: finish,
        });
      } catch {
        finish();
      }
    });
  }

  public saveItem(key: string, value: string): void {
    try {
      if (this.sdkReady && this.environment === 'crazygames' && window.CrazyGames?.SDK?.data) {
        window.CrazyGames.SDK.data.setItem(key, value);
      }
    } catch {
      // Ignore storage fallback
    }
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore quota
    }
  }

  public loadItem(key: string): string | null {
    try {
      if (this.sdkReady && this.environment === 'crazygames' && window.CrazyGames?.SDK?.data) {
        const val = window.CrazyGames.SDK.data.getItem(key);
        if (val) return val;
      }
    } catch {
      // Ignore
    }
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
}

export const crazyGames = new CrazyGamesBridge();
