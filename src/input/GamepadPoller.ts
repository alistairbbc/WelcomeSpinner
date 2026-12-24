export interface GamepadActions {
  spinDown(): void
  spinUp(): void
  showHelp(): void
}

/** Polls the Gamepad API each frame. Button 0 is fire (spin); any other button shows Help. */
export class GamepadPoller {
  private previous = new Map<number, boolean[]>()

  constructor(
    private readonly actions: GamepadActions,
    private readonly isBlocked: () => boolean,
  ) {}

  private lastRumble = 0

  /** Vibrate connected gamepads. Silently does nothing where rumble is unsupported. */
  rumble(durationMs: number, strong: number, weak: number, minGapMs = 0): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return
    const now = performance.now()
    if (now - this.lastRumble < minGapMs) return
    this.lastRumble = now
    for (const pad of navigator.getGamepads()) {
      const actuator = (pad as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null)
        ?.vibrationActuator
      actuator
        ?.playEffect?.('dual-rumble', { startDelay: 0, duration: durationMs, strongMagnitude: strong, weakMagnitude: weak })
        ?.catch?.(() => {})
    }
  }

  poll(): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return
    const pads = navigator.getGamepads()
    for (const pad of pads) {
      if (!pad) continue
      const prev = this.previous.get(pad.index) ?? []
      const now = pad.buttons.map((b) => b.pressed)
      now.forEach((down, i) => {
        const was = prev[i] ?? false
        if (down === was) return
        if (i === 0) {
          if (down && !this.isBlocked()) this.actions.spinDown()
          else if (!down) this.actions.spinUp()
        } else if (down) {
          this.actions.showHelp()
        }
      })
      this.previous.set(pad.index, now)
    }
  }
}
