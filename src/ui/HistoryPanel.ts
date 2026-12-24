import type { WinRecord } from '../core/types'

export class HistoryPanel {
  constructor(private readonly root: HTMLElement) {}

  get visible(): boolean {
    return this.root.classList.contains('visible')
  }

  toggle(): void {
    this.root.classList.toggle('visible')
  }

  hide(): void {
    this.root.classList.remove('visible')
  }

  render(history: WinRecord[]): void {
    this.root.textContent = ''
    const h = document.createElement('h2')
    h.textContent = 'Recent wins'
    this.root.appendChild(h)

    if (history.length === 0) {
      const p = document.createElement('p')
      p.textContent = 'No wins yet'
      this.root.appendChild(p)
      return
    }
    const table = document.createElement('table')
    table.innerHTML = '<thead><tr><th>Time</th><th>Prize</th></tr></thead>'
    const body = document.createElement('tbody')
    for (const w of history) {
      const tr = document.createElement('tr')
      const time = document.createElement('td')
      time.textContent = new Date(w.timeISO).toLocaleTimeString()
      const name = document.createElement('td')
      name.textContent = w.prizeName
      tr.append(time, name)
      body.appendChild(tr)
    }
    table.appendChild(body)
    this.root.appendChild(table)
  }
}
