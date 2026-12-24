import type { Prize, Segment } from './types'

function countsForScale(prizes: Prize[], mMin: number, k: number): number[] {
  return prizes.map((p) => Math.max(1, 1 + Math.round(k * Math.log2(p.multiplier / mMin))))
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

/**
 * Segment count per Prize id: 1 + round(k * log2(m / mMin)) with k = 1.
 * If the total exceeds maxTotal, k is reduced by bisection until it fits.
 */
export function segmentCounts(prizes: Prize[], maxTotal = 120): Map<string, number> {
  const result = new Map<string, number>()
  if (prizes.length === 0) return result
  const mMin = Math.min(...prizes.map((p) => p.multiplier))

  let counts = countsForScale(prizes, mMin, 1)
  if (sum(counts) > maxTotal) {
    // Total is non-decreasing in k. Find the largest k that fits.
    let lo = 0
    let hi = 1
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2
      if (sum(countsForScale(prizes, mMin, mid)) <= maxTotal) lo = mid
      else hi = mid
    }
    counts = countsForScale(prizes, mMin, lo)
  }
  prizes.forEach((p, i) => result.set(p.id, counts[i]))
  return result
}

/**
 * Ordered circular Segment list. Copies of each Prize are placed at evenly spaced
 * ideal positions with a per-Prize offset, then a bounded swap pass removes
 * cyclically adjacent copies of the same Prize.
 */
export function buildLayout(prizes: Prize[], maxTotal = 120): Segment[] {
  const counts = segmentCounts(prizes, maxTotal)
  const items: { pos: number; order: number; id: string }[] = []
  prizes.forEach((p, order) => {
    const c = counts.get(p.id) ?? 1
    const offset = (order + 0.5) / prizes.length / c
    for (let j = 0; j < c; j++) items.push({ pos: j / c + offset, order, id: p.id })
  })
  items.sort((a, b) => a.pos - b.pos || a.order - b.order)

  // Try rotations of the ideal order (the circle has no fixed start) and keep the first
  // arrangement with no adjacency and the spread bound met, else the best scored one.
  let best: string[] | null = null
  let bestScore = Infinity
  for (let r = 0; r < items.length; r++) {
    const rotated = items.slice(r).concat(items.slice(0, r)).map((x, rank) => ({ ...x, pos: rank }))
    const ids = arrange(rotated)
    const score = penalty(ids, counts)
    if (score < bestScore) {
      best = ids
      bestScore = score
    }
    if (score === 0) break
  }
  best = improve(best ?? [], counts, bestScore)
  return best.map((prizeId, index) => ({ prizeId, index }))
}

/** Hill-climb with pair swaps while the penalty falls. Only runs when the penalty is non-zero. */
function improve(ids: string[], counts: Map<string, number>, score: number): string[] {
  const out = ids.slice()
  const n = out.length
  let improved = score > 0
  while (improved) {
    improved = false
    for (let i = 0; i < n && score > 0; i++) {
      for (let j = i + 1; j < n && score > 0; j++) {
        if (out[i] === out[j]) continue
        ;[out[i], out[j]] = [out[j], out[i]]
        const sc = penalty(out, counts)
        if (sc < score) {
          score = sc
          improved = true
        } else {
          ;[out[i], out[j]] = [out[j], out[i]]
        }
      }
    }
  }
  return out
}

/** Number of adjacencies (heavily weighted) plus spread violations. */
function penalty(ids: string[], counts: Map<string, number>): number {
  const n = ids.length
  let adj = 0
  const idx = new Map<string, number[]>()
  ids.forEach((id, i) => {
    if (n > 1 && id === ids[(i + 1) % n]) adj++
    const l = idx.get(id) ?? []
    l.push(i)
    idx.set(id, l)
  })
  let gaps = 0
  for (const [id, l] of idx) {
    const c = counts.get(id) ?? l.length
    if (c < 2) continue
    for (let k = 0; k < l.length; k++) {
      const g = (l[(k + 1) % l.length] - l[k] + n) % n || n
      if (g > 2 * Math.ceil(n / c)) gaps++
    }
  }
  return adj * 1000 + gaps
}

