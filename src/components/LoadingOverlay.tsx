import React from 'react';
import { type GameMode } from '../game/rules';
import { BeanArenaEmblem, ModeEmblemIcon } from './GameIcons';

interface LoadingOverlayProps {
  visible: boolean;
  targetMode: GameMode;
  progress: number;
  stageLabel: string;
}

const MODE_LABELS: Record<GameMode, { title: string; tip: string }> = {
  LOBBY: {
    title: 'الساحة الرئيسية',
    tip: 'تلميح: جرّب السكنات والكارتات والأسلحة مباشرة على المنصة من المتجر!',
  },
  HEADBALL: {
    title: 'سوبر سوكر',
    tip: 'تلميح: راقب حلقة الهبوط الذهبية واضغط القوة الخارقة عند اكتمال الشحن 100%!',
  },
  LONEWOLF: {
    title: 'الذئب الوحيد FPS',
    tip: 'تلميح: استخدم الصناديق والحاويات كغطاء، وبدّل بين القناص والرشاش حسب المسافة!',
  },
  RACING: {
    title: 'سباق الكارت',
    tip: 'تلميح: اجمع الحلقات الذهبية واشحن التيربو بالانجراف عند المنعطفات!',
  },
};

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  visible,
  targetMode,
  progress,
  stageLabel,
}) => {
  if (!visible) return null;

  const meta = MODE_LABELS[targetMode] || MODE_LABELS.LOBBY;
  const pct = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080e22] px-6 text-center pointer-events-auto"
    >
      <div className="flex flex-col items-center w-full max-w-sm rounded-3xl border-2 border-[#4cc9f0]/55 bg-[#101a38] p-6 shadow-2xl">
        <div className="mb-3 flex items-center justify-center">
          {targetMode === 'LOBBY' ? (
            <BeanArenaEmblem className="w-16 h-16 animate-bounce" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#ffd54f]/70 bg-[#172652] shadow-lg">
              <ModeEmblemIcon mode={targetMode} className="w-10 h-10 animate-pulse" />
            </div>
          )}
        </div>

        <h2 className="font-display text-2xl font-black text-[#ffd54f]">{meta.title}</h2>
        <p className="mt-1 text-xs font-bold text-[#9be7ff]">{stageLabel}</p>

        {/* Progress Bar */}
        <div className="mt-4 w-full">
          <div className="flex items-center justify-between text-[11px] font-black text-white/80 mb-1.5">
            <span>جارٍ تحميل الموارد...</span>
            <span className="tabular-nums text-[#ffd54f]">{pct}%</span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full border border-white/15 bg-[#090f22] p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#4cc9f0] via-[#ffd54f] to-[#ff9100] transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <p className="mt-4 rounded-xl bg-white/5 px-3 py-2 text-[11px] font-bold leading-relaxed text-white/75">
          {meta.tip}
        </p>
      </div>
    </div>
  );
};
