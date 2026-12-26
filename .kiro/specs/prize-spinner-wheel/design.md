# Design Document

## Overview

The Prize Spinner is a single-page TypeScript application rendered on an HTML5 Canvas. Vite builds it to static files with `base: './'`, so the same `dist/` folder works on GitHub Pages and inside a Tauri v2 shell. There is no backend and no runtime network use.

Key decisions:

- **Pure core, thin shell.** Layout generation, colour assignment, spin planning, wheel angle maths, the phase state machine, history and settings validation are pure functions or small classes with no DOM access. They carry the property-based tests. Canvas drawing, DOM overlays and input adapters are thin and are tested with examples.
- **Deterministic spin plan.** When a spin is released, a `SpinPlan` is computed once (peak speed, coast duration, final angle). The animation samples the plan by time. This makes the motion monotonic and the winner known and testable.
- **Equal-angle Segments.** Prize weighting is expressed only by Segment count (Requirement 3). Win probability is proportional to Segment count because the final angle is effectively uniform.
- **Settings persistence in `localStorage`.** This works in browsers and the Tauri webview.
- **Libraries.** Vite, TypeScript, Vitest, fast-check (property tests, at least 100 runs each), `@tauri-apps/cli` for packaging. No runtime dependencies.

## Architecture

```mermaid
flowchart TD
  subgraph Input
    KB[Keyboard] --> IR[InputRouter]
    MS[Mouse] --> IR
    GP[Gamepad poller] --> IR
    UI[Help overlay buttons] --> IR
  end
  IR -->|spinDown / spinUp / toggleHistory / openSettings| SM[SpinnerController]
  SM --> PH[Phase state machine]
  SM --> SP[spinPlan]
  SM --> WH[wheelMath]
  SM --> HS[HistoryStore]
  SM --> CF[Confetti]
  CFG[SettingsStore] --> LAY[layout + colours]
  LAY --> SM
  SM --> R[CanvasRenderer]
  SM --> OV[Overlays: Help, History, Settings dialog]
  R --> Canvas
```

Frame loop: `requestAnimationFrame` calls `controller.update(dt)` then `renderer.draw(state)`. `dt` is clamped to 0.1 s so a stalled tab does not skip phases.

### Phase state machine

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> SpinUp: spinDown
  SpinUp --> Coast: spinUp or hold reaches 5 s
  Coast --> Reveal: speed reaches 0
  Reveal --> ZoomOut: 10 s elapsed
  ZoomOut --> Cooldown: zoom complete
  Cooldown --> Idle: 10 s elapsed
