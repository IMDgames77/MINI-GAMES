import React, { useMemo } from 'react';
import { Award, Check, Gamepad2, Globe, Shirt, Trophy, Users, Play } from 'lucide-react';
import { type GamepadDeviceInfo } from '../game/gamepad';
import { PLAYABLE_MODES, type PlayableModeId, type SoccerMatchType } from '../game/rules';
import { BeanArenaEmblem, ModeEmblemIcon, ShopCartIcon } from './GameIcons';

export type PlayableMode = PlayableModeId;

interface LobbyOverlayProps {
  selectedMode: PlayableMode;
  claimableCount: number;
  soccerArena: 'classic' | 'night' | 'ice' | 'auto';
  soccerMatchType: SoccerMatchType;
  connectedPadCount: number;
  gamepad?: GamepadDeviceInfo | null;
  onChangeSoccerArena: (arena: 'classic' | 'night' | 'ice' | 'auto') => void;
  onChangeSoccerMatchType: (matchType: SoccerMatchType) => void;
  onSelectMode: (mode: PlayableMode) => void;
  onPreloadMode?: (mode: PlayableMode) => void;
  onPlay: () => void;
  onOpenShop: () => void;
  onOpenCloset: () => void;
  onOpenMissions: () => void;
  onOpenLeaderboard: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  selectedMode,
  claimableCount,
  soccerArena,
  soccerMatchType,
  connectedPadCount,
  gamepad,
  onChangeSoccerArena,
  onChangeSoccerMatchType,
  onSelectMode,
  onPreloadMode,
  onPlay,
  onOpenShop,
  onOpenCloset,
  onOpenMissions,
  onOpenLeaderboard,
}) => {
  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      'ontouchstart' in window ||
      (navigator.maxTouchPoints ?? 0) > 0 ||
      Boolean(window.matchMedia?.('(pointer: coarse)').matches)
    );
  }, []);

  const activeCard = PLAYABLE_MODES.find((c) => c.id === selectedMode) || PLAYABLE_MODES[0];

  return (
    <div data-gp-scope="lobby" className="safe-lobby fixed inset-0 z-20 pointer-events-none flex flex-col justify-between sm:px-6">
      {/* Upper Area: Stumble-style Title Emblem + Chunky Arcade Nav Stack */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        <div className="sg-panel lobby-emblem-compact pointer-events-auto flex items-center gap-2.5 sm:gap-3 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#17429c] to-[#0c2359] px-3 py-2 sm:px-4 sm:py-2.5">
          <BeanArenaEmblem className="w-9 h-9 sm:w-13 sm:h-13 shrink-0 drop-shadow" />
          <div>
            <h1 className="sg-title font-display text-lg sm:text-3xl font-black leading-tight text-[#ffe047]">
              ساحة الفاصوليا
            </h1>
            <p className="text-[10px] sm:text-xs font-black text-[#80e5ff]">
              3 بطولات حماسية · 3D أرينا
            </p>
          </div>
        </div>

        {/* Left Side Navigation Buttons (Stumble Guys Bevel Style) */}
        <nav className="lobby-nav-compact pointer-events-auto flex flex-col gap-2 sm:gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenShop();
            }}
            aria-label="المتجر"
            className="sg-btn-yellow flex items-center justify-center sm:justify-start gap-2 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-black hover:brightness-105 transition-transform cursor-pointer"
          >
            <ShopCartIcon className="w-5 h-5 shrink-0" />
            <span className="hidden sm:inline">المتجر</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCloset();
            }}
            aria-label="الخزنة"
            className="sg-btn-blue flex items-center justify-center sm:justify-start gap-2 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-black hover:brightness-105 transition-transform cursor-pointer"
          >
            <Shirt className="w-4 h-4 text-white shrink-0" />
            <span className="hidden sm:inline">الخزنة</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMissions();
            }}
            aria-label="التحديات"
            className="sg-btn-purple relative flex items-center justify-center sm:justify-start gap-2 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-black hover:brightness-105 transition-transform cursor-pointer"
          >
            <Award className="w-4 h-4 text-white shrink-0" />
            <span className="hidden sm:inline">التحديات</span>
            {claimableCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#081229] bg-[#ff3d3d] px-1 text-[11px] font-black text-white shadow">
                {claimableCount}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLeaderboard();
            }}
            aria-label="المتصدرين"
            className="sg-btn-green flex items-center justify-center sm:justify-start gap-2 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-black hover:brightness-105 transition-transform cursor-pointer"
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">المتصدرين</span>
          </button>
        </nav>
      </div>

      {/* Bottom Area: Mode Picker + Giant Beveled Play CTA + Desktop-Only Control Hint */}
      <div className="flex flex-col items-center gap-1.5 sm:gap-2">
        {selectedMode === 'HEADBALL' && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            {/* Match Type Selector: Solo / Local 2P / Online 1v1 */}
            <div className="flex flex-wrap items-center justify-center gap-1 rounded-full border-2 border-[#081229] bg-[#0b1f4d]/95 px-2 py-0.5 sm:py-1 shadow-lg">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onChangeSoccerMatchType('solo')}
                className={`rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black transition cursor-pointer ${
                  soccerMatchType === 'solo'
                    ? 'bg-[#ffd54f] text-[#221400]'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                🤖 ضد الذكاء
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onChangeSoccerMatchType('local2p')}
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black transition cursor-pointer ${
                  soccerMatchType === 'local2p'
                    ? 'bg-[#4ade80] text-[#052411]'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                <Users className="w-3 h-3" />
                <span>لاعبان (نفس الجهاز)</span>
                {connectedPadCount >= 2 && (
                  <span className="rounded-full bg-[#052411] px-1.5 text-[9px] text-[#4ade80]">
                    {connectedPadCount} يد
                  </span>
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onChangeSoccerMatchType('online')}
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black transition cursor-pointer ${
                  soccerMatchType === 'online'
                    ? 'bg-[#38bdf8] text-[#061c2e]'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>أونلاين 1v1</span>
              </button>
            </div>

            {/* Arena Theme Selector */}
            <div className="flex flex-wrap items-center justify-center gap-1 rounded-full border-2 border-[#081229] bg-[#0b1f4d]/92 px-2 py-0.5 sm:py-1 shadow-lg">
              <span className="text-[10px] font-black text-[#80e5ff] px-1">الملعب:</span>
              {(
                [
                  ['classic', '☀️ نهاري'],
                  ['night', '🌙 ليلي'],
                  ['ice', '❄️ جليدي'],
                  ['auto', '🔄 متنوع'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  tabIndex={-1}
                  onClick={() => onChangeSoccerArena(key)}
                  className={`rounded-full px-2 sm:px-2.5 py-0.5 text-[10px] font-black transition cursor-pointer ${
                    soccerArena === key
                      ? 'bg-[#ffd54f] text-[#221400]'
                      : 'text-white/80 hover:bg-white/15'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-stretch justify-center gap-2 sm:gap-2.5 w-full max-w-3xl">
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 flex-1 min-w-0">
            {PLAYABLE_MODES.map((card) => {
              const active = selectedMode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => onPreloadMode?.(card.id)}
                  onFocus={() => onPreloadMode?.(card.id)}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onPreloadMode?.(card.id);
                    onSelectMode(card.id);
                  }}
                  className={`lobby-mode-card relative flex flex-col items-center justify-center text-center rounded-2xl border-[3px] px-1.5 py-1.5 sm:px-3 sm:py-2.5 transition-all cursor-pointer shadow-[0_5px_0_#081229] ${
                    active
                      ? `${card.activeBg} scale-[1.03]`
                      : 'border-[#081229] bg-[#0e265c]/95 hover:bg-[#153680]'
                  }`}
                >
                  {active && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full border-2 border-[#081229] bg-[#26c94f] text-white shadow">
                      <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3.5]" />
                    </span>
                  )}
                  <ModeEmblemIcon mode={card.id} className="w-6 h-6 sm:w-9 sm:h-9 mb-0.5 sm:mb-1 shrink-0 drop-shadow" />
                  <span className="sg-title font-display text-[11px] sm:text-sm font-black text-white leading-tight">
                    {card.title}
                  </span>
                  <span className="hidden sm:block text-[10px] font-extrabold text-white/85 mt-0.5 leading-tight">
                    {card.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-start="true"
            data-gp-default="true"
            onClick={onPlay}
            className={`sg-btn-yellow ${activeCard.ctaRing} flex items-center justify-center gap-2 rounded-2xl px-6 py-2.5 sm:px-10 sm:py-3 font-display text-lg sm:text-2xl font-black hover:brightness-105 transition-all cursor-pointer shrink-0 w-full sm:w-auto`}
          >
            <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-[#1f0e00]" />
            <span dir="rtl">العب&#x200F;!</span>
          </button>
        </div>

        {gamepad?.connected ? (
          <div className="inline-flex items-center gap-2 rounded-full border-[2px] border-[#4cc9f0]/75 bg-[#0a1a3d]/95 px-3.5 py-1 text-[10px] sm:text-xs font-extrabold text-white text-center shadow-lg">
            <Gamepad2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
            <span>
              {connectedPadCount >= 2
                ? `تم توصيل ${connectedPadCount} يدي تحكم · لاعب 1 ضد لاعب 2 جاهز! · الأسهم بالملعب = إيموجي`
                : `${gamepad.name}: الأسهم/العصا تنقل · ${gamepad.brand === 'playstation' ? '✕' : 'A'} تأكيد/قفز · ${gamepad.brand === 'playstation' ? '○' : 'B'} تسديد/رجوع`}
            </span>
          </div>
        ) : (
          !isTouchDevice && (
            <p className="lobby-kbd-hint hidden sm:inline-block rounded-full border-[2px] border-[#081229] bg-[#0a1a3d]/92 px-3.5 py-1 text-[10px] sm:text-xs font-extrabold text-white/95 text-center shadow-lg">
              {selectedMode === 'HEADBALL' && soccerMatchType === 'local2p'
                ? 'لاعب 1: WASD + F/Q/E/Shift · لاعب 2: الأسهم + . / , / Enter / Ctrl · أو وصّل يدي تحكم!'
                : 'WASD أو الأسهم للحركة · Space قفز · J تسديد/إطلاق · E قنبلة/تبديل · 1-4 إيموجي/أسلحة'}
            </p>
          )
        )}
      </div>
    </div>
  );
};
