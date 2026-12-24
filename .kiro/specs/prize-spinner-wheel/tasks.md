# Implementation Plan: Prize Spinner Wheel

## Overview

Implementation is in TypeScript with Vite, Vitest and fast-check. The pure core is built and tested first, then the canvas, overlays and input, then packaging for GitHub Pages and Tauri.

## Tasks

- [x] 1. Scaffold the project
  - [x] 1.1 Create the Vite and TypeScript project with Vitest and fast-check
    - Add `package.json`, `tsconfig.json`, `index.html`, `src/main.ts`, and `vite.config.ts` with `base: './'`
    - Add npm scripts for `dev`, `build` and `test` (single run)
    - _Requirements: 11.1, 11.2_
  - [x] 1.2 Define shared types in `src/core/types.ts`
    - `Prize`, `Segment`, `Phase`, `WinRecord`
    - _Requirements: 1.4, 3.1_

- [x] 2. Implement settings, validation and persistence
  - [x] 2.1 Implement `core/settings.ts` with `DEFAULT_PRIZES`, `validatePrize`, `validateSettings`, `serialize` and `deserialize`
    - Enforce name, multiplier, colour, 2 to 100 Prize rules
    - Include at least 6 default Prizes
    - _Requirements: 1.5, 1.6, 1.7, 1.8, 1.11, 1.13, 10.4_
  - [ ]* 2.2 Write property test for settings validation
    - **Property 1: Settings validation accepts exactly the valid settings**
    - **Validates: Requirements 1.6, 1.7, 1.8, 1.13**
  - [ ]* 2.3 Write property test for settings and history round trip
    - **Property 19: Settings and history round trip**
    - **Validates: Requirements 8.4, 10.4**
  - [x] 2.4 Implement `SettingsStore` wrapper over `localStorage`
    - Load with fallback to defaults on parse or validation failure
    - Catch write failures and report them through a callback
    - _Requirements: 1.9, 10.1, 10.2, 10.3_
  - [ ]* 2.5 Write property test for invalid stored data
    - **Property 20: Invalid stored data falls back to defaults**
    - **Validates: Requirements 10.2**
  - [ ]* 2.6 Write example test for storage write failure
    - Mock `localStorage.setItem` to throw and assert the warning callback fires
    - _Requirements: 10.3_

- [x] 3. Implement colours
  - [x] 3.1 Implement `core/colors.ts` with `resolveColors` and `contrastText`
    - Golden-angle hues, collision avoidance against user colours, WCAG luminance contrast
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [ ]* 3.2 Write property test for colour resolution
    - **Property 2: Colour resolution preserves user colours and is unique**
    - **Validates: Requirements 2.1, 2.2, 2.3**
  - [ ]* 3.3 Write property test for colour stability
    - **Property 3: Generated colours are stable under edits to other Prizes**
    - **Validates: Requirements 2.4**
  - [ ]* 3.4 Write property test for label contrast
    - **Property 4: Label text has the best contrast**
    - **Validates: Requirements 2.5**

- [x] 4. Implement the Segment layout
  - [x] 4.1 Implement `segmentCounts` and `buildLayout` in `core/layout.ts`
    - Logarithmic counts, cap of 120 by bisection on the scale factor, even placement, adjacency repair pass
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - [ ]* 4.2 Write property test for segment counts
    - **Property 5: Segment counts follow the logarithmic rule and are monotonic**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
  - [ ]* 4.3 Write property test for capped layout
    - **Property 6: Layout total is capped and matches counts**
    - **Validates: Requirements 3.1, 3.4, 3.5**
  - [ ]* 4.4 Write property test for adjacency
    - **Property 7: No adjacent Segments of the same Prize when feasible**
    - **Validates: Requirements 3.7**
  - [ ]* 4.5 Write property test for even spread
    - **Property 8: Segments of each Prize are evenly spread**
    - **Validates: Requirements 3.6**

