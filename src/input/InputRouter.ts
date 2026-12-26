export interface InputActions {
  spinDown(): void
  spinUp(): void
  toggleHistory(): void
  openSettings(): void
  toggleSound(): void
  toggleFullscreen(): void
  /** A click or tap on the background around the wheel. */
  backgroundClick(): void
  escape(): void
  /** Any other key, mouse move or gamepad button. */
  showHelp(): void
  pointerMoved(): void
}

const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'])

/** Maps keyboard and mouse events to actions. Gamepad input is handled by GamepadPoller. */
export class InputRouter {
  private readonly heldKeys = new Set<string>()
  private pointerHeld = false

  constructor(
    private readonly canvas: HTMLElement,
    private readonly actions: InputActions,
    /** True while the Settings Dialog is open: spin and history input is dropped. */
    private readonly isBlocked: () => boolean,
    /** True when a screen point is on the wheel; clicks elsewhere do not spin. */
    private readonly isOnWheel: (x: number, y: number) => boolean,
  ) {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    canvas.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerUp)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('blur', this.releaseAll)
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerUp)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('blur', this.releaseAll)
  }

  private static inFormField(e: Event): boolean {
    const t = e.target as HTMLElement | null
    return !!t && FORM_TAGS.has(t.tagName)
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.isBlocked()) return // The dialog handles its own keys (including Escape).
    const isSpin = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter'
    // Focused buttons keep their normal Space/Enter behaviour; text fields keep typing.
    if (InputRouter.inFormField(e)) return

    if (isSpin) {
      e.preventDefault()
      if (e.repeat || this.heldKeys.has(e.code)) return
      this.heldKeys.add(e.code)
      this.actions.spinDown()
      return
    }
    if (e.code === 'Escape') {
      this.actions.escape()
      return
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'KeyH') {
      if (!e.repeat) this.actions.toggleHistory()
    } else if (e.code === 'KeyS') {
      if (!e.repeat) this.actions.openSettings()
    } else if (e.code === 'KeyU') {
      if (!e.repeat) this.actions.toggleSound()
    } else if (e.code === 'KeyF') {
      if (!e.repeat) this.actions.toggleFullscreen()
    } else {
      this.actions.showHelp()
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (!this.heldKeys.has(e.code)) return
    this.heldKeys.delete(e.code)
    if (this.heldKeys.size === 0) this.actions.spinUp()
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.isBlocked() || e.button !== 0) return
    if (!this.isOnWheel(e.clientX, e.clientY)) {
      this.actions.backgroundClick()
      return
    }
    this.pointerHeld = true
    this.actions.spinDown()
  }

  private readonly onPointerUp = (): void => {
    if (!this.pointerHeld) return
    this.pointerHeld = false
    this.actions.spinUp()
  }

  private readonly onPointerMove = (): void => {
    this.actions.pointerMoved()
    this.actions.showHelp()
  }

  private readonly releaseAll = (): void => {
    if (this.heldKeys.size > 0 || this.pointerHeld) {
      this.heldKeys.clear()
      this.pointerHeld = false
      this.actions.spinUp()
    }
  }
}
