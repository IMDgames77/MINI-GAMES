import * as THREE from 'three';
import {
  type GameMode,
  type PlayerSaveData,
  type ShopCategory,
  type SoccerMatchType,
  type SoccerQuickChatId,
} from '../rules';
import { type ParticlePool, type TracerPool } from '../particles';

export interface Player2InputState {
  connected: boolean;
  moveX: number;
  held: {
    A: boolean; // Jump
    B: boolean; // Kick
    C: boolean; // Lob
    D: boolean; // Super
    dash: boolean;
  };
  justPressed: {
    A: boolean;
    B: boolean;
    C: boolean;
    D: boolean;
    dash: boolean;
    quickChat: SoccerQuickChatId | null;
  };
}

export interface SoccerMatchConfig {
  matchType: SoccerMatchType;
  onlineRoomId?: string;
  roomCode?: string;
  isHost?: boolean;
  opponentName?: string;
  opponentSk?: number;
  opponentHat?: number;
  arena?: 'classic' | 'night' | 'ice';
}

export interface InputState {
  held: {
    A: boolean; // Jump / Drift
    B: boolean; // Kick / Shoot / Nitro
    C: boolean; // Lob / Scope / Horn
    D: boolean; // Super / Swap / Power
    E: boolean; // Reload
    L: boolean; // Left
    R: boolean; // Right
    dash: boolean;
    revive?: boolean;
  };
  justPressed: {
    A: boolean;
    B: boolean;
    C: boolean;
    D: boolean;
    E: boolean;
    dash: boolean;
    weaponIdx: number | null; // 0..5 from keys 1-6
    prevWeapon?: boolean;
    skipReplay?: boolean;
    emote?: 'laugh' | 'angry' | 'clap' | 'fire' | null;
    quickChat?: SoccerQuickChatId | null;
    toggleShop?: boolean;
    buyItem?: string | null;
    revive?: boolean;
  };
  p2: Player2InputState;
  joyX: number;
  joyY: number;
  padJoyX: number;
  padJoyY: number;
  moveX: number;
  steerX: number;
  aimX: number;
  aimY: number;
  brake: number;
  controllerActive: boolean;
  p1PadIndex: number | null;
  p2PadIndex: number | null;
  connectedPadCount: number;
  keys: Record<string, boolean>;
  lookDx: number;
  lookDy: number;
  lobbySpin: number;
  lobbyPitch: number;
  lobbyMoveX: number;
  lobbyMoveY: number;
  lobbyZoom: number;
  lobbyInteractAt: number;
}

export interface SoccerHudSnapshot {
  mode: 'HEADBALL';
  myScore: number;
  aiScore: number;
  timeLeft: number;
  golden: boolean;
  charge: number;
  powerActive: boolean;
  dashReady: boolean;
  myColor: string;
  aiColor: string;
  nextPower: 'fireball' | 'freeze' | 'giant' | 'minigoal';
  activePowerLabel: string | null;
  mysteryLabel: string | null;
  isReplaying: boolean;
  myEmote: string | null;
  aiEmote: string | null;
  arenaTheme: 'classic' | 'night' | 'ice';
  aiName: string;
  myFrozen: boolean;
  streakCount: number;
  matchType?: SoccerMatchType;
  p1Name?: string;
  p2Super?: number;
  p2DashReady?: boolean;
  p2Frozen?: boolean;
  p2NextPower?: 'fireball' | 'freeze' | 'giant' | 'minigoal';
  onlineStatus?: 'connected' | 'waiting' | 'disconnected';
  roomCode?: string;
  quickChatP1?: { id: SoccerQuickChatId; seq: number } | null;
  quickChatP2?: { id: SoccerQuickChatId; seq: number } | null;
}

export interface ClashShopHudItem {
  id: string;
  wepIdx: number;
  name: string;
  shortName: string;
  cost: number;
  owned: boolean;
  equipped: boolean;
  tag: string;
  colorHex: string;
}

export interface LoneWolfHudSnapshot {
  mode: 'LONEWOLF';
  kills: number;
  deaths: number;
  goal: number;
  timeLeft: number;
  hp: number;
  armor?: number;
  maxArmor?: number;
  streak?: number;
  wave?: number;
  radarActive?: boolean;
  overdriveLeft?: number;
  weaponIdx: number;
  weaponName: string;
  weaponRole: string;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadPct: number;
  ads: number;
  hitMarkerRed: boolean;
  damageFlash: number;
  deadTimer: number;
  crosshairScale: number;
  leaderboard: Array<{
    name: string;
    kills: number;
    isPlayer: boolean;
  }>;
  isClashSquad?: boolean;
  round?: number;
  maxWins?: number;
  blueRounds?: number;
  redRounds?: number;
  phase?: 'BUY' | 'COMBAT' | 'ROUND_END';
  buyTimeLeft?: number;
  blueAlive?: number;
  redAlive?: number;
  cash?: number;
  knocked?: boolean;
  bleedPct?: number;
  revivingPct?: number;
  canReviveName?: string | null;
  zoneRadius?: number;
  outsideZone?: boolean;
  shopOpen?: boolean;
  armorCost?: number;
  medkitCost?: number;
  shopCatalog?: ClashShopHudItem[];
}

export interface RacingHudSnapshot {
  mode: 'RACING';
  speedKmh: number;
  speedRatio: number;
  lap: number;
  totalLaps: number;
  playerRank: number;
  nitro: number;
  boostActive: boolean;
  shieldActive: boolean;
  bombs: number;
  countdown: number; // >0 counting down, 0 started
  standings: Array<{
    name: string;
    color: string;
    skinIdx: number;
    isPlayer: boolean;
    rank: number;
  }>;
}

export type HudSnapshot = SoccerHudSnapshot | LoneWolfHudSnapshot | RacingHudSnapshot | null;

export interface MatchResultPayload {
  mode: Exclude<GameMode, 'LOBBY'>;
  won: boolean;
  title: string;
  coins: number;
  gems: number;
  metrics: Array<{ label: string; value: string }>;
}

export interface FloatingDamagePop {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface EngineCallbacks {
  getSave: () => PlayerSaveData;
  onChallengeEvent: (eventKey: string, amount?: number) => void;
  onCoinPickup: (amount: number) => void;
  onMatchEnd: (payload: MatchResultPayload) => void;
  onBannerMsg: (text: string) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onFloatingPop: (pop: FloatingDamagePop) => void;
  onTriggerHitstop: (duration: number) => void;
}

export interface ModeController {
  update: (dt: number, elapsed: number, simDt: number) => void;
  onSaveChanged?: (save: PlayerSaveData, vaultPreview?: { cat: ShopCategory; index: number } | null) => void;
  setVaultOpen?: (open: boolean, preview?: { cat: ShopCategory; index: number } | null) => void;
  dispose?: () => void;
}

export interface ModeBuilderContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  particles: ParticlePool;
  tracers: TracerPool;
  input: InputState;
  callbacks: EngineCallbacks;
  minimapCanvas: HTMLCanvasElement | null;
  isSoftwareGl: boolean;
  soccerConfig: SoccerMatchConfig;
  triggerHaptic: (playerIdx: 0 | 1, strong?: number, weak?: number, durationMs?: number) => void;
  mkMesh: (
    geo: THREE.BufferGeometry,
    matOrColor: THREE.Material | number,
    x?: number,
    y?: number,
    z?: number
  ) => THREE.Mesh;
}
