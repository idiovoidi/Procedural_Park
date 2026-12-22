/**
 * Whether shell fur is on (Settings, "Shell fur (trial)"). On its own so the settings can change it
 * without loading the creature models, which arrive after the game has started.
 */
let enabled = false

/** Turn shell fur on or off for every creature. Takes effect on the next frame. */
export function setShellFurEnabled(on: boolean): void {
  enabled = on
}

export function isShellFurEnabled(): boolean {
  return enabled
}
