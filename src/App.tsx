import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LoadingOverlay } from './components/LoadingOverlay';
import { LobbyOverlay, type PlayableMode } from './components/LobbyOverlay';
import { MissionsModal } from './components/MissionsModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnlineSoccerModal } from './components/OnlineSoccerModal';
import { PauseModal } from './components/PauseModal';
import { PlayerCardModal } from './components/PlayerCardModal';
import { ResultModal } from './components/ResultModal';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { TouchControls } from './components/TouchControls';
import { VaultModal, type ShowcaseControlDelta } from './components/VaultModal';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useFullscreen } from './hooks/useFullscreen';
import { useGamepadUI } from './hooks/useGamepadUI';
import { auth } from './firebase/config';
import {
  completePendingAuthRedirect,
  flushPendingCloudSave,
  hasPendingCloudSync,
  loadLocalSave,
  loadOrCreateCloudProfile,
  markCloudSyncPending,
  persistLocalSave,
  saveCloudProfile,
  signInWithGoogle,
  signOutUser,
} from './firebase/storage';
import {
  applyNativeImmersiveLandscape,
  exitNativeApp,
  getNativeNetworkConnected,
  isCapacitorNative,
  registerNativeShellListeners,
} from './native/capacitorBridge';
import { sfx } from './game/audio';
import { BeanArenaEngine } from './game/engine';
import { getConnectedGamepadsList } from './game/gamepad';
import {
  type FloatingDamagePop,
  type HudSnapshot,
  type MatchResultPayload,
  type SoccerMatchConfig,
} from './game/modes/types';
import {
  applyDailyInit,
  applyMatchReward,
  claimAchievement,
  claimAllRewards,
  claimDailyChallenge,
  clamp,
  convertGemsToCoins,
  countClaimableRewards,
  equipShopItem,
  MISSION_POOL,
  PLAYABLE_MODES,
  purchaseShopItem,
  recordChallengeEventWithDiff,
  replaceDailyChallenge,
  sanitizeSaveData,
  shouldFlushPendingCloudSync,
  type GameMode,
  type PlayerSaveData,
  type ShopCategory,
  type SoccerMatchType,
} from './game/rules';
import { CoinIcon } from './components/GameIcons';

type ActiveModal =
  | null
  | 'shop'
  | 'closet'
  | 'missions'
  | 'leaderboard'
  | 'settings'
  | 'profile'
  | 'online_soccer';

