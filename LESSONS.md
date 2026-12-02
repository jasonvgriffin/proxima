# LESSONS.md: proxima

Read this before any change. Add a dated one-line rule when a review or bug teaches one. App-specific lessons go in the first section; lessons that apply to any app go under General lessons (mention them in your PR so Eve syncs her shared skill).

## App-specific lessons

- 2026-11-30: A tech-tree click that rebuilds the overlay eats the second half of a double-click. Select in place, and start research from the click whose detail is 2.
- 2026-11-30: Zoom that only changes scale, with the origin at the top left, leaves the player on the corner the zoom landed on. Panning has to move x and y, and zoom has to stay aimed at the pointer.
- 2026-11-30: Human cities repeated a finished unit because the economy loop kept the same design. Stop after one completion and ask for the next order.
- 2026-11-30: A 60-game difficulty cell is too noisy for a 5–17 win gate. Judge faction balance on the 240-game overall rate (10–25%). Easy Clio at 4/60 on two seeds was one win under that cell floor while Clio's overall rate stayed inside the band.
- 2026-11-30: Electron's crashReporter still requires a submitURL when uploads are off. Point it at the GitHub issues URL, leave uploadToServer false, and let the player send a local zip.
- 2026-11-30: The Windows upgrade job's TEMP is an 8.3 path (`C:\\Users\\RUNNER~1\\...`). powershell.exe -File says that file does not exist when short names are disabled. Resolve TEMP with `%~fI` and pass the long path to -File.
- 2026-11-30: Proxima 0.4.1 deletes `%TEMP%\\Proxima` on startup when no update is pending. The upgrade test must stage the new installer after that sweep, or the helper script is gone before PowerShell starts.
- 2026-12-02: After the main process exits, a renderer, GPU, or utility process can keep Proxima.exe locked. The helper has to find those by image path, wait, then close and stop them before it says the file stayed in use.
- 2026-12-02: Win32_Process Create leaves the update helper a console. FreeConsole in the helper and the launcher, plus windowsHide on the Node spawn, is what closes that empty window.
- 2026-12-02: On startup, drop a staged update whose version is the running version or older, and delete the installer only when it sits inside the updates folder. A manual install of that version otherwise still says it is ready.
- 2026-12-02: The upgrade job runs `scripts/apply-update.cjs` without `npm ci`. `shared/applyUpdate.cjs` cannot require a package such as semver, or the helper never starts.
- 2026-12-02: Put the research control after Credits with margin-right auto. The name stays on one line, with no ellipsis, and the buttons stay against the right edge.

## General lessons (from Eve's shared app-build-lessons skill; Eve keeps this section in sync)

### Build workflow
- **Build workflow (Compound Engineering plugin, installed Oct 2026):** run each build as plan, then work, then code review, then compound. Use `ce-plan` to turn the change list into a plan with a yes/no done checklist, `ce-work` for the coding agent, `ce-code-review` on the PR before merge, and `ce-compound` after release to record learnings. If cloud agents can't see the plugin, write these steps into the repo's `AGENTS.md`. Source: https://github.com/EveryInc/compound-engineering-plugin
- Two standing rules (originally from the Superpowers plugin, uninstalled Oct 4 2026; follow them anyway): `verification-before-completion` (run the checks and show the evidence before saying anything is done or fixed) and `test-driven-development` for bug fixes (write a failing test for the bug first, then fix it). Compound Engineering is the only build workflow plugin.

### Verification
- Verify UI from real renders or screenshots at a small width (360dp) and a default width, never from layout math. Reviewers sign off only from screenshots. (Recipe app 1.0.8: labels passed the math but were truncated on the phone.)
- Include reviewer checklists in the build prompt up front, so one agent run is enough and no fix-up run is needed.
- Open every screenshot before signing off. A file can exist and still be an error overlay. (Recipe app 1.0.9: the keyboard and add-menu shots were a red error overlay and were attached anyway.)
- Web renders don't prove text fits on a phone. Keep `allowFontScaling={false}` on tab labels, or capture on Android at a font scale above 1. (Recipe app 1.0.9: shrink-to-fit at the default web font size still truncates when the phone scales the font.)

### Layout
- Text never truncates: shrink-to-fit plus removing padding come before shortening labels.
- Every text input needs keyboard avoidance, tested with the keyboard open (Android: softwareKeyboardLayoutMode resize).
- Editing one field must not hide nearby controls.
- Respect safe-area insets on all edges.
- A raised center FAB needs bottom scroll padding on every tab (the measured rise plus a margin) so the last control never sits under it. (Recipe app 1.0.9: 32dp of padding left Add recipe under the +.)
- In a row with a text input plus buttons, the input flex-shrinks with `minWidth: 0` and the buttons keep their natural width, so nothing is clipped at 360dp. (Recipe app 1.0.9: Cancel was pushed off the card.)

### Pointer and downloads
- Do not call setPointerCapture on pointerdown if that press should also be a click. Capture after the pointer has moved, or the click never reaches the button.
- Do not revoke a blob download URL in the same turn as the click that starts the download. The browser needs the URL until the download begins.

### Platform APIs
- Guard platform-specific React Native APIs (for example `TextInput.State`) with `typeof` before calling them, because the web build produces the screenshots. (Recipe app 1.0.9: `currentlyFocusedInput` is missing on web and threw on every focus.)

### Theme and color
- Never hard-code colors. Use theme tokens, and accent-tinted UI follows the user's chosen accent.
- Content on an accent fill uses a per-accent on-color (dark text on light accents such as amber or lime).
- Status colors (badges, destructive actions) are fixed, not accent-driven.
- If light and dark modes should match, use one shade per color that meets about 3:1 contrast on both backgrounds.

### Process and usage
- Batch requests into fewer, larger versions. Each build plus review costs real usage.
- Group chats wake every member on every message. Keep specialist bots out of busy rooms and message them directly at checkpoints.
- Make sure one release event builds once (concurrency group, skip CI on docs-only commits).
- Verify the release yourself: the run succeeded, the asset is attached, the version is correct and it's signed with the same cert.
- A Windows process started with Win32_Process.Create still gets a console. -WindowStyle Hidden does not close it. Free the console from inside the script, and set windowsHide on the Node spawn.
- A staged installer that matches or predates the running version has to be discarded when the app loads. Checking only at download time leaves the prompt up after a manual install.
- Check tool availability before delegating. Background helpers can't launch cloud agents, so the orchestrator launches them. (Recipe app 1.0.9.)