- [x] 5. Checkpoint: run tests for settings, colours and layout
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement wheel maths and spin planning
  - [x] 6.1 Implement `core/wheelMath.ts`
    - `segmentAtPointer`, `pointerOffsetInSegment`, `snapInsideSegment`
    - _Requirements: 3.8, 4.4, 6.5, 6.6_
  - [ ]* 6.2 Write property test for equal angular measure
    - **Property 9: Winning probability is proportional to Segment count**
    - **Validates: Requirements 3.8**
  - [ ]* 6.3 Write property test for snapping
    - **Property 15: Snapping keeps the Pointer inside the Segment and is idempotent**
    - **Validates: Requirements 6.6**
  - [x] 6.4 Implement `core/spinPlan.ts`
    - `clampHold`, `peakSpeedFor`, `coastRangeFor`, `makePlan`, `coastTheta`, `coastSpeed`
    - _Requirements: 5.3, 5.10, 6.1, 6.2, 6.3, 6.5, 6.6_
  - [ ]* 6.5 Write property test for hold clamping and peak speed
    - **Property 10: Hold clamping and peak speed**
    - **Validates: Requirements 5.3, 5.10**
  - [ ]* 6.6 Write property test for coast duration
    - **Property 13: Coast duration is within the hold-dependent range**
    - **Validates: Requirements 6.2, 6.3**
  - [ ]* 6.7 Write property test for coast motion
    - **Property 14: Coast motion is monotonic and ends at rest on the final angle**
    - **Validates: Requirements 6.1, 6.4**
  - [ ]* 6.8 Write property test for winner selection
    - **Property 16: The winner is the Segment under the Pointer at the final angle**
    - **Validates: Requirements 6.5**

- [x] 7. Implement the phase state machine and history
  - [x] 7.1 Implement `core/phase.ts` (`SpinnerState`)
    - Phases, hold timing with 5 s auto-release, spin-up easing, reveal 10 s, zoom-out 1.5 s, cooldown 10 s, idle ramp over 3 s, reveal event with winner index
    - _Requirements: 4.3, 5.1, 5.2, 5.4, 5.5, 5.6, 6.4, 6.5, 7.3, 7.4, 7.5, 7.6, 7.7_
  - [ ]* 7.2 Write property test for ignored presses
    - **Property 11: Spin presses are ignored outside Idle**
    - **Validates: Requirements 5.6**
  - [ ]* 7.3 Write property test for spin-up speed
    - **Property 12: Spin-up speed never decreases**
    - **Validates: Requirements 5.2**
  - [ ]* 7.4 Write property test for the idle ramp
    - **Property 17: Idle ramp is smooth and bounded**
    - **Validates: Requirements 7.7**
  - [ ]* 7.5 Write example tests for the full phase sequence with fixed timers
    - Idle, SpinUp, Coast, Reveal, ZoomOut, Cooldown, Idle, including 5 s auto-release
    - _Requirements: 4.3, 5.1, 5.4, 5.5, 6.4, 7.3, 7.4, 7.5, 7.6_
  - [x] 7.6 Implement `core/history.ts` (`addWin`)
    - _Requirements: 8.2, 8.3_
  - [ ]* 7.7 Write property test for history
    - **Property 18: History keeps the newest ten, newest first**
    - **Validates: Requirements 8.2, 8.3**

- [x] 8. Checkpoint: run all core tests
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Implement rendering
  - [x] 9.1 Implement `ui/CanvasRenderer`
    - Segments, fitted labels, Pointer on the right, Active Segment brightening and glow, resize and device pixel ratio handling
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6, 2.1, 2.5_
  - [x] 9.2 Implement zoom transform and winner text for Reveal and ZoomOut
    - _Requirements: 7.1, 7.4_
  - [x] 9.3 Implement `ui/Confetti`
    - Particle pool spawned only during Reveal
    - _Requirements: 7.2_
  - [ ]* 9.4 Write a canvas snapshot check for the Pointer and the Active Segment highlight
    - _Requirements: 4.2, 4.4_

