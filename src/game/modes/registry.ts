import { type GameMode } from '../rules';
import { type ModeBuilderContext, type ModeController } from './types';

export type ModeBuilder = (ctx: ModeBuilderContext) => ModeController;

export interface ModeRuntimeConfig {
  id: GameMode;
  skyTop: number;
  skyHorizon: number;
  shadowExtent: number;
  fogNear: number;
  hemIntensity: number;
  dirIntensity: number;
  rimIntensity: number;
  loadingStage: string;
  loadBuilder: () => Promise<ModeBuilder>;
}

const builderCache = new Map<GameMode, ModeBuilder>();
const inFlightLoads = new Map<GameMode, Promise<ModeBuilder>>();

export const MODE_REGISTRY: Record<GameMode, ModeRuntimeConfig> = {
  LOBBY: {
    id: 'LOBBY',
    skyTop: 0x1565c0,
    skyHorizon: 0x80e5ff,
    shadowExtent: 30,
    fogNear: 180,
    hemIntensity: 1.08,
    dirIntensity: 1.08,
    rimIntensity: 0.72,
    loadingStage: 'تجهيز المنصة الرئيسية...',
    loadBuilder: async () => {
      const mod = await import('./lobby');
      return mod.buildLobbyMode;
    },
  },
  HEADBALL: {
    id: 'HEADBALL',
    skyTop: 0x060b16,
    skyHorizon: 0x0f172a,
    shadowExtent: 38,
    fogNear: 55,
    hemIntensity: 0.45,
    dirIntensity: 1.28,
    rimIntensity: 0.68,
    loadingStage: 'تجهيز الملعب والكرة والجمهور...',
    loadBuilder: async () => {
      const mod = await import('./soccer');
      return mod.buildSoccerMode;
    },
  },
  LONEWOLF: {
    id: 'LONEWOLF',
    skyTop: 0x4c2d7c,
    skyHorizon: 0xf7a265,
    shadowExtent: 46,
    fogNear: 115,
    hemIntensity: 1.05,
    dirIntensity: 1.38,
    rimIntensity: 0.56,
    loadingStage: 'تجهيز خريطة المستودع والذكاء الاصطناعي...',
    loadBuilder: async () => {
      const mod = await import('./loneWolf');
      return mod.buildLoneWolfMode;
    },
  },
  RACING: {
    id: 'RACING',
    skyTop: 0x1e88e5,
    skyHorizon: 0x80deea,
    shadowExtent: 95,
    fogNear: 165,
    hemIntensity: 1.05,
    dirIntensity: 1.08,
    rimIntensity: 0.56,
    loadingStage: 'تجهيز المضمار والمركبات...',
    loadBuilder: async () => {
      const mod = await import('./kartRace');
      return (ctx) => mod.buildKartRaceMode(ctx, mod.getNextTrackIndex());
    },
  },
};

export function getCachedModeBuilder(mode: GameMode): ModeBuilder | null {
  return builderCache.get(mode) ?? null;
}

export async function loadModeBuilder(mode: GameMode): Promise<ModeBuilder> {
  const cached = builderCache.get(mode);
  if (cached) return cached;

  const existing = inFlightLoads.get(mode);
  if (existing) return existing;

  const promise = MODE_REGISTRY[mode]
    .loadBuilder()
    .then((builder) => {
      builderCache.set(mode, builder);
      inFlightLoads.delete(mode);
      return builder;
    })
    .catch((err) => {
      inFlightLoads.delete(mode);
      throw err;
    });

  inFlightLoads.set(mode, promise);
  return promise;
}

export function preloadGameMode(mode: GameMode): void {
  if (builderCache.has(mode) || inFlightLoads.has(mode)) return;
  void loadModeBuilder(mode).catch(() => {});
}
