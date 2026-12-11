import React from 'react';
import { formatTimerMMSS, SOCCER_QUICK_CHATS, type GameMode, type SoccerQuickChatId } from '../game/rules';
import { type FloatingDamagePop, type HudSnapshot } from '../game/modes/types';
import { CheckeredFlagIcon, KartBombIcon, RacerAvatarBadge } from './GameIcons';

interface GameHudProps {
  mode: GameMode;
  hud: HudSnapshot;
  bannerMsg: string | null;
  floatingPops: FloatingDamagePop[];
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onSelectWeapon?: (idx: number) => void;
  onSkipReplay?: () => void;
  onTriggerQuickChat?: (qc: SoccerQuickChatId) => void;
  onToggleClashShop?: () => void;
  onBuyClashItem?: (itemId: string) => void;
  onHoldRevive?: (active: boolean) => void;
}

const WEAPON_KEYS = ['[1]', '[2]', '[3]', '[4]', '[5]', '[6]'];
const QUICK_CHAT_LIST = Object.values(SOCCER_QUICK_CHATS);

const SPEED_LINE_ANGLES = [
  0, 18, 36, 54, 72, 90, 108, 126, 144, 162, 180, 198, 216, 234, 252, 270, 288, 306, 324, 342,
];

export const GameHud: React.FC<GameHudProps> = ({
  mode,
  hud,
  bannerMsg,
  floatingPops,
  minimapRef,
  onSelectWeapon,
  onSkipReplay,
  onTriggerQuickChat,
  onToggleClashShop,
  onBuyClashItem,
  onHoldRevive,
}) => {
  return (
    <div className={`fixed inset-0 z-10 pointer-events-none overflow-hidden ${mode === 'LOBBY' ? 'hidden' : 'block'}`}>
      {/* Radial Speed Lines Overlay when Boosting in Kart Race */}
      {hud?.mode === 'RACING' && hud.boostActive && (
        <svg
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="fixed inset-0 w-full h-full pointer-events-none opacity-65"
          aria-hidden="true"
        >
          {SPEED_LINE_ANGLES.map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            const rInner = idx % 2 === 0 ? 310 : 345;
            const rOuter = 680;
            const x1 = 500 + Math.cos(rad) * rInner;
            const y1 = 300 + Math.sin(rad) * rInner * 0.68;
            const x2 = 500 + Math.cos(rad) * rOuter;
            const y2 = 300 + Math.sin(rad) * rOuter * 0.68;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="rgba(255,255,255,0.68)"
                strokeWidth={idx % 2 === 0 ? '3.5' : '2'}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* Banner Toast */}
      {bannerMsg && (
        <div
          key={bannerMsg}
          className="anim-banner fixed left-1/2 top-16 z-30 rounded-2xl border-2 border-[#ffd54f] bg-[#0e172f]/95 px-5 py-1.5 font-display text-sm sm:text-lg font-black text-[#ffd54f] shadow-2xl whitespace-nowrap"
        >
          {bannerMsg}
        </div>
      )}

      {/* Floating Damage Numbers (Lone Wolf) */}
      {floatingPops.map((pop) => (
        <div
          key={pop.id}
          className="anim-dmg fixed z-20 font-display text-base sm:text-lg font-black txt-stroke pointer-events-none"
          style={{ left: pop.x, top: pop.y, color: pop.color }}
        >
          {pop.text}
        </div>
      ))}

      {/* SUPER SOCCER HUD */}
      {hud?.mode === 'HEADBALL' && (
        <>
          {/* Split Red / Metallic Slate / Royal Blue Top Scoreboard (forced LTR matches 3D left=player1, right=player2/AI) */}
          <div
            dir="ltr"
            style={{ direction: 'ltr' }}
            className="fixed left-1/2 sm:left-2.5 md:left-1/2 top-11 sm:top-1.5 -translate-x-1/2 sm:translate-x-0 md:-translate-x-1/2 scale-95 origin-top sm:origin-top-left md:origin-top flex flex-row items-stretch rounded-xl border-2 border-white/30 bg-[#0f172a] shadow-[0_5px_0_#081229,0_10px_22px_rgba(0,0,0,0.5)] overflow-hidden"
          >
            {/* Left Crimson Red Player Side */}
            <div className="flex flex-row items-center gap-1.5 bg-gradient-to-b from-[#e11d48] to-[#9f1239] px-2.5 sm:px-3 py-1 border-r border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
              <span className="h-3 w-3 rounded-full border border-white/85 shadow-sm" style={{ backgroundColor: hud.myColor }} />
              <span className="max-w-18 truncate text-[11px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                {hud.p1Name || 'أنت'}
              </span>
              <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
                {hud.myScore}
              </span>
            </div>

            {/* Center Dark Metallic Slate Timer */}
            <div className="flex flex-col items-center justify-center bg-gradient-to-b from-[#334155] to-[#1e293b] px-2.5 sm:px-3 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
              {hud.golden ? (
                <span className="rounded-md bg-[#ffd54f] px-2 py-0.5 text-[10px] font-black text-[#2a1500]">
                  هدف ذهبي!
                </span>
              ) : (
                <span
                  className={`font-display text-base sm:text-lg font-black tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)] ${
                    hud.timeLeft <= 10 ? 'text-[#ff5252] animate-pulse' : 'text-[#ffd54f]'
                  }`}
                >
                  {formatTimerMMSS(hud.timeLeft)}
                </span>
              )}
            </div>

            {/* Right Royal Blue AI / P2 / Remote Opponent Side */}
            <div className="flex flex-row items-center gap-1.5 bg-gradient-to-b from-[#0284c7] to-[#1e40af] px-2.5 sm:px-3 py-1 border-l border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
              <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
                {hud.aiScore}
              </span>
              <span className="max-w-18 truncate text-[11px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                {hud.matchType && hud.matchType !== 'solo' ? hud.aiName : 'الخصم'}
              </span>
              <span className="h-3 w-3 rounded-full border border-white/85 shadow-sm" style={{ backgroundColor: hud.aiColor }} />
            </div>
          </div>

          {/* Sub-scoreboard Status Strip */}
          {(hud.streakCount >= 3 ||
            hud.mysteryLabel ||
            hud.myFrozen ||
            hud.p2Frozen ||
            hud.activePowerLabel ||
            hud.roomCode ||
            hud.onlineStatus === 'disconnected') && (
            <div className="fixed left-1/2 top-[92px] sm:top-12 -translate-x-1/2 flex flex-wrap items-center justify-center gap-1.5">
              {hud.roomCode && (
                <span className="rounded-full border border-[#38bdf8] bg-[#08223d]/92 px-2.5 py-0.5 text-[10px] font-black text-[#80e5ff] shadow">
                  🌐 أونلاين · {hud.roomCode}
                </span>
              )}
              {hud.onlineStatus === 'disconnected' && (
                <span className="rounded-full border border-[#ff5252] bg-[#360a14]/95 px-2.5 py-0.5 text-[10px] font-black text-[#ff8a80] shadow">
                  ⚠️ انقطع اتصال الخصم
                </span>
              )}
              {hud.streakCount >= 3 && hud.matchType === 'solo' && (
                <span className="rounded-full border border-[#ff9800] bg-[#2a1200]/92 px-2.5 py-0.5 text-[10px] font-black text-[#ffd54f] shadow">
                  🔥 سلسلة ×{hud.streakCount} (+50%)
                </span>
              )}
              {hud.mysteryLabel && (
                <span className="rounded-full border-2 border-[#38bdf8] bg-gradient-to-r from-[#581c87]/95 via-[#7e22ce]/95 to-[#0284c7]/95 px-3 py-0.5 text-[11px] font-black text-[#fef08a] shadow-[0_3px_10px_rgba(56,189,248,0.45)]">
                  ★ {hud.mysteryLabel} ★
                </span>
              )}
              {hud.activePowerLabel && (
                <span className="rounded-full border border-[#4ade80] bg-[#062b16]/92 px-2.5 py-0.5 text-[10px] font-black text-[#86efac] shadow">
                  ⚡ {hud.activePowerLabel}
                </span>
              )}
              {(hud.myFrozen || hud.p2Frozen) && (
                <span className="rounded-full border border-[#38bdf8] bg-[#082f49]/95 px-3 py-0.5 text-[11px] font-black text-[#bae6fd] shadow animate-bounce">
                  ❄️ {hud.myFrozen ? 'تجميد! اضغط للتحرر' : 'المنافس متجمد!'}
                </span>
              )}
            </div>
          )}

          {/* TV Replay Banner + One-Tap Skip Button */}
          {hud.isReplaying && (
            <div className="pointer-events-auto fixed left-1/2 top-24 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl border-2 border-[#ff5252] bg-[#0b1224]/95 px-4 py-1.5 shadow-2xl">
              <span className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-black text-[#ff5252]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5252] animate-ping" />
                إعادة الهدف REPLAY
              </span>
              <button
                type="button"
                onClick={onSkipReplay}
                className="rounded-xl bg-[#ffd54f] px-3 py-0.5 text-xs font-black text-[#1f1200] hover:brightness-105 cursor-pointer"
              >
                تخطي ⏭
              </button>
            </div>
          )}

          {/* Rocket-League Quick-Chat Bar (1-4 or Gamepad D-Pad) + Speech Bubbles */}
          <div className="pointer-events-auto fixed left-2 top-[96px] sm:left-3 sm:top-14 flex items-center gap-1 rounded-full border border-white/20 bg-[#0b1224]/85 px-1.5 py-1 shadow-lg">
            {QUICK_CHAT_LIST.map((qc) => (
              <button
                key={qc.id}
                type="button"
                title={`${qc.label} [${qc.keyHint}]`}
                aria-label={qc.label}
                onClick={() => onTriggerQuickChat?.(qc.id)}
                className="flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs hover:bg-white/20 active:scale-90 transition cursor-pointer"
              >
                <span>{qc.emoji}</span>
                <span className="hidden md:inline text-[9px] font-black text-white/65">[{qc.keyHint}]</span>
              </button>
            ))}
          </div>

          {(hud.quickChatP1 || hud.myEmote) && (
            <div
              key={hud.quickChatP1 ? `p1-${hud.quickChatP1.seq}` : `p1-${hud.myEmote}`}
              className="anim-pop fixed left-6 top-28 flex items-center gap-1.5 rounded-2xl border-2 border-[#e11d48] bg-white px-3 py-1 text-[#0f172a] shadow-xl"
            >
              <span className="text-xl">
                {hud.quickChatP1 ? SOCCER_QUICK_CHATS[hud.quickChatP1.id].emoji : hud.myEmote}
              </span>
              {hud.quickChatP1 && (
                <span className="text-xs font-black whitespace-nowrap">
                  {SOCCER_QUICK_CHATS[hud.quickChatP1.id].label}
                </span>
              )}
            </div>
          )}
          {(hud.quickChatP2 || hud.aiEmote) && (
            <div
              key={hud.quickChatP2 ? `p2-${hud.quickChatP2.seq}` : `p2-${hud.aiEmote}`}
              className="anim-pop fixed right-6 top-28 flex items-center gap-1.5 rounded-2xl border-2 border-[#0284c7] bg-white px-3 py-1 text-[#0f172a] shadow-xl"
            >
              <span className="text-xl">
                {hud.quickChatP2 ? SOCCER_QUICK_CHATS[hud.quickChatP2.id].emoji : hud.aiEmote}
              </span>
              {hud.quickChatP2 && (
                <span className="text-xs font-black whitespace-nowrap">
                  {SOCCER_QUICK_CHATS[hud.quickChatP2.id].label}
                </span>
              )}
            </div>
          )}

          {/* Desktop Bottom Ability Dock (P1 + optional P2/Online Super Meter) */}
          <div className="fixed left-1/2 bottom-3 -translate-x-1/2 hidden lg:flex items-center gap-3 rounded-2xl border border-white/20 bg-[#0b1224]/90 px-4 py-2 shadow-xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#ffd54f]">
                {hud.matchType === 'local2p' ? 'P1 [E]' : '[L]'}{' '}
                {hud.nextPower === 'fireball'
                  ? 'كرة نارية'
                  : hud.nextPower === 'freeze'
                    ? 'تجميد'
                    : hud.nextPower === 'giant'
                      ? 'عملاق'
                      : 'مرمى مصغّر'}
              </span>
              <div className="w-22 h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    hud.charge >= 100
                      ? 'bg-gradient-to-r from-[#ffca28] to-[#ff5722]'
                      : 'bg-[#4cc9f0]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, hud.charge))}%` }}
                />
              </div>
              <span className="text-xs font-black tabular-nums text-white">
                {hud.powerActive ? 'مفعّلة!' : `${Math.floor(hud.charge)}%`}
              </span>
            </div>

            <div className="h-4 w-px bg-white/20" />

            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <span className="text-[#9be7ff]">[Shift] اندفاع:</span>
              <span className={hud.dashReady ? 'text-[#4ade80]' : 'text-white/50'}>
                {hud.dashReady ? 'جاهز' : 'شحن'}
              </span>
            </div>

            <div className="h-4 w-px bg-white/20" />

            {hud.matchType === 'local2p' || hud.matchType === 'online' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#38bdf8]">
                  {hud.aiName}:
                </span>
                <div className="w-20 h-2.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      (hud.p2Super ?? 0) >= 100
                        ? 'bg-gradient-to-r from-[#38bdf8] to-[#6366f1]'
                        : 'bg-[#38bdf8]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, hud.p2Super ?? 0))}%` }}
                  />
                </div>
                <span className="text-[11px] font-black tabular-nums text-white/85">
                  {Math.floor(hud.p2Super ?? 0)}%
                </span>
              </div>
            ) : (
              <span className="text-[11px] font-bold text-white/75">الخصم: {hud.aiName}</span>
            )}
          </div>
        </>
      )}

      {/* LONE WOLF FPS HUD */}
      {hud?.mode === 'LONEWOLF' && (
        <>
          {/* Damage Edge Vignette */}
          {hud.damageFlash > 0.02 && (
            <div
              className="fixed inset-0 pointer-events-none"
              style={{
                boxShadow: `inset 0 0 90px rgba(255, 35, 35, ${Math.min(0.75, hud.damageFlash)})`,
              }}
            />
          )}

          {/* Top-Left Live 4-Row Match Leaderboard */}
          {hud.leaderboard?.length > 0 && !hud.shopOpen && (
            <div
              dir="ltr"
              className={`fixed left-3 top-[88px] sm:top-12 md:top-2 ${
                hud.isClashSquad ? 'hidden sm:flex' : 'flex'
              } flex-col gap-0.5 w-36 sm:w-48`}
            >
              {hud.leaderboard.map((row, idx) => (
                <div
                  key={`${row.name}-${idx}`}
                  className={`flex items-center justify-between rounded-md px-2 py-0.5 text-[11px] font-black shadow-sm border ${
                    row.isPlayer
                      ? 'bg-[#eab308]/90 border-[#fef08a] text-[#1f1300]'
                      : 'bg-[#081229]/82 border-white/15 text-white'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {row.name}
                  </span>
                  <span className="tabular-nums shrink-0 ml-1">
                    {idx === 0 ? '👑 ' : ''}
                    {row.kills}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Top Center Match Scoreboard (4v4 Clash Squad or Standard) */}
          <div className="fixed left-1/2 sm:left-3 md:left-1/2 top-11 sm:top-1.5 -translate-x-1/2 sm:translate-x-0 md:-translate-x-1/2 flex flex-col items-center sm:items-start md:items-center gap-1">
            {hud.isClashSquad ? (
              <div
                dir="ltr"
                className="whitespace-nowrap flex items-stretch rounded-2xl border-[2.5px] border-[#081229] bg-[#0b193d]/95 shadow-[0_4px_0_#081229] overflow-hidden"
              >
                {/* Blue Squad */}
                <div className="flex items-center gap-1.5 bg-gradient-to-b from-[#0284c7] to-[#1e3a8a] px-2.5 sm:px-3 py-1 border-r border-white/20">
                  <span className="text-[10px] font-black text-[#bae6fd]">أزرق</span>
                  <span className="font-display text-lg sm:text-xl font-black tabular-nums text-white">
                    {hud.blueRounds ?? 0}
                  </span>
                  <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-black text-[#7dd3fc] tabular-nums">
                    {hud.blueAlive ?? 4}👤
                  </span>
                </div>

                {/* Round & Timer */}
                <div dir="rtl" className="flex flex-col items-center justify-center bg-[#0f172a] px-2.5 sm:px-3.5 py-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black text-white/75">جولة {hud.round ?? 1}/7</span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-[9px] font-black ${
                        hud.phase === 'BUY'
                          ? 'bg-[#facc15] text-[#1f1300]'
                          : hud.phase === 'COMBAT'
                            ? 'bg-[#ef4444] text-white'
                            : 'bg-[#4ade80] text-[#052e16]'
                      }`}
                    >
                      {hud.phase === 'BUY' ? 'شراء' : hud.phase === 'COMBAT' ? 'اشتباك' : 'انتهت'}
                    </span>
                  </div>
                  <span
                    className={`font-display text-sm sm:text-base font-black tabular-nums leading-tight ${
                      hud.timeLeft <= 10 ? 'text-[#ff5252] animate-pulse' : 'text-[#ffd54f]'
                    }`}
                  >
                    {formatTimerMMSS(hud.timeLeft)}
                  </span>
                </div>

                {/* Red Squad */}
                <div className="flex items-center gap-1.5 bg-gradient-to-b from-[#e11d48] to-[#881337] px-2.5 sm:px-3 py-1 border-l border-white/20">
                  <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-black text-[#fecdd3] tabular-nums">
                    {hud.redAlive ?? 4}👤
                  </span>
                  <span className="font-display text-lg sm:text-xl font-black tabular-nums text-white">
                    {hud.redRounds ?? 0}
                  </span>
                  <span className="text-[10px] font-black text-[#fecdd3]">أحمر</span>
                </div>
              </div>
            ) : (
              <div className="whitespace-nowrap flex items-center gap-2 sm:gap-3 rounded-2xl border-[2.5px] border-[#081229] bg-[#0d2254]/92 px-2.5 py-0.5 sm:px-3.5 sm:py-1 shadow-[0_4px_0_#081229]">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black tabular-nums">
                  <span className="text-[#4ade80]">{hud.kills}</span>
                  <span className="text-white/60 text-xs">/</span>
                  <span className="text-[#ffd54f] text-xs">{hud.goal}</span>
                  <span className="text-[11px] text-white/85">قضاء</span>
                </div>
                <div className="h-3.5 w-px bg-white/20" />
                <span className="font-display text-base sm:text-lg font-black tabular-nums text-[#ffd54f]">
                  {formatTimerMMSS(hud.timeLeft)}
                </span>
                <div className="h-3.5 w-px bg-white/20" />
                <div className="text-[11px] font-bold text-[#ff8a80] tabular-nums">
                  سقوط: {hud.deaths}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.isClashSquad && (
                <span className="rounded-full border border-[#4ade80]/60 bg-[#052e16]/92 px-2.5 py-0.5 text-[11px] font-black text-[#86efac] tabular-nums shadow">
                  💵 ${(hud.cash ?? 0).toLocaleString('en-US')}
                </span>
              )}
              {hud.isClashSquad && hud.phase === 'BUY' && (
                <button
                  type="button"
                  onClick={onToggleClashShop}
                  className="pointer-events-auto rounded-full border-2 border-[#fef08a] bg-gradient-to-r from-[#eab308] to-[#f97316] px-3 py-0.5 text-[11px] font-black text-[#1f1300] shadow-md hover:brightness-110 active:scale-95 cursor-pointer"
                >
                  🛒 {hud.shopOpen ? 'إغلاق المتجر [B]' : 'متجر الشراء [B]'}
                </button>
              )}
              {hud.isClashSquad && typeof hud.zoneRadius === 'number' && hud.phase === 'COMBAT' && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-black tabular-nums ${
                    hud.outsideZone
                      ? 'border-[#ff5252] bg-[#450a0a]/95 text-[#fecaca] animate-pulse'
                      : 'border-[#38bdf8]/60 bg-[#082f49]/90 text-[#bae6fd]'
                  }`}
                >
                  🛡️ الزون: {hud.zoneRadius}م
                </span>
              )}
              {!hud.isClashSquad && Boolean(hud.wave) && (
                <span className="rounded-full border border-white/20 bg-[#0b1530]/90 px-2 py-0.5 text-[10px] font-black text-[#9be7ff]">
                  موجة {hud.wave}
                </span>
              )}
              {(hud.streak ?? 0) >= 2 && (
                <span className="rounded-full border border-[#ff9800] bg-[#2a1400]/92 px-2 py-0.5 text-[10px] font-black text-[#ffd54f]">
                  🔥 سلسلة ×{hud.streak}
                </span>
              )}
              {hud.radarActive && (
                <span className="rounded-full border border-[#38bdf8] bg-[#072642]/92 px-2 py-0.5 text-[10px] font-black text-[#80e5ff]">
                  📡 رادار كاشف
                </span>
              )}
              {(hud.overdriveLeft ?? 0) > 0 && (
                <span className="rounded-full border border-[#c084fc] bg-[#2e1065]/92 px-2 py-0.5 text-[10px] font-black text-[#f3e8ff] animate-pulse">
                  ⚡ طاقة خارقة {Math.ceil(hud.overdriveLeft ?? 0)}ث
                </span>
              )}
            </div>

            {hud.outsideZone && (
              <div className="rounded-xl border-2 border-[#ff5252] bg-[#450a0a]/95 px-3 py-1 text-[11px] font-black text-[#fecaca] shadow-lg animate-pulse">
                ⚠️ أنت خارج المنطقة الآمنة — تحرّك إلى المركز!
              </div>
            )}
          </div>

          {/* Clash Squad Knocked Bleedout Bar & Teammate Revive Prompt */}
          {hud.knocked && (
            <div className="fixed left-1/2 bottom-24 -translate-x-1/2 z-20 flex flex-col items-center gap-1 rounded-2xl border-2 border-[#ff5252] bg-[#2a080d]/95 px-5 py-2.5 shadow-2xl">
              <span className="text-xs font-black text-[#fecaca]">
                🆘 تم إسقاطك! ازحف نحو فريقك ({hud.bleedPct ?? 0}%)
              </span>
              <div className="h-2.5 w-44 rounded-full bg-black/50 overflow-hidden border border-white/20">
                <div
                  className="h-full bg-gradient-to-r from-[#ff5252] to-[#fbbf24] transition-all duration-100"
                  style={{ width: `${Math.min(100, Math.max(0, hud.bleedPct ?? 0))}%` }}
                />
              </div>
            </div>
          )}

          {!hud.knocked && hud.canReviveName && (
            <div className="pointer-events-auto fixed left-1/2 bottom-24 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 rounded-2xl border-2 border-[#4ade80] bg-[#052e16]/95 px-4 py-2 shadow-2xl">
              <button
                type="button"
                onPointerDown={() => onHoldRevive?.(true)}
                onPointerUp={() => onHoldRevive?.(false)}
                onPointerCancel={() => onHoldRevive?.(false)}
                onPointerLeave={() => onHoldRevive?.(false)}
                className="text-xs font-black text-[#bbf7d0] cursor-pointer active:scale-95"
              >
                💚 اضغط مطولاً [E / F] لإنعاش {hud.canReviveName}
              </button>
              <div className="h-2 w-44 rounded-full bg-black/50 overflow-hidden border border-[#4ade80]/40">
                <div
                  className="h-full bg-[#4ade80] transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, hud.revivingPct ?? 0))}%` }}
                />
              </div>
            </div>
          )}

          {/* Clash Squad Buy Shop Drawer */}
          {hud.isClashSquad && hud.shopOpen && hud.phase === 'BUY' && (
            <div className="pointer-events-auto fixed inset-x-3 sm:inset-x-auto sm:left-1/2 top-24 sm:-translate-x-1/2 z-30 sm:w-[540px] max-h-[68vh] overflow-y-auto rounded-2xl border-[3px] border-[#38bdf8] bg-[#0a1938]/96 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm sm:text-base font-black text-white">
                    🛒 متجر كلاش سكواد
                  </span>
                  <span className="rounded-lg bg-[#052e16] border border-[#4ade80]/60 px-2 py-0.5 text-xs font-black text-[#86efac] tabular-nums">
                    ${(hud.cash ?? 0).toLocaleString('en-US')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#ffd54f] tabular-nums">
                    {hud.buyTimeLeft ?? hud.timeLeft}ث
                  </span>
                  <button
                    type="button"
                    onClick={onToggleClashShop}
                    className="rounded-lg bg-[#ef4444] px-2.5 py-1 text-[11px] font-black text-white hover:brightness-110 cursor-pointer"
                  >
                    جاهز [B]
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2.5">
                {(hud.shopCatalog ?? []).map((item) => {
                  const canAfford = (hud.cash ?? 0) >= item.cost;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => (item.owned ? onSelectWeapon?.(item.wepIdx) : onBuyClashItem?.(item.id))}
                      className={`flex flex-col items-start justify-between rounded-xl border-2 p-2 text-right transition-transform active:scale-95 cursor-pointer ${
                        item.equipped
                          ? 'border-[#facc15] bg-[#1e3a8a] ring-2 ring-[#facc15]/50'
                          : item.owned
                            ? 'border-[#4ade80]/70 bg-[#0f294a]'
                            : canAfford
                              ? 'border-white/25 bg-[#0f2247] hover:border-[#38bdf8]'
                              : 'border-white/10 bg-[#09132b] opacity-60'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-xs font-black text-white">{item.shortName}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-black text-[#081229]"
                          style={{ backgroundColor: item.colorHex }}
                        >
                          {item.tag}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] font-bold text-white/75 truncate w-full">
                        {item.name}
                      </div>
                      <div className="mt-1.5 w-full text-[11px] font-black tabular-nums">
                        {item.equipped ? (
                          <span className="text-[#facc15]">✓ مجهّز</span>
                        ) : item.owned ? (
                          <span className="text-[#4ade80]">تجهيز مجاناً</span>
                        ) : (
                          <span className={canAfford ? 'text-[#86efac]' : 'text-[#f87171]'}>
                            ${item.cost}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onBuyClashItem?.('armor')}
                  className="flex items-center justify-between rounded-xl border-2 border-[#38bdf8]/60 bg-[#082f49] px-3 py-2 text-xs font-black text-white hover:brightness-110 active:scale-95 cursor-pointer"
                >
                  <span>🛡️ درع تكتيكي (+60)</span>
                  <span className="text-[#ffd54f] tabular-nums">${hud.armorCost ?? 400}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onBuyClashItem?.('medkit')}
                  className="flex items-center justify-between rounded-xl border-2 border-[#4ade80]/60 bg-[#064e3b] px-3 py-2 text-xs font-black text-white hover:brightness-110 active:scale-95 cursor-pointer"
                >
                  <span>💊 حقيبة إسعاف (+45)</span>
                  <span className="text-[#ffd54f] tabular-nums">${hud.medkitCost ?? 250}</span>
                </button>
              </div>
            </div>
          )}

          {/* Center Crosshair */}
          {hud.ads <= 0.45 && (
            <div
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
              style={{ transform: `translate(-50%, -50%) scale(${hud.crosshairScale.toFixed(2)})` }}
            >
              <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                <circle
                  cx="16"
                  cy="16"
                  r="2.2"
                  fill={hud.hitMarkerRed ? '#ff3d3d' : '#ffffff'}
                />
                <line x1="16" y1="3" x2="16" y2="10" stroke={hud.hitMarkerRed ? '#ff3d3d' : '#ffffff'} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="16" y1="22" x2="16" y2="29" stroke={hud.hitMarkerRed ? '#ff3d3d' : '#ffffff'} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="3" y1="16" x2="10" y2="16" stroke={hud.hitMarkerRed ? '#ff3d3d' : '#ffffff'} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="22" y1="16" x2="29" y2="16" stroke={hud.hitMarkerRed ? '#ff3d3d' : '#ffffff'} strokeWidth="2.2" strokeLinecap="round" />
                {hud.hitMarkerRed && (
                  <>
                    <line x1="7" y1="7" x2="12" y2="12" stroke="#ff5252" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="25" y1="7" x2="20" y2="12" stroke="#ff5252" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="7" y1="25" x2="12" y2="20" stroke="#ff5252" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="25" y1="25" x2="20" y2="20" stroke="#ff5252" strokeWidth="2.4" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </div>
          )}

          {/* Sniper Scope Overlay */}
          {hud.ads > 0.45 && (
            <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
              <div
                className="w-[260px] h-[260px] sm:w-[400px] sm:h-[400px] rounded-full border-4 border-black relative"
                style={{ boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.86)' }}
              >
                <div className="absolute inset-x-0 top-1/2 h-px bg-[#ff3d3d]/70" />
                <div className="absolute inset-y-0 left-1/2 w-px bg-[#ff3d3d]/70" />
                <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff3d3d]" />
              </div>
            </div>
          )}

          {/* Respawn Banner */}
          {hud.deadTimer > 0 && (
            <div className="fixed left-1/2 top-1/3 -translate-x-1/2 rounded-2xl border-2 border-[#ff5252] bg-[#1a0a10]/95 px-6 py-3 text-center shadow-2xl">
              <div className="font-display text-lg font-black text-[#ff8a80]">تم إقصاؤك!</div>
              <div className="text-xs font-bold text-white/85 tabular-nums">
                إعادة الانتشار خلال {Math.ceil(hud.deadTimer)} ث...
              </div>
            </div>
          )}

          {/* Bottom-Left Armor + 5-Segment Green HP Bar */}
          <div dir="ltr" className="fixed left-3 bottom-2.5 flex flex-col gap-1">
            {(hud.maxArmor ?? 0) > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-black text-[#38bdf8] txt-stroke tabular-nums">
                  🛡️ {Math.max(0, Math.ceil(hud.armor ?? 0))}
                </span>
                <div className="h-2 w-24 rounded-full bg-black/50 border border-[#38bdf8]/40 overflow-hidden">
                  <div
                    className="h-full bg-[#38bdf8] transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.max(0, ((hud.armor ?? 0) / Math.max(1, hud.maxArmor ?? 50)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center gap-1.5 text-sm font-black tabular-nums text-white txt-stroke">
              <span>{Math.max(0, Math.ceil(hud.hp))}</span>
              <span className="text-[#86efac]">+</span>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((seg) => {
                const hpFrac = Math.max(0, Math.min(100, hud.hp)) / 100;
                const lit = hpFrac > seg * 0.2;
                const segColor =
                  hud.hp > 50
                    ? 'bg-[#69f0ae]'
                    : hud.hp > 25
                      ? 'bg-[#ffca28]'
                      : 'bg-[#ff5252]';
                return (
                  <span
                    key={seg}
                    className={`h-2.5 w-6 rounded-sm border border-black/40 transition-colors ${
                      lit ? segColor : 'bg-white/20'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Bottom-Right 6-Weapon Strip + Ammo Counter */}
          <div dir="ltr" className="fixed right-3 bottom-2.5 flex flex-col items-end gap-1">
            <div className="pointer-events-auto hidden sm:flex items-center gap-1 rounded-lg bg-[#081229]/86 border border-white/15 px-1.5 py-0.5">
              {WEAPON_KEYS.map((kLabel, wIdx) => {
                const catalogItem = hud.shopCatalog?.find((c) => c.wepIdx === wIdx);
                const owned = catalogItem ? catalogItem.owned : true;
                return (
                  <button
                    key={kLabel}
                    type="button"
                    disabled={!owned}
                    onClick={() => owned && onSelectWeapon?.(wIdx)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums transition-colors ${
                      hud.weaponIdx === wIdx
                        ? 'bg-[#ffe047] text-[#1f1300] cursor-pointer'
                        : owned
                          ? 'text-white/75 hover:bg-white/15 hover:text-white cursor-pointer'
                          : 'text-white/25 cursor-not-allowed'
                    }`}
                  >
                    {kLabel}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[#081229]/85 border-2 border-white/20 px-2.5 py-1 shadow-lg">
              <span className="text-[11px] font-black text-[#ffd54f]">{WEAPON_KEYS[hud.weaponIdx] || '[1]'}</span>
              <span className="text-[11px] font-bold text-white/90">{hud.weaponName}</span>
              <span className="font-display text-base font-black tabular-nums text-white">
                {hud.reloading ? `${Math.round(hud.reloadPct)}%` : `${hud.ammo} | ∞`}
              </span>
            </div>
          </div>
        </>
      )}

      {/* TURBO KART RACE HUD */}
      {hud?.mode === 'RACING' && (
        <>
          {/* Race Countdown */}
          {hud.countdown > 0 && (
            <div className="fixed left-1/2 top-1/3 -translate-x-1/2 rounded-3xl border-2 border-[#ffd54f] bg-[#0d152a]/95 px-8 py-4 text-center shadow-2xl">
              <div className="font-display text-5xl font-black text-[#ffd54f] tabular-nums">
                {Math.ceil(hud.countdown)}
              </div>
              <div className="text-xs font-bold text-white/85 mt-1">استعد للانطلاق!</div>
            </div>
          )}

          {/* Top-Left Giant Rank #1/4 + Checkered Flag Lap Badge (Reference Matched) */}
          <div dir="ltr" className="fixed left-3 top-2 flex flex-col items-start gap-0.5">
            <div className="flex items-baseline gap-0.5 leading-none">
              <span
                className="font-display text-3xl sm:text-4xl font-black tabular-nums"
                style={{
                  color: '#ff9800',
                  WebkitTextStroke: '2px #4e2200',
                  textShadow: '0 3px 0 rgba(0,0,0,0.45)',
                }}
              >
                #{hud.playerRank}
              </span>
              <span
                className="font-display text-lg sm:text-xl font-black tabular-nums"
                style={{
                  color: '#ffd54f',
                  WebkitTextStroke: '1.2px #4e2200',
                }}
              >
                /{hud.standings.length || 4}
              </span>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-[#0b1224]/75 border border-white/20 px-2 py-0.5 shadow-md">
              <CheckeredFlagIcon className="w-4 h-4" />
              <span className="font-display text-xs font-black tabular-nums text-white">
                {hud.lap}/{hud.totalLaps}
              </span>
            </div>
          </div>

          {/* Top-Center Live 4-Racer Avatar Standings Strip (Reference Matched) */}
          <div dir="ltr" className="fixed left-1/2 top-2 -translate-x-1/2 flex items-center gap-1.5 rounded-2xl border border-white/25 bg-[#0b1224]/82 px-2.5 py-1 shadow-xl">
            {hud.standings.map((s) => (
              <div
                key={s.name}
                className={`relative flex items-center rounded-xl transition-transform ${
                  s.isPlayer ? 'scale-110 ring-2 ring-[#ffd54f]' : 'opacity-90'
                }`}
              >
                <RacerAvatarBadge
                  color={s.color}
                  isPlayer={s.isPlayer}
                  className="w-7 h-7 sm:w-8 sm:h-8"
                />
                <span
                  className={`absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black shadow ${
                    s.rank === 1
                      ? 'bg-[#ffd54f] text-[#241200]'
                      : 'bg-[#0e172f] text-white border border-white/40'
                  }`}
                >
                  {s.rank}
                </span>
              </div>
            ))}
          </div>

          {/* Desktop Bottom-right Speedometer & Nitro (Touch mode moves nitro bar cleanly to top-right below TopBar) */}
          <div className="fixed right-3 top-14 lg:top-auto lg:bottom-3 flex items-center gap-2 rounded-2xl border border-white/25 bg-[#0b1224]/86 px-2.5 py-1.5 shadow-xl">
            <div className="relative flex flex-col items-center justify-center w-14 h-10 sm:w-16 sm:h-12">
              <svg viewBox="0 0 80 48" className="w-13 h-8 sm:w-15 sm:h-9 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="speedArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#4cc9f0" />
                    <stop offset="65%" stopColor="#ffca28" />
                    <stop offset="100%" stopColor="#ff6d00" />
                  </linearGradient>
                </defs>
                <path
                  d="M 8 42 A 32 32 0 0 1 72 42"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M 8 42 A 32 32 0 0 1 72 42"
                  fill="none"
                  stroke={hud.boostActive ? '#ff9100' : 'url(#speedArcGrad)'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray="100.5"
                  strokeDashoffset={100.5 * (1 - Math.min(1, hud.speedRatio))}
                />
              </svg>
              <div className="-mt-3 flex flex-col items-center leading-none">
                <span className="font-display text-xs font-black tabular-nums text-white">
                  {hud.speedKmh}
                </span>
                <span className="text-[8px] font-bold tracking-wider text-white/65">km/h</span>
              </div>
            </div>

            <div className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
                <span className="text-[#ffca28]">تيربو</span>
                <span className="tabular-nums text-white">{Math.round(hud.nitro)}%</span>
              </div>
              <div className="w-16 sm:w-22 h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#ff9100] to-[#ff3d00] transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, hud.nitro))}%` }}
                />
              </div>
              {hud.shieldActive && (
                <span className="text-[9px] font-black text-[#4ade80]">درع حماية</span>
              )}
            </div>

            {hud.bombs > 0 && (
              <div className="flex items-center gap-1 rounded-xl border-2 border-[#081229] bg-[#9ccc65] px-2 py-0.5 text-[#1b2e05] shadow">
                <KartBombIcon className="w-4 h-4" />
                <span className="font-display text-xs font-black tabular-nums">×{hud.bombs}</span>
                <span className="hidden lg:inline text-[9px] font-black">[E]</span>
              </div>
            )}
          </div>
        </>
      )}

      {/* Persistent Minimap Canvas for Lone Wolf & Kart Race */}
      <div
        className={`fixed left-3 rounded-xl border-2 border-[#081229] bg-[#0b1224]/92 p-1 shadow-xl ${
          hud?.mode === 'RACING'
            ? 'top-20 block'
            : hud?.mode === 'LONEWOLF'
              ? 'top-[136px] hidden sm:block'
              : 'hidden'
        }`}
      >
        <canvas ref={minimapRef} width={104} height={78} className="rounded-lg block" />
      </div>
    </div>
  );
};

