import type { Prize, WinRecord } from './types'

/**
 * `history` is optional on input. `deserialize` always returns it (empty when
 * absent), so `deserialize(serialize(x))` equals `x` when `x` carries history.
 */
export interface Settings {
  prizes: Prize[]
  history?: WinRecord[]
}

export type ValidationResult =
  | { ok: true; value: Settings }
  | { ok: false; errors: Record<string, string> }

export interface StoredState {
  version: 1
  prizes: Prize[]
  history: WinRecord[]
}

export const MIN_PRIZES = 2
export const MAX_PRIZES = 100
export const MAX_NAME_LENGTH = 40
export const MIN_MULTIPLIER = 0.01
export const MAX_MULTIPLIER = 1000

const COLOR_RE = /^#[0-9a-fA-F]{6}$/

export const DEFAULT_PRIZES: Prize[] = [
  { id: 'default-1', name: 'Grand Prize 🏆', multiplier: 1 },
  { id: 'default-2', name: 'Prize 1 🎁', multiplier: 3 },
  { id: 'default-3', name: 'Prize 2 🎉', multiplier: 3 },
  { id: 'default-4', name: 'Prize 3 ⭐', multiplier: 3 },
]

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Returns an array of error messages for a single Prize (empty when valid). */
export function validatePrize(p: unknown): string[] {
  return Object.values(prizeFieldErrors(p))
}

function prizeFieldErrors(p: unknown): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!isRecord(p)) {
    errors.prize = 'Prize must be an object'
    return errors
  }
  if (typeof p.id !== 'string' || p.id.length === 0) {
    errors.id = 'Prize id must be a non-empty string'
  }
  if (typeof p.name !== 'string') {
    errors.name = 'Name is required'
  } else {
    const len = p.name.trim().length
    if (len === 0) errors.name = 'Name is required'
    else if (len > MAX_NAME_LENGTH) errors.name = `Name must be at most ${MAX_NAME_LENGTH} characters`
  }
  const m = p.multiplier
  if (typeof m !== 'number' || !Number.isFinite(m) || m < MIN_MULTIPLIER || m > MAX_MULTIPLIER) {
    errors.multiplier = `Chance must be a number between ${MIN_MULTIPLIER} and ${MAX_MULTIPLIER}`
  }
  if (p.color !== undefined && (typeof p.color !== 'string' || !COLOR_RE.test(p.color))) {
    errors.color = 'Colour must be in #rrggbb format'
  }
  return errors
}

function validateHistory(h: unknown): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!Array.isArray(h)) {
    errors.history = 'History must be a list'
    return errors
  }
  h.forEach((r, i) => {
    if (
      !isRecord(r) ||
      typeof r.prizeId !== 'string' ||
      typeof r.prizeName !== 'string' ||
      typeof r.timeISO !== 'string'
    ) {
      errors[`history[${i}]`] = 'Invalid history record'
    }
  })
  return errors
}

/**
 * Error keys: `prizes` for list-level problems, `prizes[i].<field>` for field
 * problems, `history` / `history[i]` for history problems.
 */
export function validateSettings(s: unknown): ValidationResult {
  const errors: Record<string, string> = {}
  if (!isRecord(s) || !Array.isArray(s.prizes)) {
    return { ok: false, errors: { prizes: 'Prizes must be a list' } }
  }
  const prizes = s.prizes as unknown[]
  if (prizes.length < MIN_PRIZES) errors.prizes = `At least ${MIN_PRIZES} prizes are required`
  else if (prizes.length > MAX_PRIZES) errors.prizes = `At most ${MAX_PRIZES} prizes are allowed`

  const seen = new Set<string>()
  prizes.forEach((p, i) => {
    for (const [field, msg] of Object.entries(prizeFieldErrors(p))) {
      errors[`prizes[${i}].${field}`] = msg
    }
    if (isRecord(p) && typeof p.id === 'string' && p.id.length > 0) {
      if (seen.has(p.id)) errors[`prizes[${i}].id`] = 'Prize ids must be unique'
      seen.add(p.id)
    }
  })

  if (s.history !== undefined) Object.assign(errors, validateHistory(s.history))

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const value: Settings = { prizes: prizes.map((p) => clonePrize(p as Prize)) }
  if (s.history !== undefined) {
    value.history = (s.history as WinRecord[]).map((r) => ({
      prizeId: r.prizeId,
      prizeName: r.prizeName,
      timeISO: r.timeISO,
    }))
  }
  return { ok: true, value }
}

function clonePrize(p: Prize): Prize {
  const out: Prize = { id: p.id, name: p.name, multiplier: p.multiplier }
  if (p.color !== undefined) out.color = p.color
  return out
}

export function serialize(s: Settings): string {
  const state: StoredState = {
    version: 1,
    prizes: s.prizes.map(clonePrize),
    history: s.history ?? [],
  }
  return JSON.stringify(state)
}

/** On success `value.history` is always present (empty when none stored). */
export function deserialize(json: string): ValidationResult {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { ok: false, errors: { json: 'Stored data is not valid JSON' } }
  }
  if (!isRecord(data) || data.version !== 1) {
    return { ok: false, errors: { version: 'Unsupported stored data version' } }
  }
  const result = validateSettings({ prizes: data.prizes, history: data.history ?? [] })
  if (!result.ok) return result
  return { ok: true, value: { prizes: result.value.prizes, history: result.value.history ?? [] } }
}
