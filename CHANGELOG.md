# Changelog

## 0.6.0

- The Windows updater waits for Proxima and any renderer, GPU, or utility process still holding the exe, closes those if they linger, and hides the helper console so an empty terminal window does not stay open.
- A staged update that is already installed, or older than the running build, is discarded on startup. The pause menu no longer offers that version again.
- The tech tree is a simpler map: each technology is a name and a state, prerequisite lines are straight, and the detail pane carries the description.
- Current research sits in the top bar between Credits and Grid, with the technology name and the turns remaining. Clicking it opens the tech tree.
- Unit pictures are redrawn. The terraformer is a tracked machine with a blade and a tiller, and the other units are easier to tell apart on the map.
- The in-place upgrade check installs published v0.5.0 and updates over it.

## 0.5.0

- Faction rows are retuned so builders can found real empires and Ironclad no longer gets a second mineral bonus. The numbers and the simulation tables are in `docs/review-0.5.0.md`.
- The tech tree can be dragged, scrolled, and moved with the arrow keys. Fit centers the whole tree. Ctrl-scroll zooms toward the pointer. Double-click a technology to start researching it.
- The top bar shows the current technology, the points banked, and the turns left.
- Escape, right-click on an empty tile, clicking the selected unit again, or Deselect clears the selection. A unit standing on your city cycles with that city.
- The tile grid is on until you turn it off.
- Land is ochre and rust, water is burgundy, and xenofungus is drawn on alien growth. Unit tokens carry a faction pennant. The art is original and procedural.
- A city that finishes a unit stops and asks for the next order. It does not build the same unit again on its own.
- The desktop log records the version, the map seed, a short snapshot, and key rival decisions. Crash dumps stay on the computer. Send report zips the log and any dumps, then opens a GitHub issue or an email so you can attach the file yourself.

## 0.4.1

Windows installer and portable build published from `v0.4.1`.

## 0.4.0

In-place upgrades keep saves and settings. The update check stays opt-in.

## 0.3.0

The faction table this balance pass started from. See `docs/review-0.3.0.md`.
