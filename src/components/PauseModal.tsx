import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';

interface PauseModalProps {
  open: boolean;
  onResume: () => void;
  onRestart: () => void;
  onExitToLobby: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  open,
  onResume,
  onRestart,
  onExitToLobby,
}) => {
  if (!open) return null;

  return (
    <div data-gp-scope="pause" className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a16]/75 p-4 pointer-events-auto">
      <div className="anim-pop w-full max-w-xs rounded-3xl border-2 border-[#4cc9f0]/60 bg-[#101933] p-6 text-center shadow-2xl space-y-3">
        <h2 className="font-display text-2xl font-black text-[#ffd54f]">إيقاف مؤقت</h2>
        <p className="text-xs font-bold text-white/70">اضغط Esc أو P أو Start للمتابعة</p>

        <div className="pt-2 space-y-2.5">
          <button
            type="button"
            data-gp-default="true"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#4ade80] to-[#16a34a] py-2.5 font-display text-base font-black text-[#052410] shadow-lg hover:brightness-105 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-[#052410]" />
            <span>متابعة اللعب</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-[#1a2749] py-2.5 text-sm font-black text-white hover:bg-[#233461] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#ffd54f]" />
            <span>إعادة الجولة</span>
          </button>

          <button
            type="button"
            onClick={onExitToLobby}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#ff5252]/40 bg-[#2d1420] py-2.5 text-sm font-black text-[#ff9e9e] hover:bg-[#3f1a2c] cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>العودة للوبي</span>
          </button>
        </div>
      </div>
    </div>
  );
};