```

`spinDown` in any phase other than Idle is ignored. While the Settings Dialog is open, `InputRouter` drops spin and history actions.

## Components and Interfaces

Source layout: `src/core/` (pure), `src/ui/` (DOM and canvas), `src/input/`, `src/main.ts`, `src-tauri/`, `.github/workflows/pages.yml`.

### `core/types.ts`

```ts
export interface Prize { id: string; name: string; color?: string; multiplier: number }
export interface Segment { prizeId: string; index: number }
export type Phase = 'Idle' | 'SpinUp' | 'Coast' | 'Reveal' | 'ZoomOut' | 'Cooldown'
export interface WinRecord { prizeId: string; prizeName: string; timeISO: string }
```

### `core/layout.ts`

```ts
export function segmentCounts(prizes: Prize[], maxTotal = 120): Map<string, number>
export function buildLayout(prizes: Prize[], maxTotal = 120): Segment[]
```

- `segmentCounts`: `count = 1 + round(k * log2(m / mMin))` with `k = 1`. If the sum exceeds `maxTotal`, reduce `k` by bisection (down to 0, which gives 1 each) until it fits.
- `buildLayout`: for each Prize with count `c` and total `n`, place copy `j` at ideal position `(j + o) / c` where `o` is a per-Prize offset `(prizeIndex + 0.5) / prizeCount / c`. Sort all copies by position (ties by Prize order). Then run a repair pass: while a cyclic adjacent pair has the same Prize, swap one of them with the nearest non-conflicting Segment. The pass is bounded and is guaranteed to succeed when `maxCount <= n / 2`. Otherwise it stops after the bound and the best effort result is used.

### `core/colors.ts`

```ts
export function resolveColors(prizes: Prize[]): Map<string, string>
export function contrastText(bg: string): '#000000' | '#ffffff'
```

User colours are kept as given. Prizes without a colour get `hsl(h, 70%, 50%)` with `h = (i * 137.508) mod 360` where `i` is the index of the Prize among all Prizes, so editing other Prizes does not change a colour while order is stable. A generated hue that equals a user colour's hue within 3 degrees is advanced by 3 degrees steps until unique. `contrastText` uses WCAG relative luminance.

### `core/wheelMath.ts`

Angles are radians. The Pointer is at angle 0 (3 o'clock). Wheel rotation `theta` rotates Segments clockwise on screen. Segment `i` covers `[i*w, (i+1)*w)` in wheel coordinates, `w = 2π/n`.

```ts
export function segmentAtPointer(theta: number, n: number): number
export function pointerOffsetInSegment(theta: number, n: number): number // 0..1
export function snapInsideSegment(theta: number, n: number, margin = 0.05): number
```

The wheel-coordinate angle under the Pointer is `(-theta) mod 2π`. `snapInsideSegment` moves `theta` the minimum distance so that the offset is within `[margin, 1 - margin]`.

### `core/spinPlan.ts`

```ts
export interface SpinPlan {
  holdSec: number; peakSpeed: number; coastSec: number
  startTheta: number; coastDistance: number; finalTheta: number
}
export function clampHold(rawSec: number): number          // clamp to [0.3, 5]
export function peakSpeedFor(holdSec: number): number      // 4 + 6 * hold / 5
export function coastRangeFor(holdSec: number): [number, number]
export function makePlan(rawHold: number, thetaAtRelease: number, n: number, rng: () => number): SpinPlan
export function coastTheta(plan: SpinPlan, t: number): number
export function coastSpeed(plan: SpinPlan, t: number): number
```

- `coastRangeFor(h)`: `u = (h - 0.3) / 4.7`, `lo = 10 + 5u`, `hi = 15 + 10u`. This gives `[10, 15]` at 0.3 s and `[15, 25]` at 5 s. The Coast duration is `lo + rng() * (hi - lo)`, so it is always in `[10, 25]` and longer on average with a longer hold.
- Speed profile: `v(t) = peak * (1 - t/T)^2`. Distance is `peak * T / 3`. `coastTheta(t) = start + D * (1 - (1 - t/T)^3)`.
- The raw final angle `start + D` is passed through `snapInsideSegment`. The coast distance is then rescaled to `D' = finalTheta - start`, so the curve stays monotonic and ends at the snapped angle with zero speed.
- During SpinUp the speed rises from the current speed toward `peakSpeedFor(hold)` using an ease-in over the held time. The speed at release is the speed at which Coast starts, and `peak` for Coast is that release speed.

### `core/phase.ts`

```ts
export class SpinnerState {
  phase: Phase; theta: number; speed: number
  press(now: number): void; release(now: number): void; update(dt: number, rng: () => number): StateEvents
}
```

`update` advances timers and returns events such as `{ revealStarted: winnerIndex }`. Timers: Reveal 10 s, ZoomOut 1.5 s, Cooldown 10 s, idle ramp 3 s (speed = `0.1 * smoothstep(t / 3)`).

### `core/history.ts`

```ts
export function addWin(history: WinRecord[], win: WinRecord, max = 10): WinRecord[]
```

Returns a new list with the newest first, truncated to `max`.

### `core/settings.ts`

```ts
export interface Settings { prizes: Prize[] }
export type ValidationResult = { ok: true; value: Settings } | { ok: false; errors: Record<string, string> }
export function validatePrize(p: unknown): string[]
export function validateSettings(s: unknown): ValidationResult
export function serialize(s: Settings): string
export function deserialize(json: string): ValidationResult
export const DEFAULT_PRIZES: Prize[]
```

Validation rules: name 1 to 40 characters after trim, multiplier a finite number in `[0.01, 1000]`, colour absent or `#rrggbb`, at least 2 Prizes, unique ids, and at most 100 Prizes (so the 120 Segment cap always leaves room for one Segment per Prize).

### `ui/` and `input/`

- `CanvasRenderer`: draws Segments, labels (font fitted to Segment), Active Segment brightening (+25% lightness and a soft glow), the Pointer, zoom transform (scale and translate toward the winning Segment during Reveal and ZoomOut), and Confetti. Handles `devicePixelRatio` and resize.
- `Confetti`: particle pool of about 250 with gravity, drift and rotation. Spawns during Reveal only.
- `HelpOverlay`: DOM overlay with CSS opacity transition. A 4 s idle timer fades it out and hides the cursor.
- `HistoryPanel`: DOM table, toggled by the History Button, closed by Escape.
- `SettingsDialog`: native `<dialog>` with a list editor, inline error text, restore defaults, Save and Cancel.
- `InputRouter`: maps `keydown` (ignoring `event.repeat`) and `keyup` for `Space` and `Enter` to spin press and release, `KeyH` to History, `KeyS` (with no Ctrl, Alt or Meta modifier) to Settings, other keys to Help. Key events whose target is an `input`, `textarea` or `select` element, or that arrive while the Settings Dialog is open, are not treated as shortcuts. Mouse `pointerdown` on the canvas is spin press and `pointerup` or `pointercancel` is release. `GamepadPoller` polls `navigator.getGamepads()` each frame and edge-detects button 0 (spin); any other button shows Help. The joystick has no History control; the History Table is opened with H or the Help Overlay button.

