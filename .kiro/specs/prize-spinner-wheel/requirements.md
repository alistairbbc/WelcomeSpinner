# Requirements Document

## Introduction

The Prize Spinner is a digital replacement for the physical prize wheel used at BBC Big Welcome events. It is a full-screen web application built from static files. It can be hosted on GitHub Pages or packaged as a local Tauri executable. A main screen shows a wheel whose sections are the configured prizes. A settings dialog defines the prizes, their colours and their chance multipliers. A spin is started with the keyboard, mouse or a joystick fire button. When the wheel stops, the view zooms into the winning section and confetti falls.

## Glossary

- **Spinner**: The whole application, including the wheel, overlays, settings and input handling.
- **Wheel**: The circular rendering divided into equal-angle Segments, rotating about its centre.
- **Prize**: A configured option with a name, an optional colour and a Chance Multiplier.
- **Chance Multiplier**: A positive number on each Prize. A larger value gives that Prize more Segments, so it is more likely to win.
- **Segment**: One equal-angle slice of the Wheel showing one Prize name. A Prize can own several Segments.
- **Segment Layout**: The ordered, circular list of Segments, generated from the Prizes.
- **Pointer**: The triangular arrow at the right edge of the screen, pointing at the Wheel centre.
- **Active Segment**: The Segment currently under the Pointer.
- **Spin Button**: Any of the Space key, the Enter key, joystick button 0, or a mouse press on the Wheel.
- **Hold Duration**: The time the Spin Button is held, capped at 5 seconds.
- **Phase**: The Spinner state, one of Idle, SpinUp, Coast, Reveal, ZoomOut or Cooldown.
- **Settings Dialog**: The modal dialog for editing Prizes.
- **History Table**: The table of recent wins.
- **History Button**: The H key.
- **Settings Shortcut**: The S key, pressed without Ctrl, Alt or Meta.
- **Help Overlay**: The fading overlay with key hints and clickable on-screen buttons.
- **Confetti**: Falling particles shown during the Reveal Phase.
- **Settings Store**: Browser local storage that persists Prizes and the History Table.

## Requirements

### Requirement 1: Prize configuration

**User Story:** As an event host, I want to enter prizes in a settings dialog, so that the wheel matches the prizes available at the event.

#### Acceptance Criteria

1. WHEN the user presses the Settings Shortcut, THE Spinner SHALL open the Settings Dialog.
2. WHILE the Settings Dialog is open, THE Spinner SHALL ignore the Spin Button and the History Button.
3. THE Settings Dialog SHALL let the user add, edit, remove and reorder Prizes.
4. THE Settings Dialog SHALL let the user set the name, colour and Chance Multiplier of each Prize.
5. THE Settings Dialog SHALL default the Chance Multiplier of a new Prize to 1.
6. IF a Prize name is empty or longer than 40 characters, THEN THE Settings Dialog SHALL reject the value and show an error message beside the field.
7. IF a Chance Multiplier is not a number between 0.01 and 1000, THEN THE Settings Dialog SHALL reject the value and show an error message beside the field.
8. IF the Prize list would contain fewer than 2 Prizes, THEN THE Settings Dialog SHALL prevent saving and show an error message.
9. WHEN the user saves valid settings, THE Spinner SHALL store the Prizes in the Settings Store and rebuild the Segment Layout.
10. WHEN the user presses Escape or the cancel control, THE Settings Dialog SHALL close without changing the stored Prizes.
11. WHERE no stored Prizes exist, THE Spinner SHALL start with a built-in default set of 4 Prizes.
12. THE Settings Dialog SHALL provide a control to restore the default Prizes.
13. IF the Prize list would contain more than 100 Prizes, THEN THE Settings Dialog SHALL prevent saving and show an error message.
14. WHILE a text input in the Settings Dialog has focus, THE Spinner SHALL treat the S key and the H key as text entry and not as shortcuts.

### Requirement 2: Prize colours

**User Story:** As an event host, I want each prize to have its own colour, so that sections are easy to tell apart.

#### Acceptance Criteria

1. WHERE a Prize has a user-set colour, THE Spinner SHALL render every Segment of that Prize in that colour.
2. WHERE a Prize has no user-set colour, THE Spinner SHALL assign a generated colour to it.
3. THE Spinner SHALL generate default colours so that no two Prizes without a user-set colour share a colour.
4. THE Spinner SHALL keep the generated colour of a Prize unchanged when other Prizes are edited, unless the Prize list order changes.
5. THE Spinner SHALL draw each Segment label in black or white, whichever has the higher contrast against the Segment colour.

