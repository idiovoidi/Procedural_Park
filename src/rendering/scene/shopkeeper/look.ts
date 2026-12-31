import type { PersonLook } from '@rendering/models/person'

/** Marlow, who keeps the food store. */
export const SHOPKEEPER_LOOK: PersonLook = {
  height: 1.74,
  build: 0.62,
  frame: 0.78,
  skin: 0.24,
  age: 0.66,
  face: { width: 0.7, jaw: 0.45, nose: 0.75, eyes: 0.55, lips: 0.45, iris: 0x6b6148 },
  hair: { style: 'short', color: 0x4a2d1a },
  beard: 'full',
  glasses: true,
  headwear: { style: 'flat-cap', color: 0x8a7658 },
  outfit: {
    shirt: 0xf0e6cf,
    check: 0x9c4a38,
    sleeve: 0.66,
    trousers: 0x4a4237,
    boots: 0x4a2f1d,
    apron: 0x4b7a55,
  },
}