### Packaging

- `vite.config.ts`: `base: './'`.
- `src-tauri/tauri.conf.json`: `frontendDist: "../dist"`, one window with `fullscreen: true`.
- `.github/workflows/pages.yml`: build with Node, upload `dist/`, deploy with `actions/deploy-pages`.

## Data Models

```ts
interface StoredState { version: 1; prizes: Prize[]; history: WinRecord[] }
```

Stored under the key `welcome-spinner/v1`. Prize ids are generated with `crypto.randomUUID()`. Colours are `#rrggbb` strings or absent.

## Error Handling

- Invalid or unparseable stored data: fall back to `DEFAULT_PRIZES` and an empty history (Requirement 10.2).
- `localStorage` write failure (quota, privacy mode): keep in-memory state and show a dismissible warning banner (Requirement 10.3).
- Settings form errors are shown inline and block Save (Requirements 1.6 to 1.8).
- No gamepad API or no gamepad connected: the poller does nothing.
- `layout` repair that cannot meet the adjacency rule (when `maxCount > n / 2`) returns the best effort order; it does not throw.
- Frame time spikes are clamped so phases are never skipped.

## Testing Strategy

**Property-based tests** (Vitest with fast-check, at least 100 runs each) cover the pure core: layout, colours, wheel maths, spin plan, state machine, history and settings serialization. Each test is tagged `Feature: prize-spinner-wheel, Property N: <title>`.

**Example tests** cover specific cases: default prize set, validation messages, the Phase sequence with fixed timers, input mapping (including key repeat), gamepad button edges, help overlay timers (fake timers), storage failure fallback, and history panel content.

**Smoke and integration checks**: `vite build` output has only relative asset URLs; no network requests after load; `tauri.conf.json` fields; the Pages workflow file exists. Rendering (glow, zoom, confetti, label fit, pointer) is verified by manual visual review and a small canvas snapshot check for the pointer and Active Segment. It is not property tested.

## Correctness Properties

*A property is a statement that must hold for all valid inputs. Each property below is implemented by one fast-check test with at least 100 runs.*

### Property 1: Settings validation accepts exactly the valid settings

*For any* candidate settings value, `validateSettings` returns ok if and only if there are 2 to 100 Prizes, every name is 1 to 40 characters after trimming, every multiplier is a finite number in [0.01, 1000], and every colour is absent or `#rrggbb`. Otherwise it returns an error entry for each offending field.

**Validates: Requirements 1.6, 1.7, 1.8, 1.13**

### Property 2: Colour resolution preserves user colours and is unique

*For any* valid Prize list, `resolveColors` returns a colour for every Prize, returns each user-set colour unchanged, and gives pairwise distinct colours to all Prizes that have no user-set colour.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 3: Generated colours are stable under edits to other Prizes

*For any* Prize list and any edit to the name or multiplier of one Prize, the generated colour of every Prize without a user-set colour is unchanged.

**Validates: Requirements 2.4**

### Property 4: Label text has the best contrast

*For any* `#rrggbb` colour, the colour returned by `contrastText` has a WCAG contrast ratio against that colour greater than or equal to that of the other choice.

**Validates: Requirements 2.5**

### Property 5: Segment counts follow the logarithmic rule and are monotonic

*For any* valid Prize list whose uncapped total is at most 120, every Prize has a count of at least 1, each count equals `1 + round(log2(m / mMin))`, equal multipliers give equal counts, and a larger multiplier never gives a smaller count.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

### Property 6: Layout total is capped and matches counts

*For any* valid Prize list, `buildLayout` returns at most 120 Segments, every Prize appears at least once, the number of Segments of each Prize equals its `segmentCounts` value, and counts remain monotonic in the multiplier after capping.

**Validates: Requirements 3.1, 3.4, 3.5**

### Property 7: No adjacent Segments of the same Prize when feasible

*For any* valid Prize list whose largest Segment count is at most half the total, no two cyclically adjacent Segments in the layout belong to the same Prize, including the last and first Segments.

**Validates: Requirements 3.7**

