export interface HelpActions {
  spin(): void
  toggleHistory(): void
  openSettings(): void
  toggleSound(): void
  toggleFullscreen(): void
}

export const HELP_HIDE_MS = 3000

/** Fading help panel with clickable buttons. Also hides the mouse cursor after inactivity. */
export class HelpOverlay {
  private hideTimer: number | undefined
  private cursorTimer: number | undefined

  constructor(private readonly root: HTMLElement, actions: HelpActions) {
    root.innerHTML = `
      <div class="help-panel">
        <div class="help-buttons">
          <button data-act="spin" title="Also Enter, joystick fire, or click the wheel. Hold to spin harder."><span class="label">Spin</span><kbd>Space</kbd></button>
          <button data-act="history" class="secondary"><span class="label">History</span><kbd>H</kbd></button>
          <button data-act="settings" class="secondary"><span class="label">Settings</span><kbd>S</kbd></button>
          <button data-act="sound" class="secondary"><span class="label">Sound: off</span><kbd>U</kbd></button>
          <button data-act="fullscreen" class="secondary"><span class="label">Full screen</span><kbd>F</kbd></button>
        </div>
      </div>`
    root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button')
      if (!btn) return
      btn.blur()
      this.show() // keep the help up a little longer after using a button
      const act = btn.dataset.act
      if (act === 'spin') actions.spin()
      else if (act === 'history') actions.toggleHistory()
      else if (act === 'settings') actions.openSettings()
      else if (act === 'sound') actions.toggleSound()
      else if (act === 'fullscreen') actions.toggleFullscreen()
    })
  }

  setFullscreenLabel(on: boolean): void {
    const b = this.root.querySelector<HTMLElement>('[data-act=fullscreen] .label')
    if (b) b.textContent = on ? 'Exit full screen' : 'Full screen'
  }

  setSoundLabel(on: boolean): void {
    const b = this.root.querySelector<HTMLElement>('[data-act=sound] .label')
    if (b) b.textContent = `Sound: ${on ? 'on' : 'off'}`
  }

  /** Fade in and restart the 4 second idle timer. */
  show(): void {
    this.root.classList.add('visible')
    window.clearTimeout(this.hideTimer)
    this.hideTimer = window.setTimeout(() => this.hide(), HELP_HIDE_MS)
  }

  hide(): void {
    window.clearTimeout(this.hideTimer)
    this.root.classList.remove('visible')
  }

  /** For mouse and touch use: a tap on the background shows the help (it times out) or hides it. */
  toggle(): void {
    if (this.visible) this.hide()
    else this.show()
  }

  get visible(): boolean {
    return this.root.classList.contains('visible')
  }

  /** Call on mouse movement: shows the cursor, hides it again after 4 s without movement. */
  pointerActivity(): void {
    document.body.classList.remove('hide-cursor')
    window.clearTimeout(this.cursorTimer)
    this.cursorTimer = window.setTimeout(() => document.body.classList.add('hide-cursor'), HELP_HIDE_MS)
  }
}