function BeanArenaApp() {
  const [save, setSave] = useState<PlayerSaveData>(() => {
    const initial = applyDailyInit(loadLocalSave());
    persistLocalSave(initial.data);
    return initial.data;
  });
  const saveRef = useRef<PlayerSaveData>(save);
  saveRef.current = save;

  const [mode, setMode] = useState<GameMode>('LOBBY');
  const modeRef = useRef<GameMode>('LOBBY');
  modeRef.current = mode;

  const [selectedMode, setSelectedMode] = useState<PlayableMode>('HEADBALL');
  const selectedModeRef = useRef<PlayableMode>('HEADBALL');
  selectedModeRef.current = selectedMode;

  const [soccerMatchType, setSoccerMatchType] = useState<SoccerMatchType>('solo');
  const soccerMatchTypeRef = useRef<SoccerMatchType>('solo');
  soccerMatchTypeRef.current = soccerMatchType;

  const [connectedPadCount, setConnectedPadCount] = useState<number>(() =>
    getConnectedGamepadsList(typeof navigator !== 'undefined' ? navigator.getGamepads?.() : null).length
  );
  const prevPadCountRef = useRef<number>(connectedPadCount);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const activeModalRef = useRef<ActiveModal>(null);
  activeModalRef.current = activeModal;

  const [vaultCat, setVaultCat] = useState<ShopCategory>('sk');
  const [hud, setHud] = useState<HudSnapshot>(null);
  const hudRef = useRef<HudSnapshot>(null);
  hudRef.current = hud;
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [questToast, setQuestToast] = useState<{
    slotIdx: number;
    title: string;
    reward: number;
  } | null>(null);
  const [floatingPops, setFloatingPops] = useState<FloatingDamagePop[]>([]);
  const [shaking, setShaking] = useState(false);

  const [matchResult, setMatchResult] = useState<
    (MatchResultPayload & { xpEarned: number; leveledUp: boolean; levelUpGems: number }) | null
  >(null);
  const matchResultRef = useRef(matchResult);
  matchResultRef.current = matchResult;

  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const [authLoading, setAuthLoading] = useState(false);
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);
  const [isMobilePortrait, setIsMobilePortrait] = useState(false);
  const [loadingState, setLoadingState] = useState<{
    visible: boolean;
    targetMode: GameMode;
    progress: number;
    stageLabel: string;
  }>({ visible: false, targetMode: 'LOBBY', progress: 0, stageLabel: '' });
  const loadingVisibleRef = useRef(false);
  loadingVisibleRef.current = loadingState.visible;
  const { isFullscreen, isStandalone, canToggleFullscreen, enterFullscreen, toggleFullscreen } = useFullscreen();
  const { appVersion, updateAvailable, checking: checkingUpdate, checkForUpdates, applyUpdate } = useAppUpdate();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const isOnlineRef = useRef<boolean>(isOnline);
  isOnlineRef.current = isOnline;
  const lastRootBackRef = useRef<number>(0);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BeanArenaEngine | null>(null);
  const cloudDebounceRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const questToastTimerRef = useRef<number | null>(null);

  const showBanner = useCallback((text: string) => {
    setBannerMsg(text);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerMsg(null);
    }, 2200);
  }, []);

  const showQuestToast = useCallback((slotIdx: number, title: string, reward: number) => {
    setQuestToast({ slotIdx, title, reward });
    if (questToastTimerRef.current) window.clearTimeout(questToastTimerRef.current);
    questToastTimerRef.current = window.setTimeout(() => {
      setQuestToast(null);
    }, 5800);
  }, []);

  const syncSave = useCallback(
    (
      updater: (prev: PlayerSaveData) => PlayerSaveData,
      options?: { debounceCloud?: boolean; preview?: { cat: ShopCategory; index: number } | null }
    ) => {
      const next = sanitizeSaveData(updater(saveRef.current), saveRef.current.displayName);
      saveRef.current = next;
      setSave(next);
      persistLocalSave(next);
      sfx.setEnabled(Boolean(next.snd));
      engineRef.current?.notifySaveChanged(next, options?.preview);

      const currentUser = userRef.current;
      const attemptCloudWrite = async (dataToSave: PlayerSaveData) => {
        if (!currentUser) return;
        if (!isOnlineRef.current) {
          markCloudSyncPending(true);
          return;
        }
        try {
          await saveCloudProfile(currentUser.uid, dataToSave);
          markCloudSyncPending(false);
        } catch {
          markCloudSyncPending(true);
        }
      };

      if (currentUser) {
        if (cloudDebounceRef.current) window.clearTimeout(cloudDebounceRef.current);
        if (options?.debounceCloud) {
          cloudDebounceRef.current = window.setTimeout(() => {
            void attemptCloudWrite(saveRef.current);
          }, 900);
        } else {
          void attemptCloudWrite(next);
        }
      } else {
        // Track offline/guest progress so if player logs in later it syncs cleanly
        markCloudSyncPending(true);
      }
      return next;
    },
    []
  );

  // Sync document.body.dataset.state for testability & clean game lifecycle
  useEffect(() => {
    let state: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
    if (mode === 'LOBBY') {
      state = 'title';
    } else if (matchResult) {
      state = 'gameover';
    } else if (paused) {
      state = 'paused';
    } else {
      state = 'playing';
    }
    document.body.dataset.state = state;
  }, [mode, paused, matchResult]);

  // Track coarse-pointer portrait orientation during matches (non-blocking hint)
  useEffect(() => {
    const checkOrientation = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsMobilePortrait(coarse && window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  // Keep minimap canvas synced whenever active mode mounts/unmounts GameHud
  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, [mode]);

  const handleToggleFullscreen = useCallback(async () => {
    sfx.click();
    const ok = await toggleFullscreen();
    if (!ok) {
      showBanner('تعذّر تفعيل ملء الشاشة هنا — افتح التطبيق في نافذة مستقلة');
    }
  }, [toggleFullscreen, showBanner]);

  // Track connected controller count & auto-enable Local 2P when 2 pads attach in Lobby
  useEffect(() => {
    const syncPadCount = () => {
      const count = getConnectedGamepadsList(navigator.getGamepads?.()).length;
      const prev = prevPadCountRef.current;
      prevPadCountRef.current = count;
      setConnectedPadCount(count);
      if (count >= 2 && prev < 2 && modeRef.current === 'LOBBY') {
        setSoccerMatchType((cur) => (cur === 'online' ? cur : 'local2p'));
        showBanner('🎮 تم اكتشاف يدي تحكم — وضع لاعبين جاهز!');
      } else if (count < 2 && prev >= 2 && modeRef.current === 'LOBBY') {
        setSoccerMatchType((cur) => (cur === 'local2p' ? 'solo' : cur));
      }
    };
    syncPadCount();
    window.addEventListener('gamepadconnected', syncPadCount);
    window.addEventListener('gamepaddisconnected', syncPadCount);
    return () => {
      window.removeEventListener('gamepadconnected', syncPadCount);
      window.removeEventListener('gamepaddisconnected', syncPadCount);
    };
  }, [showBanner]);

  // Launch a playable mode with automatic mobile fullscreen & async chunk loading screen
  const startMode = useCallback(
    (targetMode: PlayableMode, customSoccerCfg?: SoccerMatchConfig) => {
      sfx.click();
      setActiveModal(null);
      setMatchResult(null);
      setPaused(false);
      setBannerMsg(null);
      setQuestToast(null);
      setFloatingPops([]);
      setPortraitHintDismissed(false);
      setSelectedMode(targetMode);
      setMode(targetMode);
      if (window.matchMedia?.('(pointer: coarse)').matches) {
        void enterFullscreen(false);
      }
      setLoadingState({
        visible: true,
        targetMode,
        progress: 8,
        stageLabel: 'تحضير موارد الطور...',
      });
      const engine = engineRef.current;
      if (!engine) {
        setLoadingState((prev) => ({ ...prev, visible: false }));
        return;
      }
      if (targetMode === 'HEADBALL') {
        if (customSoccerCfg) {
          engine.setSoccerMatchConfig(customSoccerCfg);
        } else {
          const fallbackType =
            soccerMatchTypeRef.current === 'online' ? 'solo' : soccerMatchTypeRef.current;
          engine.setSoccerMatchConfig({ matchType: fallbackType });
        }
      }
      void (async () => {
        try {
          await engine.switchModeAsync(targetMode, (progress, stageLabel) => {
            engine.setMinimapCanvas(minimapRef.current);
            setLoadingState({
              visible: true,
              targetMode,
              progress,
              stageLabel,
            });
          });
        } finally {
          setLoadingState((prev) => ({ ...prev, visible: false }));
        }
      })();
    },
    [enterFullscreen]
  );

  const handleLobbyPlay = useCallback(() => {
    if (selectedModeRef.current === 'HEADBALL' && soccerMatchTypeRef.current === 'online') {
      sfx.click();
      setActiveModal('online_soccer');
      return;
    }
    startMode(selectedModeRef.current);
  }, [startMode]);

  const handleLaunchOnlineSoccer = useCallback(
    (cfg: SoccerMatchConfig) => {
      setSoccerMatchType('online');
      startMode('HEADBALL', cfg);
    },
    [startMode]
  );

  const returnToLobby = useCallback(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    setMatchResult(null);
    setPaused(false);
    setActiveModal(null);
    setHud(null);
    setBannerMsg(null);
    setQuestToast(null);
    setFloatingPops([]);
    setMode('LOBBY');
    setLoadingState({
      visible: true,
      targetMode: 'LOBBY',
      progress: 12,
      stageLabel: 'جارٍ العودة للساحة الرئيسية...',
    });
    const engine = engineRef.current;
    if (!engine) {
      setLoadingState((prev) => ({ ...prev, visible: false }));
      return;
    }
    void (async () => {
      try {
        await engine.switchModeAsync('LOBBY', (progress, stageLabel) => {
          setLoadingState({
            visible: true,
            targetMode: 'LOBBY',
            progress,
            stageLabel,
          });
        });
      } finally {
        setLoadingState((prev) => ({ ...prev, visible: false }));
      }
    })();
  }, []);

  const togglePause = useCallback(() => {
    if (modeRef.current === 'LOBBY' || matchResultRef.current) return;
    const nextPaused = !pausedRef.current;
    if (nextPaused && document.pointerLockElement) {
      document.exitPointerLock();
    }
    setPaused(nextPaused);
    engineRef.current?.setPaused(nextPaused);
  }, []);

  const handleChangeVaultCat = useCallback((cat: ShopCategory) => {
    setVaultCat(cat);
    engineRef.current?.setVaultOpen(true, { cat, index: saveRef.current[cat] });
  }, []);

  const handleCycleLobbyMode = useCallback((delta: -1 | 1) => {
    const idx = PLAYABLE_MODES.findIndex((m) => m.id === selectedModeRef.current);
    const next = PLAYABLE_MODES[(idx + delta + PLAYABLE_MODES.length) % PLAYABLE_MODES.length];
    if (next) {
      setSelectedMode(next.id);
      engineRef.current?.preloadMode(next.id);
    }
  }, []);

  const handleGamepadLockChange = useCallback((locked: boolean) => {
    engineRef.current?.setGamepadUiLocked(locked);
  }, []);

  const gamepadInfo = useGamepadUI({
    mode,
    paused,
    hasMatchResult: Boolean(matchResult),
    loadingVisible: loadingState.visible,
    activeModal,
    vaultCat,
    onSetActiveModal: setActiveModal,
    onChangeVaultCat: handleChangeVaultCat,
    onTogglePause: togglePause,
    onResumePause: () => {
      setPaused(false);
      engineRef.current?.setPaused(false);
    },
    onReturnToLobby: returnToLobby,
    onLaunchSelectedMode: handleLobbyPlay,
    onCycleLobbyMode: handleCycleLobbyMode,
    onBanner: showBanner,
    onGamepadLockChange: handleGamepadLockChange,
  });

  // Mount Three.js engine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    sfx.setEnabled(Boolean(saveRef.current.snd));

    const triggerChallengeProgress = (eventKey: string, amount = 1, extraCoins = 0) => {
      let newlyCompleted: number[] = [];
      const updated = syncSave(
        (prev) => {
          const base = extraCoins > 0 ? { ...prev, coins: prev.coins + extraCoins } : prev;
          const res = recordChallengeEventWithDiff(base, eventKey, amount);
          newlyCompleted = res.newlyCompletedSlots;
          return res.data;
        },
        { debounceCloud: true }
      );
      if (
        newlyCompleted.length > 0 &&
        modeRef.current !== 'LOBBY' &&
        !matchResultRef.current
      ) {
        const slotIdx = newlyCompleted[0];
        const slot = updated.ch.l[slotIdx];
        const mission = slot ? MISSION_POOL[slot.i] : null;
        if (mission) {
          sfx.pickup();
          showQuestToast(slotIdx, mission.n, mission.r);
        }
      }
    };

    const engine = new BeanArenaEngine(mountEl, {
      getSave: () => saveRef.current,
      onChallengeEvent: (eventKey, amount = 1) => {
        triggerChallengeProgress(eventKey, amount, 0);
      },
      onCoinPickup: (amount) => {
        triggerChallengeProgress('coins', amount, amount);
      },
      onMatchEnd: (payload) => {
        if (document.pointerLockElement) document.exitPointerLock();
        engine.setOver(true);
        let outcome = { xpEarned: 40, leveledUp: false, levelUpGems: 0 };
        let nextSoccerStreak = 0;
        syncSave((prev) => {
          const applied = applyMatchReward(
            prev,
            payload.mode,
            payload.coins,
            payload.gems,
            payload.won
          );
          if (payload.mode === 'HEADBALL' && engine.getSoccerMatchConfig().matchType !== 'local2p') {
            nextSoccerStreak = payload.won ? (prev.soccerStreak ?? 0) + 1 : 0;
            applied.data.soccerStreak = nextSoccerStreak;
          }
          outcome = {
            xpEarned: applied.xpEarned,
            leveledUp: applied.leveledUp,
            levelUpGems: applied.levelUpGems,
          };
          return applied.data;
        });
        if (payload.mode === 'HEADBALL' && payload.won && nextSoccerStreak >= 3) {
          showBanner(`🔥 سلسلة انتصارات ×${nextSoccerStreak}! +50% عملات!`);
        }
        setMatchResult({ ...payload, ...outcome });
      },
      onBannerMsg: (text) => showBanner(text),
      onHudUpdate: (snapshot) => setHud(snapshot),
      onFloatingPop: (pop) => {
        setFloatingPops((prev) => [...prev.slice(-8), pop]);
        window.setTimeout(() => {
          setFloatingPops((prev) => prev.filter((item) => item.id !== pop.id));
        }, 720);
      },
      onTriggerHitstop: () => {
        setShaking(true);
        window.setTimeout(() => setShaking(false), 210);
      },
    });

    engine.setMinimapCanvas(minimapRef.current);
    engineRef.current = engine;

    // Optional ?autostart=1 or ?mode=HEADBALL|LONEWOLF|RACING
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode');
    const validMode: PlayableMode | null =
      paramMode === 'HEADBALL' || paramMode === 'LONEWOLF' || paramMode === 'RACING'
        ? paramMode
        : null;
    if (validMode) {
      setSelectedMode(validMode);
    }
    if (params.get('autostart') === '1') {
      const m = validMode || 'HEADBALL';
      setMode(m);
      setSelectedMode(m);
      engine.setMinimapCanvas(minimapRef.current);
      engine.switchMode(m);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showBanner, showQuestToast, syncSave]);

  // Firebase Auth sync & automatic offline -> online cloud reconciliation
  useEffect(() => {
    void completePendingAuthRedirect();

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && isOnlineRef.current) {
        try {
          const hadPending = hasPendingCloudSync();
          const cloudData = await loadOrCreateCloudProfile(nextUser, saveRef.current);
          const daily = applyDailyInit(cloudData);
          saveRef.current = daily.data;
          setSave(daily.data);
          persistLocalSave(daily.data);
          markCloudSyncPending(false);
          sfx.setEnabled(Boolean(daily.data.snd));
          engineRef.current?.notifySaveChanged(daily.data);
          if (hadPending) {
            window.dispatchEvent(new Event('ba-cloud-synced'));
          }
          if (daily.dailyBonus > 0) {
            showBanner(`مكافأة الدخول اليومي +${daily.dailyBonus} عملة!`);
          }
        } catch (err) {
          markCloudSyncPending(true);
          console.error('Cloud profile load failed:', err);
        }
      }
    });
    return () => unsub();
  }, [showBanner]);

  // Network connectivity listener & auto-flush pending cloud saves on reconnect
  useEffect(() => {
    const handleConnectivity = async (connected: boolean) => {
      setIsOnline(connected);
      isOnlineRef.current = connected;
      if (
        shouldFlushPendingCloudSync({
          dirty: hasPendingCloudSync(),
          isOnline: connected,
          isSignedIn: Boolean(userRef.current),
        }) &&
        userRef.current
      ) {
        const res = await flushPendingCloudSave(userRef.current, saveRef.current);
        if (res.synced) {
          saveRef.current = res.data;
          setSave(res.data);
          engineRef.current?.notifySaveChanged(res.data);
          window.dispatchEvent(new Event('ba-cloud-synced'));
        }
      }
    };

    void getNativeNetworkConnected().then((connected) => {
      void handleConnectivity(connected);
    });

    const onOnline = () => void handleConnectivity(true);
    const onOffline = () => void handleConnectivity(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const removeNative = registerNativeShellListeners({
      onNetworkChange: (connected) => {
        void handleConnectivity(connected);
      },
      onAppActiveChange: (isActive) => {
        if (!isActive) {
          sfx.setBackgroundSuspended(true);
          engineRef.current?.clearHeldInputs();
          if (modeRef.current !== 'LOBBY' && !pausedRef.current && !matchResultRef.current) {
            setPaused(true);
            engineRef.current?.setPaused(true);
          }
        } else {
          sfx.setBackgroundSuspended(false);
          void applyNativeImmersiveLandscape();
          void checkForUpdates();
        }
      },
      onBackButton: () => {
        if (loadingVisibleRef.current) return;
        if (activeModalRef.current) {
          sfx.click();
          setActiveModal(null);
          return;
        }
        if (matchResultRef.current) {
          sfx.click();
          returnToLobby();
          return;
        }
        if (modeRef.current !== 'LOBBY') {
          const curHud = hudRef.current;
          if (curHud?.mode === 'LONEWOLF' && curHud.shopOpen && engineRef.current) {
            sfx.click();
            engineRef.current.input.justPressed.toggleShop = true;
            return;
          }
          if (!pausedRef.current) {
            sfx.click();
            togglePause();
          } else {
            sfx.click();
            returnToLobby();
          }
          return;
        }
        const now = Date.now();
        if (now - lastRootBackRef.current < 2200) {
          void exitNativeApp();
        } else {
          lastRootBackRef.current = now;
          showBanner('اضغط رجوع مرة أخرى للخروج من اللعبة');
        }
      },
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      removeNative();
    };
  }, [checkForUpdates, returnToLobby, showBanner, togglePause]);

  // Vault camera & non-3D Lobby modal suspension sync
  useEffect(() => {
    if (mode === 'LOBBY') {
      const isVault = activeModal === 'shop' || activeModal === 'closet';
      const isStaticModal =
        activeModal === 'missions' ||
        activeModal === 'leaderboard' ||
        activeModal === 'settings' ||
        activeModal === 'profile' ||
        activeModal === 'online_soccer';
      engineRef.current?.setVaultOpen(isVault);
      engineRef.current?.setLobbySuspended(isStaticModal);
    } else {
      engineRef.current?.setLobbySuspended(false);
    }
  }, [activeModal, mode]);

  // Browser Hardware / System Back Button interception (for PWA / mobile Web browsers)
  useEffect(() => {
    if (isCapacitorNative()) return;

    const pushBackTrap = () => {
      try {
        const st = window.history.state as { arenaBackGuard?: boolean } | null;
        if (!st?.arenaBackGuard) {
          window.history.pushState({ arenaBackGuard: true }, '');
        }
      } catch {
        // Ignore restricted history frames
      }
    };

    if (activeModal !== null || mode !== 'LOBBY') {
      pushBackTrap();
    }

    const onPopState = () => {
      if (loadingVisibleRef.current) {
        pushBackTrap();
        return;
      }
      if (activeModalRef.current) {
        sfx.click();
        setActiveModal(null);
        if (modeRef.current !== 'LOBBY') {
          pushBackTrap();
        }
        return;
      }
      if (matchResultRef.current) {
        sfx.click();
        returnToLobby();
        return;
      }
      if (modeRef.current !== 'LOBBY') {
        const curHud = hudRef.current;
        if (curHud?.mode === 'LONEWOLF' && curHud.shopOpen && engineRef.current) {
          sfx.click();
          engineRef.current.input.justPressed.toggleShop = true;
          pushBackTrap();
          return;
        }
        if (!pausedRef.current) {
          sfx.click();
          togglePause();
          pushBackTrap();
        } else {
          sfx.click();
          returnToLobby();
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeModal, mode, returnToLobby, togglePause]);

  // Keyboard, Pointer Lock & Mouse Look/Fire Listeners
  useEffect(() => {
    const mapActionKey = (code: string, down: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.input.keys[code] = down;

      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        engine.input.held.A = down;
      }
      if (code === 'KeyJ' || code === 'KeyF') {
        engine.input.held.B = down;
      }
      if (code === 'KeyK' || code === 'KeyQ') {
        engine.input.held.C = down;
      }
      if (code === 'KeyL' || code === 'KeyE') {
        engine.input.held.D = down;
      }
      if (code === 'KeyR' && modeRef.current === 'LONEWOLF') {
        engine.input.held.E = down;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        engine.input.held.dash = down;
      }
      if (code === 'ArrowLeft' || code === 'KeyA') {
        engine.input.held.L = down;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        engine.input.held.R = down;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'KeyM') {
        syncSave((prev) => ({ ...prev, snd: prev.snd ? 0 : 1 }));
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activeModalRef.current) {
          setActiveModal(null);
          return;
        }
        if (modeRef.current !== 'LOBBY' && !matchResultRef.current) {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (modeRef.current === 'LOBBY' && !activeModalRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleLobbyPlay();
          return;
        }
      }

      if (
        (e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight') &&
        modeRef.current !== 'LOBBY'
      ) {
        e.preventDefault();
      }

      if (e.code === 'KeyR' && modeRef.current !== 'LOBBY' && modeRef.current !== 'LONEWOLF') {
        if (!e.repeat && !pausedRef.current) {
          const isOnlineMatch =
            modeRef.current === 'HEADBALL' &&
            engineRef.current?.getSoccerMatchConfig().matchType === 'online';
          if (!isOnlineMatch) {
            startMode(modeRef.current);
          }
        }
        return;
      }

      if (modeRef.current === 'HEADBALL' && engineRef.current) {
        if (e.code === 'Digit1') engineRef.current.input.justPressed.quickChat = 'fire';
        if (e.code === 'Digit2') engineRef.current.input.justPressed.quickChat = 'clap';
        if (e.code === 'Digit3') engineRef.current.input.justPressed.quickChat = 'laugh';
        if (e.code === 'Digit4') engineRef.current.input.justPressed.quickChat = 'shield';
      }

      if (modeRef.current === 'LONEWOLF' && engineRef.current) {
        if (e.code === 'Digit1') engineRef.current.input.justPressed.weaponIdx = 0;
        if (e.code === 'Digit2') engineRef.current.input.justPressed.weaponIdx = 1;
        if (e.code === 'Digit3') engineRef.current.input.justPressed.weaponIdx = 2;
        if (e.code === 'Digit4') engineRef.current.input.justPressed.weaponIdx = 3;
        if (e.code === 'Digit5') engineRef.current.input.justPressed.weaponIdx = 4;
        if (e.code === 'Digit6') engineRef.current.input.justPressed.weaponIdx = 5;
        if (e.code === 'KeyB' && !e.repeat) {
          engineRef.current.input.justPressed.toggleShop = true;
        }
      }

      mapActionKey(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      mapActionKey(e.code, false);
    };

    let lobbyDragging = false;
    let lobbyButton = 0;
    let lastX = 0;
    let lastY = 0;

    const applyShowcaseDelta = (delta: ShowcaseControlDelta) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (delta.dYaw) engine.input.lobbySpin += delta.dYaw;
      if (delta.dPitch) engine.input.lobbyPitch = clamp(engine.input.lobbyPitch + delta.dPitch, -0.55, 0.75);
      if (delta.dPanX) engine.input.lobbyMoveX = clamp(engine.input.lobbyMoveX + delta.dPanX, -2.5, 2.5);
      if (delta.dPanY) engine.input.lobbyMoveY = clamp(engine.input.lobbyMoveY + delta.dPanY, -1.2, 1.8);
      if (delta.dZoom) engine.input.lobbyZoom = clamp(engine.input.lobbyZoom + delta.dZoom, -2.6, 2.8);
      engine.input.lobbyInteractAt = performance.now();
    };

    const onMouseDown = (e: MouseEvent) => {
      const mount = canvasMountRef.current;
      if (!mount || e.target !== mount.querySelector('canvas')) return;

      if (modeRef.current === 'LOBBY') {
        lobbyDragging = true;
        lobbyButton = e.button;
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }

      if (modeRef.current === 'LONEWOLF' && !pausedRef.current && !matchResultRef.current) {
        if (document.pointerLockElement !== e.target) {
          try {
            (e.target as HTMLElement).requestPointerLock?.();
          } catch {
            // Pointer lock may be unavailable in headless mode
          }
        }
        if (e.button === 0 && engineRef.current) engineRef.current.input.held.B = true;
        if (e.button === 2 && engineRef.current) engineRef.current.input.held.C = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      lobbyDragging = false;
      if (modeRef.current === 'LONEWOLF' && engineRef.current) {
        if (e.button === 0) engineRef.current.input.held.B = false;
        if (e.button === 2) engineRef.current.input.held.C = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (modeRef.current === 'LOBBY' && lobbyDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (lobbyButton === 2 || e.shiftKey) {
          applyShowcaseDelta({ dPanX: -dx * 0.008, dPanY: dy * 0.008 });
        } else {
          applyShowcaseDelta({ dYaw: dx * 0.011, dPitch: dy * 0.008 });
        }
        return;
      }
      if (modeRef.current === 'LONEWOLF' && document.pointerLockElement) {
        engine.input.lookDx += e.movementX;
        engine.input.lookDy += e.movementY;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (modeRef.current !== 'LOBBY' || activeModalRef.current) return;
      const mount = canvasMountRef.current;
      if (!mount || e.target !== mount.querySelector('canvas')) return;
      applyShowcaseDelta({ dZoom: e.deltaY * 0.0035 });
    };

    const onContextMenu = (e: MouseEvent) => {
      if (modeRef.current === 'LONEWOLF' || modeRef.current === 'LOBBY') {
        const mount = canvasMountRef.current;
        if (modeRef.current === 'LONEWOLF' || (mount && e.target === mount.querySelector('canvas'))) {
          e.preventDefault();
        }
      }
    };

    const onBlur = () => {
      engineRef.current?.clearHeldInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        sfx.setBackgroundSuspended(true);
        engineRef.current?.clearHeldInputs();
        if (modeRef.current !== 'LOBBY' && !pausedRef.current && !matchResultRef.current) {
          setPaused(true);
          engineRef.current?.setPaused(true);
        }
      } else {
        sfx.setBackgroundSuspended(false);
      }
    };

    const onPageHide = () => {
      sfx.setBackgroundSuspended(true);
      engineRef.current?.clearHeldInputs();
      if (modeRef.current !== 'LOBBY' && !pausedRef.current && !matchResultRef.current) {
        setPaused(true);
        engineRef.current?.setPaused(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleLobbyPlay, startMode, syncSave, togglePause]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      showBanner('تم تسجيل الدخول وحفظ التقدم سحابياً!');
    } catch {
      showBanner('تم إلغاء تسجيل الدخول.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOutUser();
      showBanner('تم تسجيل الخروج.');
    } catch {
      showBanner('تعذّر تسجيل الخروج.');
    }
  };

  const handleSelectShopItem = (cat: ShopCategory, index: number) => {
    const key = `${cat}${index}`;
    if (save.own.includes(key)) {
      const res = equipShopItem(save, cat, index);
      if (res.ok) {
        sfx.click();
        syncSave(() => res.data);
      }
      return;
    }

    const res = purchaseShopItem(save, cat, index);
    if (res.ok) {
      sfx.pickup();
      syncSave(() => res.data);
      showBanner('تم الشراء والتجهيز!');
    } else if (res.reason === 'insufficient_gems') {
      showBanner('الجواهر غير كافية!');
    } else if (res.reason === 'insufficient_coins') {
      showBanner('العملات غير كافية!');
    }
  };

  const handleConvertGem = () => {
    const res = convertGemsToCoins(save, 1);
    if (res.ok) {
      sfx.pickup();
      syncSave(() => res.data);
      showBanner(`+${res.coinsAdded} عملة ذهبية!`);
    } else {
      showBanner('الجواهر غير كافية!');
    }
  };

  const handlePreviewShopItem = (cat: ShopCategory, index: number) => {
    if (mode === 'LOBBY') {
      engineRef.current?.setVaultOpen(true, { cat, index });
    }
  };

  const handleClaimDaily = (slotIdx: number) => {
    const res = claimDailyChallenge(saveRef.current, slotIdx);
    if (res.ok) {
      sfx.pickup();
      syncSave(() => res.data);
      showBanner(`+${res.rewardCoins} عملة و +${res.rewardXp} XP!`);
    }
  };

  const handleReplaceDaily = (slotIdx: number) => {
    const res = replaceDailyChallenge(saveRef.current, slotIdx);
    if (res.ok) {
      sfx.click();
      syncSave(() => res.data);
      const nextMission = MISSION_POOL[res.newMissionIndex];
      showBanner(`🔄 تحدٍ جديد: ${nextMission?.n || ''} (متبقي ${res.refreshesLeft}/3)`);
    } else {
      showBanner('انتهت التبديلات السريعة لهذا اليوم (3/3)');
    }
  };

  const handleClaimAch = (achId: string) => {
    const res = claimAchievement(saveRef.current, achId);
    if (res.ok) {
      sfx.win();
      syncSave(() => res.data);
      showBanner(`+${res.rewardGems} جوهرة!`);
    }
  };

  const handleClaimAll = () => {
    const res = claimAllRewards(saveRef.current);
    if (res.ok) {
      sfx.win();
      syncSave(() => res.data);
      const parts: string[] = [];
      if (res.coinsAdded > 0) parts.push(`+${res.coinsAdded} عملة`);
      if (res.gemsAdded > 0) parts.push(`+${res.gemsAdded} جوهرة`);
      if (res.xpAdded > 0) parts.push(`+${res.xpAdded} XP`);
      showBanner(`⚡ تم استلام الكل (${parts.join(' · ')})`);
    }
  };

  const claimableCount = countClaimableRewards(save);

  return (
    <div dir="rtl" className={`relative w-full h-full overflow-hidden ${shaking ? 'anim-shake' : ''}`}>
      {/* Isolated WebGL Mount Sibling (never re-rendered on React HUD state updates) */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Top Currency, Level & Utility Bar */}
      <TopBar
        save={save}
        mode={mode}
        user={user}
        authLoading={authLoading}
        isFullscreen={isFullscreen}
        canToggleFullscreen={canToggleFullscreen}
        hidden={mode === 'LOBBY' && (activeModal === 'shop' || activeModal === 'closet')}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onOpenPlayerCard={() => {
          sfx.click();
          setActiveModal('profile');
        }}
        onOpenSettings={() => setActiveModal('settings')}
        onToggleSound={() => {
          syncSave((prev) => ({ ...prev, snd: prev.snd ? 0 : 1 }));
        }}
        onTogglePause={togglePause}
        onRestartMode={() => {
          if (mode === 'LOBBY') return;
          if (
            mode === 'HEADBALL' &&
            engineRef.current?.getSoccerMatchConfig().matchType === 'online'
          ) {
            returnToLobby();
            setActiveModal('online_soccer');
          } else {
            startMode(mode);
          }
        }}
      />

      {/* Lobby UI (hidden while Shop/Closet 3D preview is active so hero stands cleanly) */}
      {mode === 'LOBBY' && activeModal !== 'shop' && activeModal !== 'closet' && (
        <LobbyOverlay
          selectedMode={selectedMode}
          claimableCount={claimableCount}
          soccerArena={save.soccerArena ?? 'classic'}
          soccerMatchType={soccerMatchType}
          connectedPadCount={connectedPadCount}
          gamepad={gamepadInfo}
          onChangeSoccerArena={(arena) => {
            sfx.click();
            syncSave((prev) => ({ ...prev, soccerArena: arena }));
          }}
          onChangeSoccerMatchType={(matchType) => {
            sfx.click();
            setSoccerMatchType(matchType);
            if (matchType === 'online') {
              setActiveModal('online_soccer');
            }
          }}
          onSelectMode={(m) => {
            sfx.click();
            setSelectedMode(m);
          }}
          onPreloadMode={(m) => engineRef.current?.preloadMode(m)}
          onPlay={handleLobbyPlay}
          onOpenShop={() => {
            sfx.click();
            setActiveModal('shop');
          }}
          onOpenCloset={() => {
            sfx.click();
            setActiveModal('closet');
          }}
          onOpenMissions={() => {
            sfx.click();
            setActiveModal('missions');
          }}
          onOpenLeaderboard={() => {
            sfx.click();
            setActiveModal('leaderboard');
          }}
        />
      )}

      {/* Active Match HUD & Persistent Minimap */}
      <GameHud
        mode={mode}
        hud={hud}
        bannerMsg={bannerMsg}
        floatingPops={floatingPops}
        minimapRef={minimapRef}
        onSelectWeapon={(idx) => {
          if (engineRef.current) {
            engineRef.current.input.justPressed.weaponIdx = idx;
          }
        }}
        onSkipReplay={() => {
          if (engineRef.current) {
            engineRef.current.input.justPressed.skipReplay = true;
          }
        }}
        onTriggerQuickChat={(qc) => {
          if (engineRef.current) {
            engineRef.current.input.justPressed.quickChat = qc;
          }
        }}
        onToggleClashShop={() => {
          if (engineRef.current) {
            engineRef.current.input.justPressed.toggleShop = true;
          }
        }}
        onBuyClashItem={(itemId) => {
          if (engineRef.current) {
            engineRef.current.input.justPressed.buyItem = itemId;
          }
        }}
        onHoldRevive={(active) => {
          if (engineRef.current) {
            engineRef.current.input.held.revive = active;
          }
        }}
      />

      {mode !== 'LOBBY' && engineRef.current && (
        <TouchControls mode={mode} input={engineRef.current.input} hud={hud} />
      )}

      {/* Subtle Non-Blocking Mobile Portrait Hint During Match */}
      {mode !== 'LOBBY' && isMobilePortrait && !portraitHintDismissed && (
        <div className="fixed left-1/2 top-14 z-35 -translate-x-1/2 flex items-center gap-2 rounded-full border border-[#ffd54f]/70 bg-[#0d152a]/92 px-3.5 py-1 text-[11px] font-bold text-[#ffe082] shadow-xl">
          <span>أدر جهازك للوضع الأفقي لأفضل تحكم</span>
          <button
            type="button"
            onClick={() => setPortraitHintDismissed(true)}
            className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black text-white cursor-pointer"
          >
            حسناً
          </button>
        </div>
      )}

      {/* Floating Interactive In-Match Quest Completion Toast */}
      {mode !== 'LOBBY' && questToast && !matchResult && (
        <div className="fixed left-1/2 top-14 sm:top-16 z-35 -translate-x-1/2 pointer-events-none">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              handleClaimDaily(questToast.slotIdx);
              setQuestToast(null);
            }}
            className="anim-pop pointer-events-auto flex items-center gap-2.5 rounded-2xl border-2 border-[#4ade80] bg-[#0a291f]/95 px-3.5 py-2 text-right shadow-[0_6px_0_#04150f,0_14px_28px_rgba(0,0,0,0.55)] hover:brightness-110 active:translate-y-0.5 cursor-pointer"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#4ade80] text-sm font-black text-[#052e16]">
              ⚡
            </span>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-black text-[#86efac] whitespace-nowrap">
                تم إكمال التحدي! اضغط للاستلام
              </div>
              <div className="max-w-[200px] truncate text-[10px] font-bold text-white/85">
                {questToast.title}
              </div>
            </div>
            <span className="flex items-center gap-1 rounded-xl bg-[#ffca28] px-2 py-1 text-[11px] font-black text-[#261200] tabular-nums shrink-0">
              <CoinIcon className="w-3.5 h-3.5" />
              +{questToast.reward}
            </span>
          </button>
        </div>
      )}

      {/* Lobby Banner Toast when in Lobby */}
      {mode === 'LOBBY' && bannerMsg && (
        <div
          key={bannerMsg}
          className={`anim-banner fixed left-1/2 z-50 rounded-2xl border-2 border-[#ffd54f] bg-[#0e172f]/95 px-5 py-2 font-display text-sm sm:text-base font-black text-[#ffd54f] shadow-2xl whitespace-nowrap pointer-events-none ${
            activeModal ? 'top-2.5 sm:top-3' : 'top-16 sm:top-20'
          }`}
        >
          {bannerMsg}
        </div>
      )}

      {/* Modals */}
      <VaultModal
        open={activeModal === 'shop' || activeModal === 'closet'}
        isShopMode={activeModal === 'shop'}
        activeCat={vaultCat}
        save={save}
        onChangeCat={handleChangeVaultCat}
        onSelectItem={handleSelectShopItem}
        onPreviewItem={handlePreviewShopItem}
        onControlShowcase={(delta) => {
          const engine = engineRef.current;
          if (!engine) return;
          if (delta.dYaw) engine.input.lobbySpin += delta.dYaw;
          if (delta.dPitch) engine.input.lobbyPitch = clamp(engine.input.lobbyPitch + delta.dPitch, -0.55, 0.75);
          if (delta.dPanX) engine.input.lobbyMoveX = clamp(engine.input.lobbyMoveX + delta.dPanX, -2.5, 2.5);
          if (delta.dPanY) engine.input.lobbyMoveY = clamp(engine.input.lobbyMoveY + delta.dPanY, -1.2, 1.8);
          if (delta.dZoom) engine.input.lobbyZoom = clamp(engine.input.lobbyZoom + delta.dZoom, -2.6, 2.8);
          engine.input.lobbyInteractAt = performance.now();
        }}
        onConvertGem={handleConvertGem}
        onClose={() => setActiveModal(null)}
      />

      <PlayerCardModal
        open={activeModal === 'profile'}
        save={save}
        onUpdateName={(displayName) => {
          syncSave((prev) => ({ ...prev, displayName }));
          showBanner('تم تحديث اسم البطل!');
        }}
        onClose={() => setActiveModal(null)}
      />

      <MissionsModal
        open={activeModal === 'missions'}
        save={save}
        onClaimDaily={handleClaimDaily}
        onReplaceDaily={handleReplaceDaily}
        onClaimAchievement={handleClaimAch}
        onClaimAll={handleClaimAll}
        onClose={() => setActiveModal(null)}
      />

      <LeaderboardModal
        open={activeModal === 'leaderboard'}
        user={user}
        localSave={save}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onClose={() => setActiveModal(null)}
      />

      <SettingsModal
        open={activeModal === 'settings'}
        save={save}
        user={user}
        authLoading={authLoading}
        isFullscreen={isFullscreen}
        isStandalone={isStandalone}
        canToggleFullscreen={canToggleFullscreen}
        gamepad={gamepadInfo}
        connectedPadCount={connectedPadCount}
        appVersion={appVersion}
        updateAvailable={updateAvailable}
        checkingUpdate={checkingUpdate}
        onCheckUpdates={() => void checkForUpdates()}
        onApplyUpdate={() => void applyUpdate()}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onUpdateSave={(patch) =>
          syncSave((prev) => ({ ...prev, ...patch }), {
            debounceCloud: 'sens' in patch || 'controllerCfg' in patch,
          })
        }
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onGoogleSignOut={() => void handleGoogleSignOut()}
        onClose={() => setActiveModal(null)}
      />

      <OnlineSoccerModal
        open={activeModal === 'online_soccer'}
        user={user}
        authLoading={authLoading}
        save={save}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onLaunchOnlineMatch={handleLaunchOnlineSoccer}
        onClose={() => setActiveModal(null)}
      />

      <PauseModal
        open={paused && mode !== 'LOBBY' && !matchResult}
        onResume={togglePause}
        onRestart={() => {
          if (mode === 'LOBBY') return;
          if (
            mode === 'HEADBALL' &&
            engineRef.current?.getSoccerMatchConfig().matchType === 'online'
          ) {
            returnToLobby();
            setActiveModal('online_soccer');
          } else {
            startMode(mode);
          }
        }}
        onExitToLobby={returnToLobby}
      />

      <ResultModal
        result={matchResult}
        onPlayAgain={() => {
          if (mode === 'LOBBY') return;
          if (
            mode === 'HEADBALL' &&
            engineRef.current?.getSoccerMatchConfig().matchType === 'online'
          ) {
            returnToLobby();
            setActiveModal('online_soccer');
          } else {
            startMode(mode);
          }
        }}
        onReturnToLobby={returnToLobby}
      />

      <OfflineIndicator isOnline={isOnline} />

      {mode === 'LOBBY' && updateAvailable && !activeModal && (
        <button
          type="button"
          onClick={() => void applyUpdate()}
          className="fixed left-1/2 top-14 z-40 -translate-x-1/2 flex items-center gap-2 rounded-full border-2 border-[#4ade80] bg-[#0b241d]/95 px-4 py-1.5 text-xs font-black text-[#86efac] shadow-2xl hover:brightness-110 cursor-pointer"
        >
          <span>✨ تحديث جديد متاح — اضغط للتحديث الفوري</span>
        </button>
      )}

      <LoadingOverlay
        visible={loadingState.visible}
        targetMode={loadingState.targetMode}
        progress={loadingState.progress}
        stageLabel={loadingState.stageLabel}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BeanArenaApp />
    </ErrorBoundary>
  );
}
