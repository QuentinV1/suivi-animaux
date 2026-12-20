export type AppTabShortcut = 'pets' | 'reminders' | 'caresheet';

export type SwStatus = 'idle' | 'registered' | 'updating' | 'error';

export interface PwaState {
  isOnline: boolean;
  isStandalone: boolean;
  canInstallNative: boolean;
  isIos: boolean;
  isIosSafari: boolean;
  updateAvailable: boolean;
  swStatus: SwStatus;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const VALID_TABS = new Set<AppTabShortcut>(['pets', 'reminders', 'caresheet']);

export function detectIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (!userAgent) return false;
  if (/iPad|iPhone|iPod/i.test(userAgent)) return true;
  // iPadOS 13+ en mode bureau s'identifie comme Macintosh avec écran tactile
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return true;
  return false;
}

export function detectIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  if (!detectIosDevice(userAgent, maxTouchPoints)) return false;
  if (!/Safari/i.test(userAgent)) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent)) return false;
  return true;
}

export function parseInitialTabFromUrl(search: string): AppTabShortcut | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const raw = params.get('tab')?.trim().toLowerCase();
  if (raw && VALID_TABS.has(raw as AppTabShortcut)) {
    return raw as AppTabShortcut;
  }
  return null;
}

export function buildServiceWorkerUrl(baseUrl: string): string {
  const trimmed = (baseUrl || '').trim();
  if (!trimmed || trimmed === '.') return './sw.js';
  if (trimmed === './') return './sw.js';
  const normalized = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  return `${normalized}sw.js`;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(mediaMatch || nav.standalone === true);
}

function createInitialState(): PwaState {
  if (typeof window === 'undefined') {
    return {
      isOnline: true,
      isStandalone: false,
      canInstallNative: false,
      isIos: false,
      isIosSafari: false,
      updateAvailable: false,
      swStatus: 'idle',
    };
  }
  const ua = window.navigator.userAgent || '';
  const touchPoints = window.navigator.maxTouchPoints || 0;
  return {
    isOnline: window.navigator.onLine,
    isStandalone: detectStandalone(),
    canInstallNative: false,
    isIos: detectIosDevice(ua, touchPoints),
    isIosSafari: detectIosSafari(ua, touchPoints),
    updateAvailable: false,
    swStatus: 'idle',
  };
}

let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let waitingWorker: ServiceWorker | null = null;
let reloadOnControllerChange = false;
let state: PwaState = createInitialState();

type PwaListener = (next: PwaState) => void;
const listeners = new Set<PwaListener>();

function updateState(patch: Partial<PwaState>): void {
  state = { ...state, ...patch };
  const snapshot = { ...state };
  listeners.forEach((fn) => fn(snapshot));
}

export function getPwaState(): PwaState {
  return { ...state };
}

export function subscribePwaState(listener: PwaListener): () => void {
  listeners.add(listener);
  listener(getPwaState());
  return () => {
    listeners.delete(listener);
  };
}

function attachRegistrationListeners(reg: ServiceWorkerRegistration): void {
  swRegistration = reg;

  if (reg.waiting && navigator.serviceWorker.controller) {
    waitingWorker = reg.waiting;
    updateState({ updateAvailable: true, swStatus: 'registered' });
  } else {
    updateState({ swStatus: 'registered' });
  }

  reg.addEventListener('updatefound', () => {
    const newWorker = reg.installing;
    if (!newWorker) return;
    newWorker.addEventListener('statechange', () => {
      if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
        waitingWorker = newWorker;
        updateState({ updateAvailable: true, swStatus: 'registered' });
      }
    });
  });
}

export async function checkForPwaUpdate(): Promise<boolean> {
  if (!swRegistration) return false;
  try {
    await swRegistration.update();
    if (swRegistration.waiting && navigator.serviceWorker.controller) {
      waitingWorker = swRegistration.waiting;
      updateState({ updateAvailable: true });
      return true;
    }
    return Boolean(state.updateAvailable);
  } catch {
    return false;
  }
}

export async function promptNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  updateState({ canInstallNative: false });
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      updateState({ isStandalone: true });
    }
    return outcome;
  } catch {
    return 'unavailable';
  }
}

export function applyPwaUpdate(): void {
  const target = waitingWorker || swRegistration?.waiting || null;
  reloadOnControllerChange = true;
  updateState({ swStatus: 'updating' });
  if (target) {
    target.postMessage({ type: 'SKIP_WAITING' });
    // Sécurité si controllerchange ne se déclenche pas rapidement
    window.setTimeout(() => {
      if (reloadOnControllerChange) {
        window.location.reload();
      }
    }, 1500);
  } else {
    window.location.reload();
  }
}

export function initPwa(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  updateState(createInitialState());

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    updateState({ canInstallNative: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    updateState({ canInstallNative: false, isStandalone: true });
  });

  window.addEventListener('online', () => {
    updateState({ isOnline: true });
    void checkForPwaUpdate();
  });

  window.addEventListener('offline', () => {
    updateState({ isOnline: false });
  });

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onModeChange = () => updateState({ isStandalone: detectStandalone() });
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onModeChange);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForPwaUpdate();
    }
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadOnControllerChange) {
        reloadOnControllerChange = false;
        window.location.reload();
      }
    });

    window.addEventListener('load', () => {
      const swUrl = buildServiceWorkerUrl(import.meta.env.BASE_URL);
      navigator.serviceWorker
        .register(swUrl)
        .then(attachRegistrationListeners)
        .catch(() => {
          updateState({ swStatus: 'error' });
        });
    });
  }
}
