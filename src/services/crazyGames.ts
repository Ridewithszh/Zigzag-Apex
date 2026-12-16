import { soundEngine } from '../utils/audio.ts';

interface CrazyGamesSDKv3 {
  init: () => Promise<void>;
  environment: 'crazygames' | 'local' | 'disabled';
  game: {
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    sdkGameLoadingStart?: () => void;
    sdkGameLoadingStop?: () => void;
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
  private initialized = false;
  private environment: 'crazygames' | 'standalone' = 'standalone';

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return;
      await Promise.race([
        sdk.init(),
        new Promise<void>((resolve) => setTimeout(resolve, 1200)),
      ]);
      if (sdk.environment === 'crazygames') {
        this.environment = 'crazygames';
      }
      sdk.game?.sdkGameLoadingStop?.();
    } catch {
      this.environment = 'standalone';
    }
  }

  public isCrazyGames(): boolean {
    return this.environment === 'crazygames';
  }

  public gameplayStart(): void {
    try {
      window.CrazyGames?.SDK?.game?.gameplayStart();
    } catch {
      // No-op outside portal
    }
  }

  public gameplayStop(): void {
    try {
      window.CrazyGames?.SDK?.game?.gameplayStop();
    } catch {
      // No-op outside portal
    }
  }

  public happytime(): void {
    try {
      window.CrazyGames?.SDK?.game?.happytime();
    } catch {
      // No-op outside portal
    }
  }

  public requestRewardedAd(): Promise<boolean> {
    return new Promise((resolve) => {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk?.ad || this.environment !== 'crazygames') {
        // Graceful standalone reward fallback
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
      if (!sdk?.ad || this.environment !== 'crazygames') {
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
      if (this.environment === 'crazygames' && window.CrazyGames?.SDK?.data) {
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
      if (this.environment === 'crazygames' && window.CrazyGames?.SDK?.data) {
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
