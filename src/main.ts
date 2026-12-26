import { resolveColors } from './core/colors'
import { addWin } from './core/history'
import { buildLayout } from './core/layout'
import { SpinnerState } from './core/phase'
import type { Prize, Segment } from './core/types'
import { SettingsStore } from './core/store'
import { segmentAtPointer } from './core/wheelMath'
import { Sound } from './audio/Sound'
import { GamepadPoller } from './input/GamepadPoller'
import { InputRouter } from './input/InputRouter'
import { CanvasRenderer } from './ui/CanvasRenderer'
import { Confetti } from './ui/Confetti'
import { HelpOverlay } from './ui/HelpOverlay'
import { HistoryPanel } from './ui/HistoryPanel'
import { SettingsDialog } from './ui/SettingsDialog'

const el = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id)
  if (!e) throw new Error(`Missing #${id}`)
  return e as T
}

const canvas = el<HTMLCanvasElement>('wheel')
const warning = el('warning')
let warningTimer: number | undefined
const warn = (msg: string): void => {
  warning.textContent = msg
  warning.classList.add('visible')
  window.clearTimeout(warningTimer)
  warningTimer = window.setTimeout(() => warning.classList.remove('visible'), 8000)
}

const store = new SettingsStore(undefined, warn)
let { prizes, history } = store.load()

let layout: Segment[] = []
let colors = new Map<string, string>()
let names = new Map<string, string>()
const state = new SpinnerState(1)

function rebuild(list: Prize[]): void {
  prizes = list
  layout = buildLayout(prizes)
  colors = resolveColors(prizes)
  names = new Map(prizes.map((p) => [p.id, p.name]))
  state.segmentCount = layout.length
  // Each Prize's Segments share its multiplier equally, so odds match the settings exactly.
  const counts = new Map<string, number>()
  for (const seg of layout) counts.set(seg.prizeId, (counts.get(seg.prizeId) ?? 0) + 1)
  const mult = new Map(prizes.map((p) => [p.id, p.multiplier]))
  state.segmentWeights = layout.map((seg) => (mult.get(seg.prizeId) ?? 1) / (counts.get(seg.prizeId) ?? 1))
}
rebuild(prizes)

const renderer = new CanvasRenderer(canvas)
const confetti = new Confetti()
const historyPanel = new HistoryPanel(el('history'))
historyPanel.render(history)

const dialog = new SettingsDialog(el<HTMLDialogElement>('settings'), (next) => {
  rebuild(next)
  store.save({ prizes: next, history })
})

const sound = new Sound()
const toggleSound = (): void => {
  sound.toggle()
  help.setSoundLabel(sound.enabled)
}

const toggleFullscreen = (): void => {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => {})
  } else {
    void document.documentElement.requestFullscreen().catch(() => warn('Full screen is not available here.'))
  }
}
document.addEventListener('fullscreenchange', () => help.setFullscreenLabel(!!document.fullscreenElement))

// Help is only shown between spins, and fades out as soon as a spin starts.
const helpAllowed = (): boolean => state.phase === 'Idle' || state.phase === 'Cooldown'
const showHelp = (): void => {
  if (helpAllowed()) help.show()
}
const spinDown = (): void => {
  state.press()
  if (state.phase === 'SpinUp') help.hide()
}
const spinUp = (): void => state.release()
const toggleHistory = (): void => historyPanel.toggle()
const openSettings = (): void => {
  // Changing the layout mid-spin would change the winner, so only allow it between spins.
  if (state.phase === 'Idle' || state.phase === 'Cooldown') dialog.open(prizes)
}

const help = new HelpOverlay(el('help'), {
  spin: () => {
    spinDown()
    state.release()
  },
  toggleHistory,
  openSettings,
  toggleSound,
  toggleFullscreen,
})
help.setSoundLabel(sound.enabled)

let ignoreMoveUntil = 0
const blocked = (): boolean => dialog.isOpen
new InputRouter(
  canvas,
  {
    spinDown,
    spinUp,
    toggleHistory,
    openSettings,
    toggleSound,
    toggleFullscreen,
    backgroundClick: () => {
      if (!helpAllowed()) return
      if (help.visible) ignoreMoveUntil = performance.now() + 1500
      help.toggle()
    },
    escape: () => historyPanel.hide(),
    showHelp,
    pointerMoved: () => {
      help.pointerActivity()
      // Right after a click hid the help, small mouse movements must not bring it back.
      if (performance.now() > ignoreMoveUntil) showHelp()
    },
  },
  blocked,
  // While zoomed in on a win, a click anywhere starts the next spin.
  (x, y) => state.zoom > 0 || renderer.isOnWheel(x, y),
)
const gamepad = new GamepadPoller({ spinDown, spinUp, showHelp }, blocked)
help.pointerActivity()

let last = performance.now()
let lastSegment = segmentAtPointer(state.theta, layout.length)
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now

  gamepad.poll()
  const events = state.update(dt)

  // Tick and rumble each time the Pointer enters a new Segment while the wheel is being spun.
  const current = segmentAtPointer(state.theta, layout.length)
  if (current !== lastSegment) {
    lastSegment = current
    if (state.phase === 'SpinUp' || state.phase === 'Coast') {
      sound.tick()
      gamepad.rumble(25, 0, 0.35, 60)
    }
  }
  if (events.revealStarted !== undefined) {
    const prize = prizes.find((p) => p.id === layout[events.revealStarted as number]?.prizeId)
    if (prize) {
      history = addWin(history, { prizeId: prize.id, prizeName: prize.name, timeISO: new Date().toISOString() })
      store.save({ prizes, history })
      historyPanel.render(history)
    }
    confetti.active = true
    sound.win()
    gamepad.rumble(700, 1, 0.8)
  }
  if (state.phase !== 'Reveal') confetti.active = false
  if (state.phase === 'Idle') confetti.clear()
  confetti.update(dt, renderer.width, renderer.height)

  const winnerPrizeId = state.winner !== null ? layout[state.winner]?.prizeId : undefined
  renderer.draw(
    {
      theta: state.theta,
      layout,
      colors,
      names,
      zoom: state.zoom,
      winnerIndex: winnerPrizeId ? state.winner : null,
      dt,
      speed: state.speed,
    },
    confetti,
  )
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
