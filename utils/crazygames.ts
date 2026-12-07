/**
 * Defensive CrazyGames HTML5 SDK v3 wrapper.
 * Safely no-ops outside CrazyGames and prevents duplicate lifecycle calls.
 */

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown, errorData?: unknown) => void;
}

interface CrazyGamesSdkV3 {
  init: () => Promise<void>;
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
  };
  ad: {
    requestAd: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
  data?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem?: (key: string) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSdkV3;
    };
  }
}

let initPromise: Promise<boolean> | null = null;
let sdkReady = false;
let loadingStarted = false;
let loadingStopped = false;
let gameplayActive = false;

function getSdk(): CrazyGamesSdkV3 | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.CrazyGames?.SDK;
}

function matchesCrazyGamesOrigin(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes('crazygames.com') ||
    lower.includes('crazygames.io') ||
    lower.includes('crazygames.dev')
  );
}

/** True when running inside CrazyGames portal/preview or with the CrazyGames SDK loaded. */
export function isCrazyGamesEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  if (getSdk()) return true;
  if (matchesCrazyGamesOrigin(window.location.hostname)) return true;
  if (typeof document !== 'undefined' && matchesCrazyGamesOrigin(document.referrer || '')) {
    return true;
  }
  try {
    const ancestors = window.location.ancestorOrigins;
    if (ancestors) {
      for (let i = 0; i < ancestors.length; i++) {
        if (matchesCrazyGamesOrigin(ancestors[i])) return true;
      }
    }
  } catch {
    // ignore cross-origin restrictions
  }
  return false;
}

/** Initializes CrazyGames SDK v3 once and syncs queued loading signals. */
export function initCrazyGames(): Promise<boolean> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sdk = getSdk();
    if (!sdk || typeof sdk.init !== 'function') {
      return false;
    }
    try {
      await sdk.init();
      sdkReady = true;
      if (loadingStarted) {
        try {
          sdk.game?.loadingStart?.();
        } catch {
          // ignore
        }
      }
      if (loadingStopped) {
        try {
          sdk.game?.loadingStop?.();
        } catch {
          // ignore
        }
      }
      if (gameplayActive) {
        try {
          sdk.game?.gameplayStart?.();
        } catch {
          // ignore
        }
      }
      return true;
    } catch (err) {
      console.warn('[CrazyGames] SDK init failed:', err);
      return false;
    }
  })();

  return initPromise;
}

/** Signals the start of game asset loading. */
export function cgLoadingStart(): void {
  if (loadingStarted) return;
  loadingStarted = true;
  if (!sdkReady) return;
  try {
    getSdk()?.game?.loadingStart?.();
  } catch {
    // ignore
  }
}

/** Signals the end of game asset loading. */
export function cgLoadingStop(): void {
  if (loadingStopped) return;
  loadingStopped = true;
  if (!sdkReady) return;
  try {
    getSdk()?.game?.loadingStop?.();
  } catch {
    // ignore
  }
}

/** Signals active gameplay start/resume without duplicate calls. */
export function cgGameplayStart(): void {
  if (gameplayActive) return;
  gameplayActive = true;
  if (!sdkReady) return;
  try {
    getSdk()?.game?.gameplayStart?.();
  } catch {
    // ignore
  }
}

/** Signals gameplay pause/stop without duplicate calls. */
export function cgGameplayStop(): void {
  if (!gameplayActive) return;
  gameplayActive = false;
  if (!sdkReady) return;
  try {
    getSdk()?.game?.gameplayStop?.();
  } catch {
    // ignore
  }
}

/** Triggers CrazyGames celebration confetti on major achievements. */
export function cgHappytime(): void {
  if (!sdkReady) return;
  try {
    getSdk()?.game?.happytime?.();
  } catch {
    // ignore
  }
}

/**
 * Requests a midgame ad and resolves when finished or errored.
 * Mutes audio only while the ad is actively playing (`adStarted` -> `adFinished`/`adError`).
 */
export function cgRequestMidgameAd(
  onMuteChange?: (muted: boolean) => void,
): Promise<void> {
  const sdk = getSdk();
  if (!sdkReady || !sdk?.ad?.requestAd) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      onMuteChange?.(false);
      resolve();
    };

    try {
      sdk.ad.requestAd('midgame', {
        adStarted: () => {
          onMuteChange?.(true);
        },
        adFinished: finish,
        adError: finish,
      });
    } catch {
      finish();
    }
  });
}

/** Reads saved data from CrazyGames Data module with localStorage fallback. */
export function cgDataGetItem(key: string): string | null {
  if (sdkReady) {
    try {
      const val = getSdk()?.data?.getItem?.(key);
      if (typeof val === 'string') return val;
    } catch {
      // fall through to localStorage
    }
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Persists data to CrazyGames Data module (when ready) and localStorage. */
export function cgDataSetItem(key: string, value: string): void {
  if (sdkReady) {
    try {
      getSdk()?.data?.setItem?.(key, value);
    } catch {
      // ignore
    }
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}