### Requirement 3: Weighted Segment Layout

**User Story:** As an event host, I want likelier prizes to appear more often on the wheel, so that the wheel looks like the odds.

#### Acceptance Criteria

1. THE Spinner SHALL give every Prize at least one Segment.
2. THE Spinner SHALL compute the Segment count of a Prize as 1 plus the rounded base-2 logarithm of its Chance Multiplier divided by the smallest Chance Multiplier among all Prizes.
3. WHEN two Prizes have equal Chance Multipliers, THE Spinner SHALL give them equal Segment counts.
4. WHEN one Prize has a larger Chance Multiplier than another, THE Spinner SHALL give it a Segment count greater than or equal to that of the other Prize.
5. THE Spinner SHALL cap the total number of Segments at 120 by reducing the logarithmic scale factor until the total fits.
6. THE Spinner SHALL spread the Segments of each Prize evenly around the Wheel.
7. WHERE the largest Segment count is at most half the total Segment count, THE Spinner SHALL place no two Segments of the same Prize next to each other, including across the wrap-around from the last Segment to the first.
8. THE Spinner SHALL make the probability of a Prize winning equal to its Chance Multiplier divided by the sum of all Chance Multipliers, independent of its Segment count.

### Requirement 4: Wheel display and idle rotation

**User Story:** As an audience member, I want to see the wheel turning slowly, so that I know it is ready.

#### Acceptance Criteria

1. THE Spinner SHALL draw the Wheel full-screen with each Segment showing its Prize name.
2. THE Spinner SHALL draw the Pointer at the right edge of the screen, pointing at the Wheel centre.
3. WHILE the Phase is Idle, THE Spinner SHALL rotate the Wheel at 0.1 radians per second.
4. THE Spinner SHALL draw the Active Segment brighter than all other Segments.
5. WHEN the window is resized, THE Spinner SHALL resize the Wheel to fit the new window within one frame.
6. THE Spinner SHALL scale label font size so that each label fits within its Segment.

### Requirement 5: Starting a spin

**User Story:** As an event host, I want to start the spin with a key, click or joystick button, so that I can run the wheel from any control.

#### Acceptance Criteria

1. WHEN the user presses the Spin Button while the Phase is Idle, THE Spinner SHALL change the Phase to SpinUp.
2. WHILE the Phase is SpinUp, THE Spinner SHALL accelerate the Wheel from its current speed towards a peak speed.
3. THE Spinner SHALL set the peak speed to a value that increases linearly with the Hold Duration, from 4 radians per second at 0 seconds to 10 radians per second at 5 seconds.
4. WHEN the user releases the Spin Button, THE Spinner SHALL change the Phase to Coast.
5. IF the Hold Duration reaches 5 seconds, THEN THE Spinner SHALL change the Phase to Coast without waiting for release.
6. IF the Phase is SpinUp or Coast, THEN THE Spinner SHALL ignore presses of the Spin Button.
7. THE Spinner SHALL ignore auto-repeated key events when measuring the Hold Duration.
8. WHEN the Gamepad API reports joystick button 0 pressed, THE Spinner SHALL treat it as a press of the Spin Button.
9. WHEN the Gamepad API reports joystick button 0 released, THE Spinner SHALL treat it as a release of the Spin Button.
10. IF the Spin Button is released after less than 0.3 seconds, THEN THE Spinner SHALL use a Hold Duration of 0.3 seconds.
11. WHEN the user presses the Spin Button while the Phase is Reveal, ZoomOut or Cooldown, THE Spinner SHALL clear the win, ease the view back to the full Wheel, and change the Phase to SpinUp.

### Requirement 6: Coasting and stopping

**User Story:** As an audience member, I want the wheel to slow down gradually, so that the suspense builds like a physical wheel.

#### Acceptance Criteria

1. WHILE the Phase is Coast, THE Spinner SHALL reduce the Wheel speed monotonically until it reaches zero.
2. THE Spinner SHALL choose a Coast duration between 10 and 25 seconds.
3. THE Spinner SHALL choose a Coast duration that is longer on average for a longer Hold Duration, using a minimum of 10 seconds for a Hold Duration of 0.3 seconds and a maximum of 25 seconds for a Hold Duration of 5 seconds.
4. WHEN the Wheel speed reaches zero, THE Spinner SHALL change the Phase to Reveal.
5. WHEN the user releases the Spin Button, THE Spinner SHALL choose the winning Prize at random with probability proportional to its Chance Multiplier, choose one of its Segments at random, and plan the Coast so the Wheel stops with the Pointer inside that Segment.
6. IF the final Wheel angle places the Pointer within 5 percent of a Segment width from a Segment boundary, THEN THE Spinner SHALL move the final angle to the nearest point that is 5 percent of a Segment width inside that Segment.