- [x] 10. Implement overlays and dialogs
  - [x] 10.1 Implement `ui/HelpOverlay`
    - Fade in on keys or mouse move, fade out after 4 s, cursor hiding, Spin, History and Settings buttons
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.8_
  - [x] 10.2 Implement `ui/HistoryPanel`
    - Table of the last 10 wins with local time, empty-state text, Escape to close
    - _Requirements: 8.1, 8.2, 8.5, 8.6_
  - [x] 10.3 Implement `ui/SettingsDialog`
    - Add, edit, remove, reorder Prizes, colour picker with a clear control, inline errors, restore defaults, Save and Cancel
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.12, 1.13_
  - [ ]* 10.4 Write example tests for the overlays and dialog
    - Help timers with fake timers, history empty state, validation messages, Escape and cancel behaviour
    - _Requirements: 1.10, 8.5, 8.6, 9.1, 9.2, 9.3_

- [x] 11. Implement input and wire the application
  - [x] 11.1 Implement `input/InputRouter` and `input/GamepadPoller`
    - Space and Enter press and release, ignore key repeat, S (no modifiers), H, other keys show Help, pointer events on the canvas, gamepad button 0 spin and other buttons show Help, ignore shortcuts when a form field has focus, drop spin and history actions while the Settings Dialog is open
    - _Requirements: 1.1, 1.2, 1.14, 5.1, 5.4, 5.7, 5.8, 5.9, 8.1, 9.1, 9.6, 9.7_
  - [ ]* 11.2 Write example tests for input mapping
    - Key repeat ignored, gamepad edges, dialog blocks spin, S and H typed in a form field are not shortcuts
    - _Requirements: 1.2, 1.14, 5.7, 5.8, 5.9, 9.6, 9.7_
  - [x] 11.3 Implement `SpinnerController` and the frame loop in `main.ts`
    - Connect state machine, layout, renderer, history, stores and overlays; add the win to history on Reveal
    - _Requirements: 1.9, 6.5, 7.8, 8.4, 10.1_
  - [ ]* 11.4 Write an integration test that drives a full spin with a fake clock
    - Asserts the win is added to history and the Phase returns to Idle
    - _Requirements: 7.8, 7.7_

- [x] 12. Checkpoint: run all tests and try the app in the browser
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Package for GitHub Pages and Tauri
  - [x] 13.1 Add `.github/workflows/pages.yml` to build and deploy `dist/` to GitHub Pages
    - _Requirements: 11.4_
  - [x] 13.2 Add the Tauri v2 project in `src-tauri/` with `frontendDist: "../dist"` and a fullscreen window
    - _Requirements: 11.3, 11.5_
  - [ ]* 13.3 Write smoke checks for the build output and config files
    - Relative asset URLs only, no external URLs in `dist/`, Tauri config fields, workflow file present
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 13.4 Add a README with run, build, Pages and Tauri instructions and the control list
    - _Requirements: 11.1, 11.3_

- [x] 14. Final checkpoint
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional tests and can be skipped for a faster first version.
- Each property test runs at least 100 iterations and is tagged `Feature: prize-spinner-wheel, Property N`.

## Task Dependency Graph

```json
{
"waves": [
  { "id": 0, "tasks": ["1.1"] },
  { "id": 1, "tasks": ["1.2"] },
  { "id": 2, "tasks": ["2.1", "3.1", "4.1", "6.1", "7.6"] },
  { "id": 3, "tasks": ["2.2", "2.3", "2.4", "3.2", "3.3", "3.4", "4.2", "4.3", "4.4", "4.5", "6.2", "6.3", "6.4", "7.7"] },
  { "id": 4, "tasks": ["2.5", "2.6", "6.5", "6.6", "6.7", "6.8", "7.1"] },
  { "id": 5, "tasks": ["5", "7.2", "7.3", "7.4", "7.5"] },
  { "id": 6, "tasks": ["8", "9.1", "9.3", "10.1", "10.2", "10.3"] },
  { "id": 7, "tasks": ["9.2", "9.4", "10.4", "11.1"] },
  { "id": 8, "tasks": ["11.2", "11.3"] },
  { "id": 9, "tasks": ["11.4", "12", "13.1", "13.2"] },
  { "id": 10, "tasks": ["13.3", "13.4", "14"] }
]
}
```
