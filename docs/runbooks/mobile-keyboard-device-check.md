# Mobile keyboard device check (WPO-127 / WPO-130)

Jest cannot show a real keyboard, so run this on a **physical iPhone and a physical Android phone** (or an Android emulator on API 35+ with edge-to-edge) before each store build. Use the smallest device you own (an iPhone SE class screen is the worst case). Test light and dark mode, and once in Arabic/Urdu (RTL).

Pass criteria for every step: the focused input is fully visible above the keyboard, the CTA below it can be reached by scrolling without dismissing the keyboard, and the first tap on a button or row works (the keyboard does not swallow it).

## Layout rules (what the code does)

| Surface                                   | Component                                                                            | iOS                                 | Android                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------- |
| Sign-in, Report a bug, Logbook new/detail | `KeyboardAwareScrollView`                                                            | `automaticallyAdjustKeyboardInsets` | `KeyboardAvoidingContainer` + re-scroll the focused input after the resize |
| Area picker                               | `KeyboardAwareFlatList` (header = search, results = rows, footer = map and Continue) | same                                | same                                                                       |
| Explore species search                    | `KeyboardAvoidingContainer` + `FlatList` with `keyboardShouldPersistTaps="handled"`  | padding                             | padding                                                                    |

Header height is measured in window coordinates (`measureInWindow`), not hard-coded.

## Script

1. **Sign in** (Profile, then Sign in). Tap Email: field and Sign in button stay visible. Tap Password: same. Drag the form down: keyboard hides on iOS (interactive) and Android (on drag). Tap Sign in with the keyboard up: it fires on the first tap.
2. **Report a bug** (Profile, then Report a bug). Tap each multiline field in turn (steps, expected, actual). The caret line is never under the keyboard. Scroll to Submit with the keyboard open.
3. **Logbook new**. Pick a photo, tap Notes (multiline): Notes and Save are reachable. With Notes focused, tap a species chip: it selects on the first tap and the keyboard stays.
4. **Logbook entry detail** (open an entry, tap its notes field): same checks as step 3.
5. **Area picker** (Explore, pick a species, Choose area). Type `Glas`:
   - results appear directly under the search field, above the map, and are visible with the keyboard up;
   - tap a result: the keyboard hides, the list scrolls to the map card, and **Continue** is visible;
   - tap **Use my location** with the keyboard up: it fires on the first tap.
6. **Explore** tab. Tap the search field: field and the first rows are visible (tab bar is covered by the keyboard, that is expected). Tap a species row with the keyboard up: it opens on the first tap. Drag the list: keyboard hides.
7. **Rotate/split screen** (iPad, Android multi-window) is out of scope: the app is portrait only.

## If a step fails

File a bug (`.github/ISSUE_TEMPLATE/bug_report.yml`) with platform, device, OS version, the step number and a screenshot. Do not include coordinates. Android: note whether the phone uses gesture or 3-button navigation. Likely knobs: `KEYBOARD_REVEAL_MARGIN` and the 120 ms delay in `apps/mobile/components/KeyboardAvoiding.tsx`.