### Requirement 7: Win reveal

**User Story:** As an audience member, I want a celebration when the wheel stops, so that the win feels special.

#### Acceptance Criteria

1. WHEN the Phase changes to Reveal, THE Spinner SHALL zoom the view into the winning Segment and show its Prize name in large text.
2. WHILE the Phase is Reveal, THE Spinner SHALL drop Confetti across the screen.
3. WHILE the Phase is Reveal, THE Spinner SHALL keep the winning Segment on screen for 10 seconds.
4. WHEN the 10 seconds of Reveal elapse, THE Spinner SHALL change the Phase to ZoomOut and animate the view back to the full Wheel.
5. WHEN the zoom out completes, THE Spinner SHALL change the Phase to Cooldown.
6. WHILE the Phase is Cooldown, THE Spinner SHALL hold the Wheel stationary for 10 seconds.
7. WHEN the Cooldown ends, THE Spinner SHALL change the Phase to Idle and accelerate smoothly from zero to the idle speed over 3 seconds.
8. WHEN the Phase changes to Reveal, THE Spinner SHALL add the win to the History Table.

### Requirement 8: Win history

**User Story:** As an event host, I want to see recent wins, so that I can check and record who won what.

#### Acceptance Criteria

1. WHEN the user presses the History Button, THE Spinner SHALL toggle the History Table.
2. THE History Table SHALL list the most recent 10 wins, newest first, each with the Prize name and the local time of the win.
3. IF there are more than 10 wins, THEN THE Spinner SHALL discard the oldest wins beyond the 10 most recent.
4. THE Spinner SHALL store the History Table in the Settings Store.
5. IF there are no wins, THEN THE History Table SHALL show the text "No wins yet".
6. WHEN the user presses Escape while the History Table is shown, THE Spinner SHALL hide it.

### Requirement 9: Help overlay and mouse control

**User Story:** As a new operator, I want on-screen help and buttons, so that I can use the wheel without knowing the keys.

#### Acceptance Criteria

1. WHEN the user presses any key that is not a Spin Button, the History Button or the Settings Shortcut, THE Spinner SHALL fade in the Help Overlay.
2. WHEN the mouse pointer moves, THE Spinner SHALL fade in the Help Overlay.
3. WHEN 3 seconds pass with no key press or mouse movement, THE Spinner SHALL fade out the Help Overlay.
4. THE Help Overlay SHALL list the key and joystick controls and show buttons for Spin, History and Settings.
5. WHEN the user clicks a button in the Help Overlay, THE Spinner SHALL perform the same action as the matching physical control.
6. WHEN the user presses the mouse on the Wheel while the Phase is Idle, THE Spinner SHALL treat it as a press of the Spin Button.
7. WHEN the user releases the mouse, THE Spinner SHALL treat it as a release of the Spin Button.
8. WHILE the mouse pointer has not moved for 3 seconds, THE Spinner SHALL hide the mouse cursor.

### Requirement 10: Persistence and robustness

**User Story:** As an event host, I want settings to survive restarts and bad data to be handled, so that the wheel is reliable on the day.

#### Acceptance Criteria

1. WHEN the Spinner starts, THE Spinner SHALL load Prizes and the History Table from the Settings Store.
2. IF the Settings Store contains data that cannot be parsed or fails validation, THEN THE Spinner SHALL use the default Prizes and an empty History Table.
3. IF writing to the Settings Store fails, THEN THE Spinner SHALL keep running with in-memory data and show a warning message.
4. THE Spinner SHALL serialize settings so that loading a saved value yields Prizes equal to the saved Prizes.

### Requirement 11: Deployment targets

**User Story:** As an event organiser, I want the same app to run from GitHub Pages or as a desktop executable, so that I can use it with or without internet.

#### Acceptance Criteria

1. THE Spinner SHALL build to static files that use only relative asset paths and load without a server-side component.
2. THE Spinner SHALL load and run without any network request after the static files have loaded.
3. THE Spinner SHALL provide a Tauri configuration that packages the same static build as a local executable.
4. THE Spinner SHALL include a GitHub Actions workflow that publishes the static build to GitHub Pages.
5. WHERE the Spinner runs inside Tauri, THE Spinner SHALL start in full-screen mode.
