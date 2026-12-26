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
  private pinned = false
  private cursorTimer: number | undefined

  constructor(private readonly root: HTMLElement, actions: HelpActions) {
    root.innerHTML = `
      <div class="help-panel">
        <div class="help-keys">
          <span><kbd>Space</kbd> <kbd>Enter</kbd> fire / click wheel: spin (hold to spin harder)</span>
          <span><kbd>H</kbd> history</span>
          <span><kbd>S</kbd> settings</span>
          <span><kbd>U</kbd> sound</span>
          <span><kbd>F</kbd> full screen</span>
        </div>
        <div class="help-buttons">
          <button data-act="spin">Spin</button>
          <button data-act="history" class="secondary">History</button>
          <button data-act="settings" class="secondary">Settings</button>
          <button data-act="sound" class="secondary">Sound: off</button>
          <button data-act="fullscreen" class="secondary">Full screen</button>
        </div>
      </div>`
    root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button')
      if (!btn) return
      btn.blur()
      const act = btn.dataset.act
      if (act === 'spin') actions.spin()
      else if (act === 'history') actions.toggleHistory()
      else if (act === 'settings') actions.openSettings()
      else if (act === 'sound') actions.toggleSound()
      else if (act === 'fullscreen') actions.toggleFullscreen()
    })
  }

  setFullscreenLabel(on: boolean): void {
    const b = this.root.querySelector<HTMLButtonElement>('[data-act=fullscreen]')
    if (b) b.textContent = on ? 'Exit full screen' : 'Full screen'
  }

  setSoundLabel(on: boolean): void {
    const b = this.root.querySelector<HTMLButtonElement>('[data-act=sound]')
    if (b) b.textContent = `Sound: ${on ? 'on' : 'off'}`
  }

  /** Fade in and restart the 4 second idle timer. */
  show(): void {
    this.root.classList.add('visible')
    if (this.pinned) return
    window.clearTimeout(this.hideTimer)
    this.hideTimer = window.setTimeout(() => this.hide(), HELP_HIDE_MS)
  }

  hide(): void {
    this.pinned = false
    window.clearTimeout(this.hideTimer)
    this.root.classList.remove('visible')
  }

  /**
   * For mouse and touch use: a tap on the background shows the help and keeps it up,
   * a tap while it is fading pins it, and a tap while it is pinned hides it.
   */
  togglePinned(): void {
    if (this.pinned) {
      this.hide()
      return
    }
    this.pinned = true
    window.clearTimeout(this.hideTimer)
    this.root.classList.add('visible')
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
