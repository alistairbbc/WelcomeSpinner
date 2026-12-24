import type { WinRecord } from './types'

/** Returns a new list with `win` first (newest first), truncated to `max` entries. */
export function addWin(history: WinRecord[], win: WinRecord, max = 10): WinRecord[] {
  return [win, ...history].slice(0, Math.max(0, max))
}
