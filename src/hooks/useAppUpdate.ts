import { useCallback, useEffect, useState } from 'react';
import { APP_VERSION, shouldPromptAppUpdate } from '../game/rules';

type Listener = () => void;

const listeners = new Set<Listener>();
let swRegistration: ServiceWorkerRegistration | null = null;
let swUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swWaitingState = false;
let remoteVersionState: string | null = null;
let remoteBuildIdState: string | null = null;
let updateAvailableState = false;
let checkingState = false;

function notifyAll() {
  listeners.forEach((fn) => fn());
}

function recomputeUpdateFlag() {
  const localBuildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
  updateAvailableState = shouldPromptAppUpdate({
    localVersion: APP_VERSION,
    remoteVersion: remoteVersionState,
    localBuildId,
    remoteBuildId: remoteBuildIdState,
    swWaiting: swWaitingState,
  });
}

export function registerAppUpdateController(params: {
  updateSW: (reloadPage?: boolean) => Promise<void>;
  registration?: ServiceWorkerRegistration;
  needRefresh?: boolean;
}) {
  swUpdateFn = params.updateSW;
  if (params.registration) swRegistration = params.registration;
  if (params.needRefresh) swWaitingState = true;
  recomputeUpdateFlag();
  notifyAll();
}

export async function checkAppUpdatesNow(): Promise<{ hasUpdate: boolean; version: string }> {
  if (checkingState) {
    return { hasUpdate: updateAvailableState, version: remoteVersionState || APP_VERSION };
  }
  checkingState = true;
  notifyAll();
  try {
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        swWaitingState = true;
      }
    }
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { version?: string; buildId?: string };
      remoteVersionState = data.version || null;
      remoteBuildIdState = data.buildId || null;
    }
  } catch {
    // Offline or transient network error — keep silent
  } finally {
    recomputeUpdateFlag();
    checkingState = false;
    notifyAll();
  }
  return { hasUpdate: updateAvailableState, version: remoteVersionState || APP_VERSION };
}

export async function applyAppUpdateNow(): Promise<void> {
  try {
    if (swUpdateFn) {
      await swUpdateFn(true);
    }
  } catch {
    // Fallback to hard reload below
  }
  window.location.reload();
}

export function useAppUpdate() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1);
    listeners.add(onChange);

    const onVisibility = () => {
      if (!document.hidden) {
        void checkAppUpdatesNow();
      }
    };
    const onOnline = () => {
      void checkAppUpdatesNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      listeners.delete(onChange);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const checkForUpdates = useCallback(() => checkAppUpdatesNow(), []);
  const applyUpdate = useCallback(() => applyAppUpdateNow(), []);

  return {
    appVersion: APP_VERSION,
    remoteVersion: remoteVersionState,
    updateAvailable: updateAvailableState,
    checking: checkingState,
    checkForUpdates,
    applyUpdate,
  };
}
