export const SOUND_KEY = 'welcome-spinner/sound'

/** Small WebAudio sound effects. Off by default; the choice is remembered. */
export class Sound {
  private ctx: AudioContext | null = null
  private on = false
  private lastTick = 0

  constructor() {
    try {
      this.on = localStorage.getItem(SOUND_KEY) === 'on'
    } catch {
      this.on = false
    }
    // Browsers only allow audio after a user gesture.
    const unlock = (): void => {
      if (this.on) this.context()?.resume().catch(() => {})
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
  }

  get enabled(): boolean {
    return this.on
  }

  setEnabled(value: boolean): void {
    this.on = value
    try {
      localStorage.setItem(SOUND_KEY, value ? 'on' : 'off')
    } catch {
      // Not persisted; the setting still applies for this session.
    }
    if (value) {
      this.context()?.resume().catch(() => {})
      this.blip(660, 0.08, 0.06) // confirmation beep
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.on)
    return this.on
  }

  private context(): AudioContext | null {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      this.ctx = new Ctor()
    }
    return this.ctx
  }

  private blip(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0): void {
    const ctx = this.context()
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  /** Short click as the Pointer passes into a new Segment. Rate-limited. */
  tick(): void {
    if (!this.on) return
    const now = performance.now()
    if (now - this.lastTick < 40) return
    this.lastTick = now
    this.blip(1100, 0.03, 0.07, 'triangle')
  }

  /** Brass-like note: detuned saw waves through a low-pass filter that opens on the attack. */
  private trumpet(freq: number, start: number, dur: number, gain: number, vibrato = false): void {
    const ctx = this.context()
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime + start
    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(gain, t + 0.04)
    out.gain.setValueAtTime(gain, t + Math.max(0.05, dur - 0.12))
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur)

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 2
    filter.frequency.setValueAtTime(freq * 2, t)
    filter.frequency.exponentialRampToValueAtTime(freq * 7, t + 0.07)
    filter.frequency.exponentialRampToValueAtTime(freq * 4, t + Math.min(dur, 0.4))
    filter.connect(out).connect(ctx.destination)

    for (const detune of [-6, 6]) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, t)
      osc.detune.value = detune
      if (vibrato) {
        const lfo = ctx.createOscillator()
        const depth = ctx.createGain()
        lfo.frequency.value = 5.5
        depth.gain.setValueAtTime(0, t)
        depth.gain.linearRampToValueAtTime(freq * 0.012, t + 0.5)
        lfo.connect(depth).connect(osc.frequency)
        lfo.start(t)
        lfo.stop(t + dur + 0.05)
      }
      osc.connect(filter)
      osc.start(t)
      osc.stop(t + dur + 0.05)
    }
  }

  private noise: AudioBuffer | null = null

  /** Crowd applause: many short band-passed noise bursts that swell, hold and die away. */
  private applause(start: number, length: number): void {
    const ctx = this.context()
    if (!ctx || ctx.state !== 'running') return
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t0 = ctx.currentTime + start
    const claps = Math.round(length * 90)
    for (let i = 0; i < claps; i++) {
      const x = i / claps // 0..1 through the applause
      const swell = Math.min(1, x / 0.15) * Math.pow(1 - Math.max(0, (x - 0.55) / 0.45), 1.6)
      if (Math.random() > 0.25 + 0.75 * swell) continue
      const t = t0 + x * length + Math.random() * 0.01
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = 1200 + Math.random() * 3000
      band.Q.value = 0.8 + Math.random()
      const g = ctx.createGain()
      const peak = (0.05 + Math.random() * 0.12) * (0.25 + 0.75 * swell)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(peak, t + 0.003)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025 + Math.random() * 0.03)
      src.connect(band).connect(g).connect(ctx.destination)
      src.start(t, Math.random() * 1.5, 0.08)
    }
  }

  /** Trumpet "ta-da!" followed by a crowd applauding. */
  win(): void {
    if (!this.on) return
    this.trumpet(392.0, 0, 0.17, 0.16) // ta (G4)
    this.trumpet(523.25, 0.22, 1.5, 0.17, true) // daaa (C5)
    this.trumpet(659.25, 0.22, 1.5, 0.09, true) // E5
    this.trumpet(783.99, 0.22, 1.5, 0.08, true) // G5
    this.applause(0.3, 6)
  }
}
