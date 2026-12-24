import { DEFAULT_PRIZES, validateSettings } from '../core/settings'
import type { Prize } from '../core/types'
import { resolveColors } from '../core/colors'

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now()}-${Math.random().toString(16).slice(2)}`

interface Row {
  id: string
  name: string
  color: string | undefined
  multiplier: string
}

function toHex(color: string): string {
  // Convert any CSS colour (e.g. generated hsl) to #rrggbb for the colour input.
  const c = document.createElement('canvas').getContext('2d')
  if (!c) return '#888888'
  c.fillStyle = '#888888'
  c.fillStyle = color
  const v = c.fillStyle
  if (v.startsWith('#')) return v
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v)
  if (!m) return '#888888'
  return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')
}

export class SettingsDialog {
  private rows: Row[] = []
  private errors: Record<string, string> = {}

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly onSave: (prizes: Prize[]) => void,
  ) {
    dialog.addEventListener('close', () => {
      this.errors = {}
    })
  }

  get isOpen(): boolean {
    return this.dialog.open
  }

  open(prizes: Prize[]): void {
    if (this.dialog.open) return
    this.rows = prizes.map(toRow)
    this.errors = {}
    this.render()
    this.dialog.showModal()
  }

  close(): void {
    if (this.dialog.open) this.dialog.close()
  }

  private collect(): Prize[] {
    this.readInputs()
    return this.rows.map((r) => {
      const p: Prize = { id: r.id, name: r.name, multiplier: r.multiplier.trim() === '' ? NaN : Number(r.multiplier) }
      if (r.color) p.color = r.color
      return p
    })
  }

  /** Copy the current input values into `rows` so re-rendering does not lose edits. */
  private readInputs(): void {
    this.dialog.querySelectorAll<HTMLElement>('.prize-row').forEach((el, i) => {
      const row = this.rows[i]
      if (!row) return
      row.name = (el.querySelector('[data-f=name]') as HTMLInputElement).value
      row.multiplier = (el.querySelector('[data-f=mult]') as HTMLInputElement).value
      const auto = (el.querySelector('[data-f=auto]') as HTMLInputElement).checked
      const colour = (el.querySelector('[data-f=color]') as HTMLInputElement).value
      row.color = auto ? undefined : colour
    })
  }

  private render(): void {
    const d = this.dialog
    d.textContent = ''
    const h = document.createElement('h2')
    h.textContent = 'Settings'
    d.appendChild(h)

    const generated = resolveColors(this.rows.map((r) => ({ id: r.id, name: r.name, color: r.color, multiplier: 1 })))
    const list = document.createElement('div')
    this.rows.forEach((r, i) => {
      const el = document.createElement('div')
      el.className = 'prize-row'
      const shownColor = r.color ?? toHex(generated.get(r.id) ?? '#888888')
      el.innerHTML = `
        <div class="field"><input type="text" data-f="name" placeholder="Prize name" maxlength="200" aria-label="Prize name">
          <div class="error" data-e="name"></div></div>
        <div class="colour"><input type="color" data-f="color" aria-label="Colour">
          <label><input type="checkbox" data-f="auto"> Auto</label></div>
        <div class="field"><input type="number" data-f="mult" step="any" aria-label="Chance multiplier" title="Chance multiplier">
          <div class="error" data-e="mult"></div></div>
        <div class="row-buttons">
          <button type="button" class="secondary" data-a="up" title="Move up">↑</button>
          <button type="button" class="secondary" data-a="down" title="Move down">↓</button>
          <button type="button" class="danger" data-a="del" title="Remove">✕</button>
        </div>`
      ;(el.querySelector('[data-f=name]') as HTMLInputElement).value = r.name
      ;(el.querySelector('[data-f=mult]') as HTMLInputElement).value = r.multiplier
      const color = el.querySelector('[data-f=color]') as HTMLInputElement
      const auto = el.querySelector('[data-f=auto]') as HTMLInputElement
      color.value = shownColor
      auto.checked = r.color === undefined
      color.disabled = auto.checked
      auto.addEventListener('change', () => {
        color.disabled = auto.checked
      })
      ;(el.querySelector('[data-e=name]') as HTMLElement).textContent = this.errors[`prizes[${i}].name`] ?? ''
      ;(el.querySelector('[data-e=mult]') as HTMLElement).textContent = this.errors[`prizes[${i}].multiplier`] ?? ''
      el.addEventListener('click', (e) => {
        const a = (e.target as HTMLElement).closest('button')?.dataset.a
        if (!a) return
        this.readInputs()
        if (a === 'del') this.rows.splice(i, 1)
        else if (a === 'up' && i > 0) [this.rows[i - 1], this.rows[i]] = [this.rows[i], this.rows[i - 1]]
        else if (a === 'down' && i < this.rows.length - 1) [this.rows[i + 1], this.rows[i]] = [this.rows[i], this.rows[i + 1]]
        this.errors = {}
        this.render()
      })
      list.appendChild(el)
    })
    d.appendChild(list)

    const general = document.createElement('div')
    general.className = 'error'
    general.textContent = this.errors['prizes'] ?? ''
    d.appendChild(general)

    const buttons = document.createElement('div')
    buttons.className = 'dialog-buttons'
    buttons.innerHTML = `
      <button type="button" class="secondary" data-b="add">Add prize</button>
      <button type="button" class="secondary" data-b="defaults">Restore defaults</button>
      <span class="spacer"></span>
      <button type="button" class="secondary" data-b="cancel">Cancel</button>
      <button type="button" data-b="save">Save</button>`
    buttons.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button')?.dataset.b
      if (b === 'add') {
        this.readInputs()
        this.rows.push({ id: newId(), name: '', color: undefined, multiplier: '1' })
        this.errors = {}
        this.render()
        const inputs = this.dialog.querySelectorAll<HTMLInputElement>('[data-f=name]')
        inputs[inputs.length - 1]?.focus()
      } else if (b === 'defaults') {
        this.rows = DEFAULT_PRIZES.map(toRow)
        this.errors = {}
        this.render()
      } else if (b === 'cancel') {
        this.close()
      } else if (b === 'save') {
        this.save()
      }
    })
    d.appendChild(buttons)
  }

  private save(): void {
    const prizes = this.collect()
    const result = validateSettings({ prizes })
    if (!result.ok) {
      this.errors = result.errors
      this.render()
      return
    }
    // Trim names on save.
    this.onSave(prizes.map((p) => ({ ...p, name: p.name.trim() })))
    this.close()
  }
}

function toRow(p: Prize): Row {
  return { id: p.id, name: p.name, color: p.color, multiplier: String(p.multiplier) }
}
