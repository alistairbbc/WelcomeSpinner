import { contrastText } from '../core/colors'
import { segmentAtPointer } from '../core/wheelMath'
import type { Segment } from '../core/types'
import type { Confetti } from './Confetti'

export interface RenderState {
  theta: number
  layout: Segment[]
  colors: Map<string, string>
  names: Map<string, string>
  /** 0 = full wheel, 1 = zoomed to the winning Segment. */
  zoom: number
  /** Index of the winning Segment while a win is being shown, otherwise null. */
  winnerIndex: number | null
  /** Seconds since the previous frame. */
  dt: number
  /** Current wheel speed in radians per second. */
  speed: number
}

const TWO_PI = Math.PI * 2
/** Space kept free at the bottom of the screen for the help bar. */
const BOTTOM_RESERVE_MAX = 96
/** Exponential smoothing rates (per second) for the Active Segment glow. */
const GLOW_IN_RATE = 12
const GLOW_OUT_RATE = 5
const WINNER_RATE = 6

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D
  width = 0
  height = 0
  private dpr = 1
  private levels: number[] = []
  private winnerLevel = 0
  private winnerSeg = 0
  private clock = 0
  private geom = { cx: 0, cy: 0, r: 0 }
  /** 0 when the wheel is not spinning (arrow rests level), up to 1 while it is. */
  private wobbleAmp = 0
  /** Arrow colour (RGB), eased toward the colour of the Segment it points at. */
  private arrow: [number, number, number] | null = null
  private colorCache = new Map<string, [number, number, number]>()
  private scratch: CanvasRenderingContext2D | null = null

  private rgb(css: string): [number, number, number] {
    const hit = this.colorCache.get(css)
    if (hit) return hit
    if (!this.scratch) this.scratch = document.createElement('canvas').getContext('2d')
    let out: [number, number, number] = [136, 136, 136]
    const c = this.scratch
    if (c) {
      c.fillStyle = '#888888'
      c.fillStyle = css
      const v = c.fillStyle
      if (v.startsWith('#') && v.length === 7) {
        out = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]
      } else {
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v)
        if (m) out = [Number(m[1]), Number(m[2]), Number(m[3])]
      }
    }
    this.colorCache.set(css, out)
    return out
  }

  /** True when a screen point is on the wheel (including its rim). */
  isOnWheel(x: number, y: number): boolean {
    const { cx, cy, r } = this.geom
    return Math.hypot(x - cx, y - cy) <= r
  }

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not available')
    this.ctx = ctx
  }

  /** Match the backing store to the window size. Called every frame so resize takes effect at once. */
  private fit(): void {
    const dpr = window.devicePixelRatio || 1
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.width = w
      this.height = h
      this.dpr = dpr
      this.canvas.width = Math.round(w * dpr)
      this.canvas.height = Math.round(h * dpr)
    }
  }

  private smooth(level: number, target: number, rate: number, dt: number): number {
    return level + (target - level) * (1 - Math.exp(-rate * dt))
  }

  draw(s: RenderState, confetti: Confetti): void {
    this.fit()
    const { ctx, width: W, height: H } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7)
    bg.addColorStop(0, '#1b2140')
    bg.addColorStop(1, '#070912')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const n = s.layout.length
    if (n === 0) return
    this.clock += s.dt

    const reserve = Math.min(BOTTOM_RESERVE_MAX, H * 0.14)
    const cx = W / 2
    // Full screen (browser or native window): centre the wheel vertically, keeping the same size.
    const fullscreen =
      !!document.fullscreenElement || (window.innerWidth === window.screen.width && window.innerHeight === window.screen.height)
    const cy = fullscreen ? H / 2 : (H - reserve) / 2
    const R = Math.max(50, Math.min(W / 2 - 60, (H - reserve) / 2 - 20))
    const w = TWO_PI / n
    this.geom = { cx, cy, r: R + 14 }

    // Fade the Active Segment glow in and out.
    const active = segmentAtPointer(s.theta, n)
    if (this.levels.length !== n) this.levels = new Array(n).fill(0)
    for (let i = 0; i < n; i++) {
      const target = i === active ? 1 : 0
      const rate = target > this.levels[i] ? GLOW_IN_RATE : GLOW_OUT_RATE
      this.levels[i] = this.smooth(this.levels[i], target, rate, s.dt)
      if (this.levels[i] < 0.002) this.levels[i] = 0
    }
    // Wobble only while the wheel is really spinning (not the slow idle turn).
    const spinning = Math.min(1, Math.max(0, (s.speed - 0.5) / 2))
    this.wobbleAmp = this.smooth(this.wobbleAmp, spinning, 4, s.dt)
    if (this.wobbleAmp < 0.002) this.wobbleAmp = 0
    const target = this.rgb(s.colors.get(s.layout[active].prizeId) ?? '#888888')
    if (!this.arrow) this.arrow = [...target]
    for (let k = 0; k < 3; k++) this.arrow[k] = this.smooth(this.arrow[k], target[k], 9, s.dt)
    if (s.winnerIndex !== null) this.winnerSeg = s.winnerIndex
    this.winnerLevel = this.smooth(this.winnerLevel, s.winnerIndex !== null ? 1 : 0, WINNER_RATE, s.dt)
    if (this.winnerLevel < 0.002) this.winnerLevel = 0

    // Zoom toward the Segment under the Pointer (at angle 0, right of centre).
    const focusR = R * 0.7
    const arcAtFocus = w * focusR
    const targetScale = Math.min(6, Math.max(1.8, (0.55 * Math.min(W, H)) / arcAtFocus))
    const scale = 1 + s.zoom * (targetScale - 1)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(scale, scale)
    ctx.translate(-(cx + s.zoom * focusR), -cy)

    this.drawWheel(s, cx, cy, R)
    this.drawPointer(cx, cy, R)
    ctx.restore()

    confetti.draw(ctx)
  }

  private drawWheel(s: RenderState, cx: number, cy: number, R: number): void {
    const { ctx } = this
    const n = s.layout.length
    const w = TWO_PI / n

    // Soft drop shadow on the "table" under the wheel.
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.65)'
    ctx.shadowBlur = R * 0.12
    ctx.shadowOffsetX = R * 0.03
    ctx.shadowOffsetY = R * 0.06
    ctx.beginPath()
    ctx.arc(cx, cy, R + 14, 0, TWO_PI)
    ctx.fillStyle = '#222'
    ctx.fill()
    ctx.restore()

    // Bevelled rim: light from the top left.
    const rimOuter = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R)
    rimOuter.addColorStop(0, '#ffffff')
    rimOuter.addColorStop(0.5, '#b9bdd0')
    rimOuter.addColorStop(1, '#6a6f88')
    ctx.beginPath()
    ctx.arc(cx, cy, R + 14, 0, TWO_PI)
    ctx.fillStyle = rimOuter
    ctx.fill()
    const rimInner = ctx.createLinearGradient(cx + R, cy + R, cx - R, cy - R)
    rimInner.addColorStop(0, '#f2f3fa')
    rimInner.addColorStop(0.5, '#a4a8bd')
    rimInner.addColorStop(1, '#585d75')
    ctx.beginPath()
    ctx.arc(cx, cy, R + 8, 0, TWO_PI)
    ctx.fillStyle = rimInner
    ctx.fill()

    // Shared shading across every Segment: darker toward the centre, brighter at the edge.
    const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, R)
    shade.addColorStop(0, 'rgba(0,0,0,0.38)')
    shade.addColorStop(0.5, 'rgba(0,0,0,0.05)')
    shade.addColorStop(0.92, 'rgba(255,255,255,0.10)')
    shade.addColorStop(1, 'rgba(0,0,0,0.25)')
    this.shade = shade

    // Unlit Segments first, then glowing ones from dimmest to brightest so the glow sits on top.
    const lit: number[] = []
    for (let i = 0; i < n; i++) {
      if (this.levels[i] > 0) lit.push(i)
      else this.drawSegment(s, i, cx, cy, R)
    }
    lit.sort((a, b) => this.levels[a] - this.levels[b])
    for (const i of lit) this.drawSegment(s, i, cx, cy, R)

    // Pegs on the rim at each Segment boundary.
    const pegR = Math.max(1.5, Math.min(R * 0.02, w * R * 0.12))
    for (let i = 0; i < n; i++) {
      const a = s.theta + i * w
      const px = cx + Math.cos(a) * (R + 1)
      const py = cy + Math.sin(a) * (R + 1)
      const g = ctx.createRadialGradient(px - pegR * 0.4, py - pegR * 0.4, pegR * 0.1, px, py, pegR)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.6, '#d8c36a')
      g.addColorStop(1, '#7a6420')
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = pegR
      ctx.shadowOffsetX = pegR * 0.4
      ctx.shadowOffsetY = pegR * 0.4
      ctx.beginPath()
      ctx.arc(px, py, pegR, 0, TWO_PI)
      ctx.fillStyle = g
      ctx.fill()
      ctx.restore()
    }

    // Fixed light: glossy sheen from the top left and shading toward the bottom right.
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, TWO_PI)
    ctx.clip()
    const sheen = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, 0, cx - R * 0.45, cy - R * 0.5, R * 1.2)
    sheen.addColorStop(0, 'rgba(255,255,255,0.26)')
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.06)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
    const dark = ctx.createLinearGradient(cx - R * 0.2, cy - R * 0.2, cx + R, cy + R)
    dark.addColorStop(0, 'rgba(0,0,0,0)')
    dark.addColorStop(1, 'rgba(0,0,0,0.3)')
    ctx.fillStyle = dark
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
    ctx.restore()

    // Metal hub like a domed cap.
    const hubR = R * 0.075
    const hub = ctx.createRadialGradient(cx - hubR * 0.35, cy - hubR * 0.4, hubR * 0.1, cx, cy, hubR)
    hub.addColorStop(0, '#ffffff')
    hub.addColorStop(0.5, '#c9ccda')
    hub.addColorStop(1, '#5d627b')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = hubR * 0.8
    ctx.shadowOffsetY = hubR * 0.3
    ctx.beginPath()
    ctx.arc(cx, cy, hubR, 0, TWO_PI)
    ctx.fillStyle = hub
    ctx.fill()
    ctx.restore()
  }

  private shade: CanvasGradient | null = null

  private drawSegment(s: RenderState, i: number, cx: number, cy: number, R: number): void {
    const { ctx } = this
    const n = s.layout.length
    const w = TWO_PI / n
    const seg = s.layout[i]
    const color = s.colors.get(seg.prizeId) ?? '#888888'
    const level = this.levels[i]
    const a0 = s.theta + i * w
    const a1 = a0 + w

    ctx.save()
    if (level > 0) {
      ctx.shadowColor = `rgba(255,255,255,${0.9 * level})`
      ctx.shadowBlur = 28 * level
    }
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, R, a0, a1)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()

    if (level > 0) {
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, R, a0, a1)
      ctx.closePath()
      ctx.fillStyle = `rgba(255,255,255,${0.28 * level})`
      ctx.fill()
    }
    if (this.shade) {
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, R, a0, a1)
      ctx.closePath()
      ctx.fillStyle = this.shade
      ctx.fill()
    }
    // Bevelled edges: a light line on the leading edge and a dark line on the trailing edge.
    const lw = Math.max(1, R * 0.004)
    ctx.lineWidth = lw
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a0) * R * 0.08, cy + Math.sin(a0) * R * 0.08)
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a1) * R * 0.08, cy + Math.sin(a1) * R * 0.08)
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
    ctx.stroke()

    // Label, fitted to the Segment
    const text = s.names.get(seg.prizeId) ?? ''
    const maxWidth = R * 0.62
    const maxHeight = Math.max(6, w * R * 0.55 * 0.8)
    let size = Math.min(R * 0.09, maxHeight)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(a0 + w / 2)
    ctx.font = `600 ${size}px system-ui, sans-serif`
    const measured = ctx.measureText(text).width
    if (measured > maxWidth) {
      size = (size * maxWidth) / measured
      ctx.font = `600 ${size}px system-ui, sans-serif`
    }
    // The original label fades out as the highlighted winning label fades in, so only one shows.
    const wl = i === this.winnerSeg ? this.winnerLevel : 0
    ctx.fillStyle = contrastText(color)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    if (wl < 1) {
      ctx.globalAlpha = 1 - wl
      const dark = ctx.fillStyle === '#000000'
      ctx.shadowColor = dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = size * 0.1
      ctx.shadowOffsetX = size * 0.05
      ctx.shadowOffsetY = size * 0.06
      ctx.fillText(text, R * 0.92, 0)
    }

    // Winning label: larger, white with a dark outline and a pulsing gold glow.
    if (wl > 0) {
      const pulse = 1 + 0.04 * Math.sin(this.clock * 5)
      const hs = size * (1 + 0.25 * wl) * pulse
      ctx.globalAlpha = wl
      ctx.font = `800 ${hs}px system-ui, sans-serif`
      ctx.shadowColor = 'rgba(255,214,102,0.95)'
      ctx.shadowBlur = hs * 0.5 * (0.7 + 0.3 * Math.sin(this.clock * 5))
      ctx.lineJoin = 'round'
      ctx.lineWidth = hs * 0.16
      ctx.strokeStyle = 'rgba(0,0,0,0.9)'
      ctx.strokeText(text, R * 0.92, 0)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(text, R * 0.92, 0)
    }
    ctx.restore()
  }

  private drawPointer(cx: number, cy: number, R: number): void {
    const { ctx } = this
    const tipX = cx + R - R * 0.04
    const size = R * 0.12
    const backX = tipX + size * 1.4
    // Small, slow wobble (about 1.5 degrees) around the middle of the arrow's back edge.
    const wobble = 0.026 * this.wobbleAmp * Math.sin(this.clock * 4.2) * (0.7 + 0.3 * Math.sin(this.clock * 1.7))
    const tip = tipX - backX
    ctx.save()
    ctx.translate(backX, cy)
    ctx.rotate(wobble)

    // Cast shadow, offset down and right.
    ctx.save()
    ctx.translate(size * 0.12, size * 0.2)
    ctx.beginPath()
    ctx.moveTo(tip, 0)
    ctx.lineTo(0, -size * 0.8)
    ctx.lineTo(0, size * 0.8)
    ctx.closePath()
    ctx.filter = `blur(${Math.max(1, size * 0.08)}px)`
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fill()
    ctx.restore()

    // Body with a metallic gradient.
    const base = this.arrow ?? [200, 200, 210]
    const mix = (to: number, t: number): string =>
      `rgb(${base.map((v) => Math.round(v + (to - v) * t)).join(',')})`
    const body = ctx.createLinearGradient(0, -size * 0.8, 0, size * 0.8)
    body.addColorStop(0, mix(255, 0.55))
    body.addColorStop(0.45, mix(255, 0.1))
    body.addColorStop(1, mix(0, 0.35))
    ctx.beginPath()
    ctx.moveTo(tip, 0)
    ctx.lineTo(0, -size * 0.8)
    ctx.lineTo(0, size * 0.8)
    ctx.closePath()
    ctx.fillStyle = body
    ctx.fill()

    // Lower facet in shadow gives the arrow a folded, raised look.
    ctx.beginPath()
    ctx.moveTo(tip, 0)
    ctx.lineTo(0, size * 0.8)
    ctx.lineTo(0, 0)
    ctx.closePath()
    ctx.fillStyle = 'rgba(40,45,80,0.28)'
    ctx.fill()

    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = mix(0, 0.45)
    ctx.beginPath()
    ctx.moveTo(tip, 0)
    ctx.lineTo(0, -size * 0.8)
    ctx.lineTo(0, size * 0.8)
    ctx.closePath()
    ctx.stroke()

    // Highlight along the top edge.
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.beginPath()
    ctx.moveTo(tip + size * 0.15, -size * 0.05)
    ctx.lineTo(-size * 0.1, -size * 0.65)
    ctx.stroke()
    ctx.restore()
  }
}