### Property 8: Segments of each Prize are evenly spread

*For any* valid Prize list and any Prize with count `c >= 2` in a layout of `n` Segments, the cyclic gap between consecutive Segments of that Prize is at most `2 * ceil(n / c)`.

**Validates: Requirements 3.6**

### Property 9: Winning probability equals the multiplier share

*For any* valid Prize list, the winning Segment is drawn with weight `multiplier / segmentCount` per Segment of each Prize, so the probability of a Prize winning equals its multiplier divided by the sum of all multipliers. The planned final angle always places the Pointer inside the chosen Segment.

**Validates: Requirements 3.8, 6.5**

### Property 10: Hold clamping and peak speed

*For any* raw hold time of at least 0, `clampHold` returns a value in [0.3, 5], and `peakSpeedFor(clampHold(h))` equals `4 + 6 * clampHold(h) / 5` and lies in [4.36, 10], non-decreasing in `h`.

**Validates: Requirements 5.3, 5.10**

### Property 11: Spin presses are ignored while spinning

*For any* sequence of events applied to `SpinnerState`, a `press` received while the Phase is SpinUp or Coast changes neither the Phase nor the Wheel angle and speed.

**Validates: Requirements 5.6**

### Property 12: Spin-up speed never decreases

*For any* sequence of positive time steps while the Phase is SpinUp, the Wheel speed is non-decreasing and never exceeds the peak speed for the current Hold Duration.

**Validates: Requirements 5.2**

### Property 13: Coast duration is within the hold-dependent range

*For any* raw hold time and any `rng` output in [0, 1), the plan's `coastSec` lies in `coastRangeFor(hold)`, which is within [10, 25], and both bounds of `coastRangeFor` are non-decreasing in the hold time.

**Validates: Requirements 6.2, 6.3**

### Property 14: Coast motion is monotonic and ends at rest on the final angle

*For any* plan, `coastSpeed` is non-increasing over `[0, coastSec]`, `coastTheta` is non-decreasing, `coastSpeed(coastSec)` is 0, and `coastTheta(coastSec)` equals `finalTheta`.

**Validates: Requirements 6.1, 6.4**

### Property 15: Snapping keeps the Pointer inside the Segment and is idempotent

*For any* angle `theta` and Segment count `n`, `snapInsideSegment` returns an angle whose Segment offset is in [0.05, 0.95], returns the same Segment as the input unless the input offset was within 0.05 of a boundary, leaves `theta` unchanged when it is already inside that range, and applying it twice equals applying it once.

**Validates: Requirements 6.6**

### Property 16: The winner is the Segment under the Pointer at the final angle

*For any* plan produced by `makePlan` and any layout size `n`, the winner reported when the Coast ends equals `segmentAtPointer(plan.finalTheta, n)`.

**Validates: Requirements 6.5**

### Property 17: Idle ramp is smooth and bounded

*For any* times `t1 <= t2` in the ramp, the idle speed at `t2` is greater than or equal to that at `t1`, both lie in [0, 0.1], and the speed at 3 seconds equals 0.1.

**Validates: Requirements 7.7**

### Property 18: History keeps the newest ten, newest first

*For any* history list and sequence of added wins, the result has at most 10 entries, equals the reverse of the last 10 added wins, and its length is the minimum of 10 and the number of wins added.

**Validates: Requirements 8.2, 8.3**

### Property 19: Settings and history round trip

*For any* valid Prize list and history list, `deserialize(serialize(x))` returns a value equal to `x`.

**Validates: Requirements 8.4, 10.4**

### Property 20: Invalid stored data falls back to defaults

*For any* string that is not valid JSON, or is JSON that fails validation, loading from the Settings Store returns `DEFAULT_PRIZES` and an empty history and does not throw.

**Validates: Requirements 10.2**

## Test Mapping for Non-Property Criteria

| Requirements | Test type |
| --- | --- |
| 1.1 to 1.5, 1.9 to 1.12, 1.14 | Example tests on `SettingsDialog` and `InputRouter` |
| 4.3, 5.1, 5.4, 5.5, 6.4, 7.3 to 7.6, 7.8 | Example tests on `SpinnerState` with fixed timers |
| 5.7 to 5.9, 9.1 to 9.8, 8.1, 8.5, 8.6 | Example tests with fake timers and synthetic events |
| 10.1, 10.3 | Example and edge-case tests with a mocked `localStorage` |
| 4.1, 4.2, 4.4 to 4.6, 7.1, 7.2 | Manual visual review and canvas snapshot check |
| 11.1 to 11.5 | Smoke checks on build output and config files |