function arrange(items: { pos: number; order: number; id: string }[]): string[] {
  const ids = items.map((x) => x.id)
  const n = ids.length
  if (n > 2) {
    const at = (i: number): string => ids[((i % n) + n) % n]
    // Number of same-Prize adjacent pairs touching position i or j (pairs counted once).
    const localConflicts = (i: number, j: number): number => {
      const pairs = new Set<number>()
      for (const p of [i, j]) {
        pairs.add(((p - 1) % n + n) % n) // pair (p-1, p), keyed by left index
        pairs.add(p % n) // pair (p, p+1)
      }
      let c = 0
      for (const l of pairs) if (at(l) === at(l + 1)) c++
      return c
    }

    const bound = n * n
    for (let iter = 0; iter < bound; iter++) {
      let conflict = -1
      for (let i = 0; i < n; i++) {
        if (ids[i] === ids[(i + 1) % n]) {
          conflict = i
          break
        }
      }
      if (conflict < 0) break

      const target = (conflict + 1) % n
      let swapped = false
      // Try the nearest positions first, alternating sides.
      for (let d = 1; d < n && !swapped; d++) {
        for (const sgn of [1, -1]) {
          const j = (((target + sgn * d) % n) + n) % n
          if (j === target || ids[j] === ids[target]) continue
          const before = localConflicts(target, j)
          ;[ids[target], ids[j]] = [ids[j], ids[target]]
          const after = localConflicts(target, j)
          if (after < before) {
            swapped = true
            break
          }
          ;[ids[target], ids[j]] = [ids[j], ids[target]]
        }
      }
      if (!swapped) break
    }
  }

  const hasConflict = ids.some((id, i) => id === ids[(i + 1) % n])
  return hasConflict && n > 2 ? greedyArrange(items, ids) ?? ids : ids
}

/**
 * Fallback when swaps could not remove all adjacencies. Fills slots in order, taking the
 * Prize whose next ideal position is earliest, but only among choices that leave the
 * remaining slots fillable without adjacency (cyclically). Returns null if impossible.
 */
function greedyArrange(items: { pos: number; id: string }[], ideal: string[]): string[] | null {
  const n = ideal.length
  const queues = new Map<string, number[]>()
  for (const it of items) {
    const q = queues.get(it.id) ?? []
    q.push(it.pos)
    queues.set(it.id, q)
  }
  const remaining = new Map<string, number>()
  const placed = new Map<string, number>()
  for (const [id, q] of queues) {
    remaining.set(id, q.length)
    placed.set(id, 0)
  }
  const out: string[] = []
  let first = ''
  for (let s = 0; s < n; s++) {
    const prev = out[s - 1]
    const left = n - s - 1 // slots left after this one
    let best: string | null = null
    let bestPos = Infinity
    for (const [id, q] of queues) {
      const rem = remaining.get(id) ?? 0
      if (rem === 0 || id === prev) continue
      if (s === n - 1 && id === first) continue
      const f = s === 0 ? id : first
      // Check capacity of every Prize for the remaining slots if id is placed here.
      let ok = true
      for (const [y, ry] of remaining) {
        const r = y === id ? ry - 1 : ry
        if (r === 0) continue
        if (left === 0) {
          ok = false
          break
        }
        const removed = left === 1 ? (y === id || y === f ? 1 : 0) : (y === id ? 1 : 0) + (y === f ? 1 : 0)
        const m = left - removed
        if (r > Math.ceil(m / 2)) {
          ok = false
          break
        }
      }
      if (!ok) continue
      const pos = q[placed.get(id) ?? 0]
      if (pos < bestPos) {
        bestPos = pos
        best = id
      }
    }
    if (best === null) return null
    if (s === 0) first = best
    out.push(best)
    remaining.set(best, (remaining.get(best) ?? 0) - 1)
    placed.set(best, (placed.get(best) ?? 0) + 1)
  }
  return out
}
