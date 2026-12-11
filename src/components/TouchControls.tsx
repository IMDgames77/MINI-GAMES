import React, { useMemo, useRef } from 'react';
import { type HudSnapshot, type InputState } from '../game/modes/types';
import { type GameMode } from '../game/rules';
import {
  FpsFireIcon,
  FpsJumpIcon,
  FpsReloadIcon,
  FpsScopeIcon,
  FpsSwapIcon,
  KartBombIcon,
  KartDriftIcon,
  KartHornIcon,
  KartNitroIcon,
  SoccerJumpIcon,
  SoccerKickIcon,
  SoccerSuperIcon,
  TouchArrowIcon,
} from './GameIcons';

interface TouchControlsProps {
  mode: GameMode;
  input: InputState;
  hud?: HudSnapshot;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ mode, input, hud }) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLook = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const forceTouch = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('touch') === '1';
  }, []);

  if (mode === 'LOBBY') return null;

  const visClass = forceTouch ? 'block' : 'lg:hidden';

  const setHold = (key: keyof InputState['held'], val: boolean) => {
    input.held[key] = val;
  };

  if (mode === 'LONEWOLF') {
    const updateJoy = (clientX: number, clientY: number) => {
      const el = joyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.4;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const len = Math.hypot(dx, dy);
      const scale = len > maxR ? maxR / len : 1;
      const px = dx * scale;
      const py = dy * scale;
      input.joyX = px / maxR;
      input.joyY = -py / maxR;
      if (knobRef.current) {
        knobRef.current.style.transform = `translate(${px}px, ${py}px)`;
      }
    };

    const resetJoy = () => {
      joyPointerId.current = null;
      input.joyX = 0;
      input.joyY = 0;
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate(0px, 0px)';
      }
    };

    const lwHud = hud?.mode === 'LONEWOLF' ? hud : null;

    return (
      <div className={`fixed inset-0 z-15 pointer-events-none ${visClass}`}>
        {/* Right-side Look Drag Zone */}
        <div
          className="fixed right-0 top-14 bottom-16 left-[42%] pointer-events-auto touch-none"
          onPointerDown={(e) => {
            lookPointerId.current = e.pointerId;
            lastLook.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (lookPointerId.current !== e.pointerId) return;
            input.lookDx += (e.clientX - lastLook.current.x) * 1.3;
            input.lookDy += (e.clientY - lastLook.current.y) * 1.3;
            lastLook.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
          }}
          onPointerCancel={() => {
            lookPointerId.current = null;
          }}
        />

        {/* Virtual Movement Joystick (above bottom-left HP bar) */}
        <div
          ref={joyRef}
          aria-label="عصا الحركة"
          className="fixed left-4 bottom-14 w-24 h-24 rounded-full border-2 border-white/40 bg-white/10 pointer-events-auto touch-none flex items-center justify-center"
          onPointerDown={(e) => {
            joyPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoy(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyPointerId.current === e.pointerId) updateJoy(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (joyPointerId.current === e.pointerId) resetJoy();
          }}
          onPointerCancel={resetJoy}
        >
          <div
            ref={knobRef}
            className="w-10 h-10 rounded-full border-2 border-white/75 bg-white/30 shadow-md pointer-events-none transition-transform duration-75"
          />
        </div>

        {/* Clash Squad Touch Revive Hold Button */}
        {lwHud?.canReviveName && !lwHud.knocked && (
          <button
            type="button"
            aria-label="إنعاش"
            onPointerDown={() => setHold('revive', true)}
            onPointerUp={() => setHold('revive', false)}
            onPointerCancel={() => setHold('revive', false)}
            className="pointer-events-auto fixed right-4 bottom-[244px] flex items-center gap-1 rounded-full border-2 border-[#86efac] bg-[#16a34a] px-3.5 py-2 text-xs font-black text-white shadow-xl active:scale-95"
          >
            💚 إنعاش
          </button>
        )}

        {/* Radial Translucent Icon-Only Action Arc (Reference Matched) */}
        <div className="pointer-events-auto opacity-70">
          {/* Jump */}
          <button
            type="button"
            aria-label="قفز"
            onPointerDown={() => setHold('A', true)}
            onPointerUp={() => setHold('A', false)}
            onPointerCancel={() => setHold('A', false)}
            className="fixed right-4 bottom-[178px] flex h-13 w-13 items-center justify-center rounded-full border-2 border-white/75 bg-black/30 shadow-lg active:scale-95"
          >
            <FpsJumpIcon className="w-7 h-7" />
          </button>

          {/* Fire */}
          <button
            type="button"
            aria-label="إطلاق النار"
            onPointerDown={() => setHold('B', true)}
            onPointerUp={() => setHold('B', false)}
            onPointerCancel={() => setHold('B', false)}
            className="fixed right-4 bottom-[92px] flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/80 bg-black/35 shadow-xl active:scale-95"
          >
            <FpsFireIcon className="w-9 h-9" />
          </button>

          {/* Reload (3 bullets icon) */}
          <button
            type="button"
            aria-label="إعادة تعبئة"
            onPointerDown={() => setHold('E', true)}
            onPointerUp={() => setHold('E', false)}
            onPointerCancel={() => setHold('E', false)}
            className="fixed right-[94px] bottom-[134px] flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/65 bg-black/30 shadow-lg active:scale-95"
          >
            <FpsReloadIcon className="w-6 h-6" />
          </button>

          {/* Scope / ADS */}
          <button
            type="button"
            aria-label="منظار"
            onPointerDown={() => setHold('C', true)}
            onPointerUp={() => setHold('C', false)}
            onPointerCancel={() => setHold('C', false)}
            className="fixed right-[96px] bottom-[68px] flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/65 bg-black/30 shadow-lg active:scale-95"
          >
            <FpsScopeIcon className="w-6 h-6" />
          </button>

          {/* Swap Weapon (positioned clear of bottom-right ammo & weapon strip) */}
          <button
            type="button"
            aria-label="تبديل السلاح"
            onPointerDown={() => setHold('D', true)}
            onPointerUp={() => setHold('D', false)}
            onPointerCancel={() => setHold('D', false)}
            className="fixed right-[164px] bottom-[38px] flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/65 bg-black/30 shadow-lg active:scale-95"
          >
            <FpsSwapIcon className="w-6 h-6" />
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'HEADBALL') {
    const superReady = hud?.mode === 'HEADBALL' && hud.charge >= 100;
    const superActive = hud?.mode === 'HEADBALL' && hud.powerActive;

    return (
      <div className={`fixed inset-0 z-15 pointer-events-none ${visClass}`}>
        {/* Bottom-Left Glossy Orange-Gold Move Arrows */}
        <div dir="ltr" className="safe-touch-bl fixed flex items-center gap-2 sm:gap-2.5 pointer-events-auto touch-none">
          <button
            type="button"
            aria-label="تحرك يسار"
            onPointerDown={() => setHold('L', true)}
            onPointerUp={() => setHold('L', false)}
            onPointerCancel={() => setHold('L', false)}
            className="sg-touch-orange flex h-12 w-13 sm:h-13 sm:w-14 items-center justify-center rounded-2xl active:scale-95 touch-none"
          >
            <TouchArrowIcon dir="left" className="w-7 h-7" />
          </button>
          <button
            type="button"
            aria-label="تحرك يمين"
            onPointerDown={() => setHold('R', true)}
            onPointerUp={() => setHold('R', false)}
            onPointerCancel={() => setHold('R', false)}
            className="sg-touch-orange flex h-12 w-13 sm:h-13 sm:w-14 items-center justify-center rounded-2xl active:scale-95 touch-none"
          >
            <TouchArrowIcon dir="right" className="w-7 h-7" />
          </button>
        </div>

        {/* Blazing Emerald Super Power Circle Positioned Above Right Kick Cluster */}
        <button
          type="button"
          aria-label="القوة الخارقة"
          onPointerDown={() => setHold('D', true)}
          onPointerUp={() => setHold('D', false)}
          onPointerCancel={() => setHold('D', false)}
          className={`pointer-events-auto touch-none fixed right-[66px] bottom-[84px] sm:right-[74px] sm:bottom-[90px] flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full border-2 shadow-[inset_0_3px_0_rgba(255,255,255,0.55),inset_0_-4px_0_rgba(6,78,59,0.7),0_5px_0_#081229,0_8px_20px_rgba(0,0,0,0.45)] active:scale-95 ${
            superReady || superActive
              ? 'anim-super-pulse border-[#dcfce7] bg-gradient-to-b from-[#86efac] via-[#22c55e] to-[#15803d]'
              : 'border-[#86efac]/75 bg-gradient-to-b from-[#4ade80]/85 via-[#16a34a]/85 to-[#14532d]/90'
          }`}
        >
          <SoccerSuperIcon className="w-9 h-9" />
        </button>

        {/* Bottom-Right Glossy Orange-Gold Kick / Lob / Jump Buttons */}
        <div dir="ltr" className="safe-touch-br fixed flex items-center gap-1.5 sm:gap-2 pointer-events-auto touch-none">
          <button
            type="button"
            aria-label="تسديد أمامي"
            onPointerDown={() => setHold('B', true)}
            onPointerUp={() => setHold('B', false)}
            onPointerCancel={() => setHold('B', false)}
            className="sg-touch-orange flex h-12 w-13 sm:h-13 sm:w-14 items-center justify-center rounded-2xl active:scale-95 touch-none"
          >
            <SoccerKickIcon variant="forward" className="w-8 h-8" />
          </button>
          <button
            type="button"
            aria-label="تسديد عالي"
            onPointerDown={() => setHold('C', true)}
            onPointerUp={() => setHold('C', false)}
            onPointerCancel={() => setHold('C', false)}
            className="sg-touch-orange flex h-12 w-13 sm:h-13 sm:w-14 items-center justify-center rounded-2xl active:scale-95 touch-none"
          >
            <SoccerKickIcon variant="lob" className="w-8 h-8" />
          </button>
          <button
            type="button"
            aria-label="قفز"
            onPointerDown={() => setHold('A', true)}
            onPointerUp={() => setHold('A', false)}
            onPointerCancel={() => setHold('A', false)}
            className="sg-touch-orange flex h-12 w-13 sm:h-13 sm:w-14 items-center justify-center rounded-2xl active:scale-95 touch-none"
          >
            <SoccerJumpIcon className="w-8 h-8" />
          </button>
        </div>
      </div>
    );
  }

  // RACING (Kart Race Reference Layout: Steer Arrows + Drift + Horn + Lifted Nitro Boost)
  return (
    <div className={`fixed inset-0 z-15 pointer-events-none ${visClass}`}>
      {/* Bottom-Left Translucent Steer Left + Drift */}
      <div dir="ltr" className="safe-touch-bl fixed flex items-center gap-2.5 pointer-events-auto touch-none">
        <button
          type="button"
          aria-label="انعطاف يسار"
          onPointerDown={() => setHold('L', true)}
          onPointerUp={() => setHold('L', false)}
          onPointerCancel={() => setHold('L', false)}
          className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/65 bg-[#1b3a5c]/65 shadow-xl active:scale-95 touch-none"
        >
          <TouchArrowIcon dir="left" className="w-7 h-7" />
        </button>
        <button
          type="button"
          aria-label="انجراف"
          onPointerDown={() => setHold('A', true)}
          onPointerUp={() => setHold('A', false)}
          onPointerCancel={() => setHold('A', false)}
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#80d8ff] bg-[#0277bd]/75 shadow-lg active:scale-95 touch-none"
        >
          <KartDriftIcon className="w-6 h-6" />
        </button>
      </div>

      {/* Glowing Red-Orange Nitro Boost Lifted Clear Above Right Steer Arrow */}
      <button
        type="button"
        aria-label="تيربو نيترو"
        onPointerDown={() => setHold('B', true)}
        onPointerUp={() => setHold('B', false)}
        onPointerCancel={() => setHold('B', false)}
        className="safe-touch-lift-r pointer-events-auto touch-none fixed flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#ffeb3b] bg-gradient-to-b from-[#ff3d00] to-[#b71c1c] shadow-xl active:scale-95"
      >
        <KartNitroIcon className="w-8 h-8" />
      </button>

      {/* Throwable Skull Bomb Button (Visible when player holds bombs) */}
      {hud?.mode === 'RACING' && hud.bombs > 0 && (
        <button
          type="button"
          aria-label="رمي قنبلة"
          onPointerDown={() => setHold('D', true)}
          onPointerUp={() => setHold('D', false)}
          onPointerCancel={() => setHold('D', false)}
          className="pointer-events-auto touch-none fixed right-[82px] bottom-[84px] flex h-13 w-13 items-center justify-center rounded-full border-[2.5px] border-[#081229] bg-gradient-to-b from-[#dce775] to-[#7cb342] shadow-xl active:scale-95"
        >
          <KartBombIcon className="w-7 h-7" />
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#081229] bg-[#ff3d00] px-1 text-[10px] font-black text-white">
            {hud.bombs}
          </span>
        </button>
      )}

      {/* Bottom-Right Horn + Translucent Steer Right */}
      <div dir="ltr" className="safe-touch-br fixed flex items-center gap-2.5 pointer-events-auto touch-none">
        <button
          type="button"
          aria-label="بوق"
          onPointerDown={() => setHold('C', true)}
          onPointerUp={() => setHold('C', false)}
          onPointerCancel={() => setHold('C', false)}
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/65 bg-[#1a2645]/70 shadow-lg active:scale-95 touch-none"
        >
          <KartHornIcon className="w-6 h-6" />
        </button>
        <button
          type="button"
          aria-label="انعطاف يمين"
          onPointerDown={() => setHold('R', true)}
          onPointerUp={() => setHold('R', false)}
          onPointerCancel={() => setHold('R', false)}
          className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/65 bg-[#1b3a5c]/65 shadow-xl active:scale-95 touch-none"
        >
          <TouchArrowIcon dir="right" className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
};

