const BGM_MELODY = [
  523, 0, 659, 784, 659, 880, 784, 659,
  587, 0, 698, 880, 784, 698, 659, 587,
  523, 659, 784, 1046, 880, 784, 659, 523,
  587, 698, 880, 988, 1046, 0, 784, 0,
];
const BGM_BASS = [
  131, 0, 131, 196, 147, 0, 147, 220,
  175, 0, 175, 262, 196, 0, 196, 147,
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private echoSend: GainNode | null = null;
  private engOsc: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private crowdSrc: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode | null = null;
  private drumCooldown = 0;
  private enabled = true;
  private bgmTimer = 0;
  private bgmIndex = 0;
  private gestureUnlocked = false;
  private pendingSoccerAudio = false;
  private vibrationEnabled = true;
  private backgroundSuspended = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.gestureUnlocked = true;
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        if (this.pendingSoccerAudio && !this.crowdSrc && this.enabled) {
          this.pendingSoccerAudio = false;
          this.startSoccerAudio();
        }
      };
      window.addEventListener('pointerdown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', unlock, { once: true, passive: true });
      window.addEventListener('touchstart', unlock, { once: true, passive: true });
    }
  }

  private hasUserGesture(): boolean {
    if (this.gestureUnlocked) return true;
    if (typeof navigator !== 'undefined') {
      const ua = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
      if (ua?.hasBeenActive) {
        this.gestureUnlocked = true;
        return true;
      }
    }
    return false;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.pendingSoccerAudio = false;
      this.stopEngine();
      this.stopSoccerAudio();
    } else if (!this.backgroundSuspended && this.ctx && this.ctx.state === 'suspended' && this.hasUserGesture()) {
      void this.ctx.resume().catch(() => {});
    }
  }

  setBackgroundSuspended(suspended: boolean): void {
    this.backgroundSuspended = suspended;
    if (suspended) {
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.enabled && this.ctx && this.ctx.state === 'suspended' && this.hasUserGesture()) {
      void this.ctx.resume().catch(() => {});
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.backgroundSuspended) return null;
    if (!this.hasUserGesture()) return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        this.ctx = new AC();
        this.buildStadiumEchoBus(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildStadiumEchoBus(c: AudioContext): void {
    try {
      const send = c.createGain();
      send.gain.value = 0.28;
      const delay = c.createDelay(0.5);
      delay.delayTime.value = 0.135;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1750;
      const fb = c.createGain();
      fb.gain.value = 0.24;

      send.connect(delay);
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      lp.connect(c.destination);
      this.echoSend = send;
    } catch {
      this.echoSend = null;
    }
  }

  tone(
    freq: number,
    dur = 0.1,
    type: OscillatorType = 'square',
    vol = 0.07,
    slide = 0,
    jitter = 0,
    useEcho = false
  ): void {
    const c = this.ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const f = jitter ? freq * (1 + (Math.random() * 2 - 1) * jitter) : freq;
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f), now);
    if (slide !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f + slide), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    osc.start();
    osc.stop(now + dur);
  }

  noise(dur = 0.2, freq = 800, vol = 0.08, q = 1.2, useEcho = false): void {
    const c = this.ensureContext();
    if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    src.buffer = buf;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    src.start();
  }

  setVibrationEnabled(on: boolean): void {
    this.vibrationEnabled = on;
  }

  haptic = (ms: number | number[] = 15): void => {
    if (!this.enabled || !this.vibrationEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore vibration permission restrictions
    }
  };

  click = (): void => {
    this.tone(760, 0.045, 'sine', 0.055, 220, 0.03);
    this.tone(420, 0.035, 'triangle', 0.03, 90);
  };

  jump = (): void => {
    this.tone(290, 0.14, 'sine', 0.075, 320, 0.05);
    this.tone(540, 0.08, 'triangle', 0.03, 180);
  };

  land = (): void => {
    this.tone(95, 0.065, 'sine', 0.045, -52);
    this.noise(0.035, 310, 0.022);
  };

  step = (): void => this.noise(0.04, 340, 0.026);

  kick = (power = 1): void => {
    // Low sine/triangle sweep 160Hz -> 45Hz + crisp leather impact snap
    const boost = Math.min(1.4, Math.max(0.8, power));
    this.tone(160 * boost, 0.12, 'sine', 0.17, -115, 0.05);
    this.tone(235 * boost, 0.07, 'triangle', 0.09, -150);
    this.noise(0.055, 920, 0.08, 1.4);
    this.haptic(18);
  };

  header = (): void => {
    this.tone(112, 0.11, 'sine', 0.14, -66, 0.05);
    this.tone(185, 0.05, 'triangle', 0.06, -95);
    this.noise(0.045, 380, 0.045, 0.9);
    this.haptic(14);
  };

  powerKick = (): void => {
    this.tone(220, 0.24, 'sine', 0.21, -185, 0.03, true);
    this.tone(330, 0.18, 'sawtooth', 0.09, -240, 0.04, true);
    this.noise(0.18, 1450, 0.12, 0.9, true);
    this.haptic([24, 18, 28]);
  };

  clang = (): void => {
    // Metallic crossbar harmonic ring 520Hz + 780Hz + 1180Hz with 0.4s decay + stadium echo
    this.tone(520, 0.42, 'triangle', 0.12, -18, 0.015, true);
    this.tone(780, 0.38, 'sine', 0.1, -24, 0.015, true);
    this.tone(1180, 0.28, 'sine', 0.06, -45, 0.02, true);
    this.noise(0.04, 2400, 0.05, 1.5, true);
    this.haptic(28);
  };

  bump = (): void => {
    this.tone(220, 0.11, 'sine', 0.075, 115, 0.04);
    window.setTimeout(() => this.tone(320, 0.09, 'sine', 0.055, -80), 45);
  };

  iceCrack = (): void => {
    this.noise(0.14, 3400, 0.085, 2.2, true);
    this.tone(1680, 0.08, 'triangle', 0.07, 520);
    window.setTimeout(() => this.noise(0.12, 2600, 0.07, 1.8), 60);
    this.haptic(15);
  };

  bomb = (): void => {
    this.tone(118, 0.36, 'sawtooth', 0.14, -90);
    this.tone(76, 0.42, 'sine', 0.18, -50);
    this.noise(0.38, 360, 0.18);
    this.noise(0.22, 1200, 0.09);
    this.haptic([35, 30, 45]);
  };

  whistle = (): void => {
    const c = this.ensureContext();
    if (!c) return;
    try {
      const now = c.currentTime;
      const dur = 0.34;
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      const mainGain = c.createGain();

      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(2650, now);
      o2.frequency.setValueAtTime(2830, now);
      o1.frequency.linearRampToValueAtTime(2740, now + dur);

      lfo.type = 'sine';
      lfo.frequency.value = 38;
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(o1.frequency);
      lfoGain.connect(o2.frequency);

      mainGain.gain.setValueAtTime(0.001, now);
      mainGain.gain.linearRampToValueAtTime(0.068, now + 0.025);
      mainGain.gain.setValueAtTime(0.068, now + dur - 0.06);
      mainGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      o1.connect(mainGain);
      o2.connect(mainGain);
      mainGain.connect(c.destination);
      if (this.echoSend) mainGain.connect(this.echoSend);

      lfo.start(now);
      o1.start(now);
      o2.start(now);
      lfo.stop(now + dur);
      o1.stop(now + dur);
      o2.stop(now + dur);
    } catch {
      this.tone(2650, 0.16, 'sine', 0.065, 130);
    }
  };

  crowd = (forPlayer = true): void => {
    // 1.45s stadium bandpass roar + celebratory brass/fanfare or tense groan
    this.noise(1.45, 800, 0.16, 0.75, true);
    this.noise(0.95, 1650, 0.085, 0.9, true);
    if (forPlayer) {
      [523, 659, 784, 1046].forEach((f, i) =>
        window.setTimeout(() => this.tone(f, 0.3, 'triangle', 0.095, 32, 0.01, true), i * 75)
      );
    } else {
      this.tone(310, 0.38, 'sawtooth', 0.05, -90, 0, true);
    }
    this.haptic([25, 40, 35]);
  };

  countdownBeep = (secsLeft: number): void => {
    const pitch = 640 + Math.max(0, 5 - secsLeft) * 115;
    this.tone(pitch, secsLeft <= 1 ? 0.24 : 0.11, 'triangle', 0.085, secsLeft <= 1 ? 80 : 0, 0, true);
  };

  fireworks = (): void => {
    [0, 140, 300, 480].forEach((delay, idx) => {
      window.setTimeout(() => {
        this.tone(420 + idx * 90, 0.12, 'sine', 0.06, 520, 0.06, true);
        window.setTimeout(() => this.noise(0.24, 1800 + idx * 320, 0.09, 0.8, true), 95);
      }, delay);
    });
  };

  emote = (kind: 'laugh' | 'angry' | 'clap' | 'fire' | 'shield'): void => {
    if (kind === 'laugh') {
      [0, 70, 140].forEach((d, i) => window.setTimeout(() => this.tone(620 + i * 95, 0.055, 'sine', 0.055, 80), d));
    } else if (kind === 'angry') {
      this.tone(180, 0.16, 'sawtooth', 0.06, -55);
    } else if (kind === 'clap') {
      [0, 90, 180].forEach((d) => window.setTimeout(() => this.noise(0.05, 1900, 0.06, 1.1), d));
    } else if (kind === 'shield') {
      this.tone(240, 0.12, 'triangle', 0.07, 160);
      window.setTimeout(() => this.tone(480, 0.14, 'sine', 0.065, 90), 55);
    } else {
      this.tone(540, 0.12, 'triangle', 0.07, 420);
    }
  };

  jumpPad = (): void => {
    this.tone(240, 0.18, 'sine', 0.1, 680);
    this.tone(520, 0.14, 'triangle', 0.065, 580);
    this.noise(0.12, 1400, 0.045);
  };

  streak = (): void => {
    [523, 659, 880, 1175].forEach((f, i) =>
      window.setTimeout(() => this.tone(f, 0.2, 'triangle', 0.075, 45, 0, true), i * 65)
    );
    this.haptic([15, 25, 20]);
  };

  turfBounce = (): void => {
    this.tone(145, 0.075, 'sine', 0.11, -55);
    this.noise(0.04, 380, 0.04);
  };

  bombBeep = (): void => {
    this.tone(920, 0.06, 'square', 0.065);
  };

  spark = (): void => {
    this.noise(0.055, 2900, 0.032);
  };

  shoot = (w: number): void => {
    if (w === 0) {
      this.tone(175, 0.065, 'triangle', 0.09, -110, 0.05);
      this.noise(0.055, 1650, 0.075);
      this.haptic(10);
    } else if (w === 1) {
      this.tone(130, 0.16, 'sawtooth', 0.12, -95, 0.04);
      this.noise(0.16, 620, 0.14);
      this.haptic(24);
    } else {
      this.tone(620, 0.16, 'sawtooth', 0.09, -460, 0.03);
      this.tone(150, 0.11, 'sine', 0.09, -95);
      this.noise(0.11, 2100, 0.095);
      this.haptic(24);
    }
  };

  hit = (): void => {
    this.tone(1040, 0.05, 'sine', 0.085, -340, 0.05);
    this.haptic(12);
  };

  telegraph = (): void => this.tone(660, 0.18, 'sine', 0.045, 290);

  pickup = (): void => {
    this.tone(660, 0.08, 'sine', 0.075, 140);
    window.setTimeout(() => this.tone(880, 0.09, 'sine', 0.075, 140), 55);
    window.setTimeout(() => this.tone(1320, 0.13, 'triangle', 0.08, 120), 115);
    this.haptic(14);
  };

  boost = (): void => {
    this.tone(240, 0.34, 'sawtooth', 0.085, 520);
    this.noise(0.28, 1500, 0.055);
    this.haptic(20);
  };

  horn = (): void => {
    this.tone(440, 0.14, 'sawtooth', 0.065);
    window.setTimeout(() => this.tone(554, 0.2, 'sawtooth', 0.065), 110);
  };

  drift = (): void => this.noise(0.08, 2200, 0.035);
  beep = (hi: boolean): void => this.tone(hi ? 880 : 440, hi ? 0.25 : 0.1, 'triangle', 0.09);

  reload = (): void => {
    this.noise(0.06, 980, 0.06);
    this.tone(190, 0.07, 'square', 0.045);
    window.setTimeout(() => {
      this.tone(285, 0.07, 'square', 0.055);
      this.noise(0.05, 1650, 0.05);
    }, 580);
  };

  win = (): void => {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      window.setTimeout(() => this.tone(f, 0.28, 'triangle', 0.095, 0, 0, true), i * 85)
    );
  };

  error = (): void => this.tone(120, 0.2, 'sawtooth', 0.07);

  startSoccerAudio(): void {
    this.stopSoccerAudio();
    if (!this.enabled) return;
    if (!this.hasUserGesture()) {
      this.pendingSoccerAudio = true;
      return;
    }
    this.pendingSoccerAudio = false;
    const c = this.ensureContext();
    if (!c) return;
    try {
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.6;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 640;
      filter.Q.value = 0.85;

      const gain = c.createGain();
      gain.gain.value = 0.008;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();

      this.crowdSrc = src;
      this.crowdGain = gain;
      this.drumCooldown = 0.45;
    } catch {
      this.stopSoccerAudio();
    }
  }

  updateSoccerAudio(dt: number, intensity01: number, timeLeft: number, paused: boolean): void {
    if (!this.crowdGain || !this.ctx) return;
    const targetGain =
      this.enabled && !paused ? 0.007 + Math.max(0, Math.min(1, intensity01)) * 0.022 : 0.0001;
    this.crowdGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);

    if (this.enabled && !paused && timeLeft > 0 && timeLeft <= 20) {
      this.drumCooldown -= dt;
      if (this.drumCooldown <= 0) {
        this.drumCooldown = timeLeft <= 10 ? 0.36 : 0.52;
        this.tone(86, 0.11, 'sine', 0.055, -48);
      }
    }
  }

  stopSoccerAudio(): void {
    this.pendingSoccerAudio = false;
    if (this.crowdSrc) {
      try {
        this.crowdSrc.stop();
        this.crowdSrc.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.crowdSrc = null;
      this.crowdGain = null;
    }
  }

  startEngine(): void {
    this.stopEngine();
    const c = this.ensureContext();
    if (!c) return;
    this.engOsc = c.createOscillator();
    this.engGain = c.createGain();
    const f = c.createBiquadFilter();
    this.engOsc.type = 'sawtooth';
    this.engOsc.frequency.value = 55;
    f.type = 'lowpass';
    f.frequency.value = 320;
    this.engGain.gain.value = 0.034;
    this.engOsc.connect(f);
    f.connect(this.engGain);
    this.engGain.connect(c.destination);
    this.engOsc.start();
  }

  updateEngine(speed: number, boostTimer: number, paused: boolean): void {
    if (!this.engOsc || !this.engGain || !this.ctx) return;
    this.engOsc.frequency.setTargetAtTime(
      50 + speed * 3.8 + (boostTimer > 0 ? 38 : 0),
      this.ctx.currentTime,
      0.045
    );
    this.engGain.gain.setTargetAtTime(
      this.enabled && !paused ? Math.min(0.05, 0.028 + speed * 0.0007) : 0.0001,
      this.ctx.currentTime,
      0.05
    );
  }

  stopEngine(): void {
    if (this.engOsc) {
      try {
        this.engOsc.stop();
        this.engOsc.disconnect();
      } catch {
        // Ignore already-stopped oscillator
      }
      this.engOsc = null;
      this.engGain = null;
    }
  }

  tickLobbyBGM(elapsedTime: number, paused: boolean): void {
    if (!this.enabled || this.backgroundSuspended || paused) return;
    if (elapsedTime - this.bgmTimer > 0.19) {
      this.bgmTimer = elapsedTime;
      const step = this.bgmIndex++;
      const mel = BGM_MELODY[step % BGM_MELODY.length];
      if (mel > 0) {
        this.tone(mel, 0.15, 'triangle', 0.02);
      }
      if (step % 2 === 0) {
        const bass = BGM_BASS[(step >> 1) % BGM_BASS.length];
        if (bass > 0) {
          this.tone(bass, 0.2, 'sine', 0.028);
        }
      } else {
        this.noise(0.022, 4200, 0.008);
      }
    }
  }
}

export const sfx = new SoundEngine();
