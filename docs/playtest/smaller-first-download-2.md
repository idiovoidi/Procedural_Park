# Playtest: Panels and online play load after start-up (Smaller first download 2)

The main script went from 558 kB to 487 kB. These now load a moment after the game starts, or
when first opened if that comes sooner:

- Online play: the "Multiplayer: Offline" badge should appear within a few seconds of start.
  Open online play from the HUD button, host a session and join from a second window.
- Park map: press `Tab` and the 🗺️ HUD button. It opens, pans, zooms and closes as before; the
  button opens it once (not open-then-close).
- Ranch Book (`K`), including the Park tab from the coin pill after a tier-up.
- Market (`U`), trade and arena (tool belt), breeding den (`Z`): each opens with its contents
  and the right coin balance; `Escape` closes the topmost one and focus goes back to the belt.
- Quick check of the worst case: open the game and press `U` straight away, before the 2
  seconds are up. The market should open after a very short pause, not stay shut.
- Same for the park map and online play: press `Tab` twice quickly straight after start (or
  click the online play button twice). The map, or the online play dialog, should end up closed,
  not open.
