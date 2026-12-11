import React, { useState, useEffect } from 'react';
import { type User } from 'firebase/auth';
import { Cloud, Gamepad2, LogOut, Maximize2, Minimize2, RefreshCw, Save, Smartphone, X } from 'lucide-react';
import { type GamepadDeviceInfo } from '../game/gamepad';
import {
  DEFAULT_CONTROLLER_CFG,
  type ControllerAimCurve,
  type ControllerSettings,
  type PlayerSaveData,
} from '../game/rules';
import { GoogleLogoIcon } from './GameIcons';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  save: PlayerSaveData;
  user: User | null;
  authLoading: boolean;
  isFullscreen: boolean;
  isStandalone?: boolean;
  canToggleFullscreen?: boolean;
  gamepad?: GamepadDeviceInfo | null;
  connectedPadCount?: number;
  appVersion: string;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  onCheckUpdates: () => void;
  onApplyUpdate: () => void;
  onToggleFullscreen: () => void;
  onUpdateSave: (patch: Partial<PlayerSaveData>) => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onClose: () => void;
}

const DIFFICULTIES = [
  { id: 0, label: 'سهل' },
  { id: 1, label: 'عادي' },
  { id: 2, label: 'صعب' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  save,
  user,
  authLoading,
  isFullscreen,
  isStandalone = false,
  canToggleFullscreen = true,
  gamepad,
  connectedPadCount = 0,
  appVersion,
  updateAvailable,
  checkingUpdate,
  onCheckUpdates,
  onApplyUpdate,
  onToggleFullscreen,
  onUpdateSave,
  onGoogleSignIn,
  onGoogleSignOut,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(save.displayName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [upToDateNotice, setUpToDateNotice] = useState(false);

  useEffect(() => {
    setNameInput(save.displayName);
  }, [save.displayName, open]);

  if (!open) return null;

  const ctrlCfg = save.controllerCfg ?? DEFAULT_CONTROLLER_CFG;
  const updateCtrl = (patch: Partial<ControllerSettings>) => {
    onUpdateSave({ controllerCfg: { ...ctrlCfg, ...patch } });
  };

  const commitName = () => {
    const clean = nameInput.trim().slice(0, 40) || 'بطل الفاصوليا';
    onUpdateSave({ displayName: clean });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1400);
  };

  return (
    <div data-gp-scope="settings" className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a16]/75 p-4 pointer-events-auto">
      <div className="anim-pop flex flex-col w-full max-w-md max-h-[86vh] rounded-3xl border-2 border-white/25 bg-[#101933] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/15 bg-[#162346] px-5 py-3.5">
          <h2 className="font-display text-xl font-black text-[#ffd54f]">الإعدادات والحساب</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="arena-scroll overflow-y-auto p-4 space-y-4">
          {/* Cloud Account */}
          <div className="rounded-2xl border border-white/15 bg-[#162244] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-black text-[#9be7ff]">
                <Cloud className="w-4 h-4" />
                <span>الحساب السحابي</span>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="flex items-center gap-1 rounded-xl bg-[#ff5252]/20 px-2.5 py-1 text-[11px] font-black text-[#ff8a80] hover:bg-[#ff5252]/30 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج</span>
                </button>
              )}
            </div>

            {!user ? (
              <button
                type="button"
                disabled={authLoading}
                onClick={onGoogleSignIn}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-black text-[#121a2e] hover:bg-[#eef4ff] cursor-pointer disabled:opacity-60"
              >
                <GoogleLogoIcon className="w-4 h-4" />
                <span>{authLoading ? 'جارٍ الاتصال...' : 'ربط الحساب بحساب Google'}</span>
              </button>
            ) : (
              <div className="text-[11px] font-bold text-[#4ade80]">
                متصل ومُزامن سحابياً ({user.email || user.uid.slice(0, 8)})
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={40}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="اسم اللاعب"
                className="flex-1 rounded-xl border border-white/20 bg-[#0d152a] px-3 py-1.5 text-xs font-bold text-white focus:border-[#4cc9f0] focus:outline-none"
              />
              <button
                type="button"
                onClick={commitName}
                className="flex items-center gap-1 rounded-xl bg-[#4cc9f0] px-3 py-1.5 text-xs font-black text-[#081224] hover:brightness-105 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savedNotice ? 'تم!' : 'حفظ'}</span>
              </button>
            </div>
          </div>

          {/* Sound, Graphics & Fullscreen */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSave({ snd: save.snd ? 0 : 1 })}
              className="flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-[#162244] p-3 cursor-pointer hover:border-white/35"
            >
              <span className="text-[11px] font-bold text-white/70">الصوت</span>
              <span className={`mt-1 text-xs font-black ${save.snd ? 'text-[#4ade80]' : 'text-[#ff8a80]'}`}>
                {save.snd ? 'مفعّل' : 'مكتوم'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSave({ gq: save.gq ? 0 : 1 })}
              className="flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-[#162244] p-3 cursor-pointer hover:border-white/35"
            >
              <span className="text-[11px] font-bold text-white/70">الرسوميات</span>
              <span className={`mt-1 text-xs font-black ${save.gq ? 'text-[#ffd54f]' : 'text-[#7ee8fa]'}`}>
                {save.gq ? 'عالية' : 'سريعة'}
              </span>
            </button>

            {canToggleFullscreen ? (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-[#162244] p-3 cursor-pointer hover:border-[#4cc9f0]/60"
              >
                <span className="text-[11px] font-bold text-white/70">ملء الشاشة</span>
                <span className={`mt-1 flex items-center gap-1 text-xs font-black ${isFullscreen ? 'text-[#ffd54f]' : 'text-[#9be7ff]'}`}>
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{isFullscreen ? 'مفعّل' : 'تلقائي'}</span>
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#4ade80]/30 bg-[#102b24]/70 p-3">
                <span className="text-[11px] font-bold text-white/70">العرض</span>
                <span className="mt-1 flex items-center gap-1 text-[11px] font-black text-[#4ade80]">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{isStandalone ? 'تطبيق كامل' : 'شاشة كاملة'}</span>
                </span>
              </div>
            )}
          </div>

          <PWAInstallButton variant="settings" />

          {/* App Version & Instant OTA Updates */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#162244] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-black text-white">إصدار اللعبة</div>
              <div className="text-[11px] font-bold text-[#9be7ff] tabular-nums">
                v{appVersion} · {upToDateNotice && !updateAvailable ? 'محدّث لآخر نسخة ✓' : 'تحديث تلقائي سريع'}
              </div>
            </div>
            {updateAvailable ? (
              <button
                type="button"
                onClick={onApplyUpdate}
                className="flex items-center gap-1.5 rounded-xl bg-[#4ade80] px-3 py-1.5 text-xs font-black text-[#062413] hover:brightness-105 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث الآن</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => {
                  onCheckUpdates();
                  setUpToDateNotice(true);
                  window.setTimeout(() => setUpToDateNotice(false), 3000);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-black text-white hover:bg-white/20 cursor-pointer disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                <span>{checkingUpdate ? 'جارٍ الفحص...' : 'التحقق من التحديث'}</span>
              </button>
            )}
          </div>

          {/* Sensitivity */}
          <div className="rounded-2xl border border-white/15 bg-[#162244] p-3.5">
            <div className="flex items-center justify-between text-xs font-extrabold mb-2">
              <span className="text-white">حساسية التصويب (FPS)</span>
              <span className="tabular-nums text-[#4cc9f0]">{save.sens.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.0"
              step="0.1"
              value={save.sens}
              onChange={(e) => onUpdateSave({ sens: Number(e.target.value) })}
              className="w-full accent-[#4cc9f0] cursor-pointer"
            />
          </div>

          {/* Difficulty */}
          <div className="rounded-2xl border border-white/15 bg-[#162244] p-3.5">
            <div className="text-xs font-extrabold text-white mb-2">مستوى الذكاء الاصطناعي</div>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((d) => {
                const active = save.df === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onUpdateSave({ df: d.id })}
                    className={`rounded-xl py-2 text-xs font-black cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#ffca28] text-[#241200]'
                        : 'bg-[#0d152a] text-white/80 hover:bg-white/10'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controller Status & Advanced Customization */}
          <div className="rounded-2xl border border-white/15 bg-[#162244] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <Gamepad2 className={`w-4 h-4 ${gamepad?.connected ? 'text-[#4ade80]' : 'text-[#9be7ff]'}`} />
                <span>يد التحكم (Controller)</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                  gamepad?.connected
                    ? 'bg-[#4ade80]/20 text-[#4ade80]'
                    : 'bg-white/10 text-white/60'
                }`}
              >
                {gamepad?.connected
                  ? connectedPadCount >= 2
                    ? `${gamepad.name} (+P2)`
                    : gamepad.name
                  : 'غير متصل'}
              </span>
            </div>

            {/* Stick Deadzone */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-extrabold mb-1">
                <span className="text-white/85">نطاق الخمول (Deadzone)</span>
                <span className="tabular-nums text-[#4cc9f0]">{Math.round(ctrlCfg.deadzone * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.30"
                step="0.01"
                value={ctrlCfg.deadzone}
                onChange={(e) => updateCtrl({ deadzone: Number(e.target.value) })}
                className="w-full accent-[#4cc9f0] cursor-pointer"
              />
            </div>

            {/* Aim Response Curve */}
            <div>
              <div className="text-[11px] font-extrabold text-white/85 mb-1.5">منحنى استجابة التصويب</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['linear', 'خطي'],
                    ['smooth', 'ناعم'],
                    ['snappy', 'سريع'],
                  ] as Array<[ControllerAimCurve, string]>
                ).map(([curve, label]) => (
                  <button
                    key={curve}
                    type="button"
                    onClick={() => updateCtrl({ aimCurve: curve })}
                    className={`rounded-xl py-1.5 text-[11px] font-black cursor-pointer transition-colors ${
                      ctrlCfg.aimCurve === curve
                        ? 'bg-[#4cc9f0] text-[#071529]'
                        : 'bg-[#0d152a] text-white/75 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Controller Feature Toggles */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['vibration', 'الاهتزاز (Rumble)'],
                  ['aimAssist', 'مساعدة التصويب'],
                  ['invertY', 'عكس محور Y'],
                  ['dpadEmotes', 'إيموجي بالأسهم'],
                ] as const
              ).map(([field, label]) => {
                const enabled = Boolean(ctrlCfg[field]);
                return (
                  <button
                    key={field}
                    type="button"
                    onClick={() => updateCtrl({ [field]: !enabled })}
                    className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] font-black cursor-pointer transition-colors ${
                      enabled
                        ? 'border-[#4ade80]/50 bg-[#102e26] text-[#86efac]'
                        : 'border-white/10 bg-[#0d152a] text-white/60'
                    }`}
                  >
                    <span>{label}</span>
                    <span>{enabled ? 'مفعّل' : 'متوقف'}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] font-bold text-white/60 leading-relaxed">
              {gamepad?.connected
                ? 'A قفز/تأكيد · B/RT تسديد/إطلاق · X/LT تمرير/قنبلة · Y/RB تيربو/سلاح · الأسهم = إيموجي سريع'
                : 'وصل يد Xbox أو PlayStation أو Bluetooth للتعرف الفوري ودعم لاعبين في كرة القدم.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
