/**
 * Tuning for the player's weapons (docs/design/weapons.md). Kept apart from game-config.ts because
 * almost all of it is only needed by code that loads after the start.
 */

/** In the order of their slots on the kit bar. */
export const WEAPON_IDS = ['spear', 'bow', 'thumper', 'rifle'] as const
export type WeaponId = (typeof WEAPON_IDS)[number]

/** What every ranger starts out with. */
export const FIRST_WEAPON: WeaponId = 'spear'

export const WEAPONS = {
  /** Damage is in arena hit points: a common, middling creature has about 70. */
  spear: {
    NAME: 'Spear',
    PRICE: 0,
    /** A thrust: how long it takes, when it lands and how far it reaches from the eye. */
    THRUST_S: 0.52,
    LANDS_S: 0.11,
    REACH_M: 3.3,
    THRUST: 6,
    /** Keep holding after a thrust to draw back, then let go to throw. */
    COCK_AFTER_S: 0.36,
    COCK_S: 0.34,
    THROWN: 17,
    /** It comes back to hand after this if you don't fetch it. */
    RETURNS_S: 12,
    /** Held out at a creature that is charging you: it runs onto the point. */
    BRACED: 18,
    BRACE_WINDOW_S: 0.3,
    BRACE_REACH_M: 4.4,
    NOISE_M: 5,
  },
  bow: {
    NAME: 'Bow',
    PRICE: 150,
    DRAW_S: 0.85,
    /** Let go before this share of a full draw and the arrow stays on the string. */
    MIN_DRAW: 0.25,
    NOCK_S: 0.55,
    /** At the least draw, and at full draw. */
    DAMAGE: [4, 15],
    SPEED_M_S: [16, 52],
    ARROWS: 10,
    /** An arrow that was not picked up is made anew after this long. */
    NEW_ARROW_S: 9,
    NOISE_M: 5,
  },
  thumper: {
    NAME: 'Thumper',
    PRICE: 400,
    PELLETS: 9,
    PELLET: 3.6,
    SPREAD_RAD: 0.075,
    /** Full weight up to the first, a third of it at the second, and gone. */
    RANGE_M: [6, 17],
    FAR_SHARE: 0.3,
    RELOAD_S: 2.3,
    SHOT_COST: 3,
    /** This many pellets at once stop it in its tracks. */
    STAGGER_PELLETS: 5,
    STAGGER_S: 1.1,
    KNOCK_M: 1.5,
    NOISE_M: 40,
  },
  rifle: {
    NAME: 'Spark rifle',
    PRICE: 900,
    AGAIN_S: 0.17,
    DAMAGE: 2.5,
    RANGE_M: 48,
    SPREAD_RAD: 0.009,
    /** Shots before it is too hot, how long until it starts to cool, and how long that takes. */
    SHOTS_TO_HOT: 10,
    COOL_AFTER_S: 0.4,
    COOL_S: 2.2,
    /** Sparks pile up on a creature; at this many it stands there stunned. */
    STUN_SPARKS: 7,
    SPARK_LASTS_S: 2.5,
    STUN_S: 1.7,
    NOISE_M: 17,
  },

  /** For all of them. */
  HIT: {
    /** It never saw you coming. */
    UNSEEN: 1.75,
    /** Held, stunned or out of breath: the same as for the player's own creature. */
    OPEN: 1.5,
    /** Trust lost for each whole strength beaten out of it. Darts and bites cost 60. */
    TRUST_LOST: 90,
  },

  /** A wild creature that is hit again after it lies worn out can die. */
  DEATH: {
    /** Shots already on their way when it drops do nothing for this long. */
    MERCY_S: 1.2,
    /** What it takes from there, as a share of full strength. */
    LIFE: 0.22,
    /** From its last breath until it is gone. */
    FADES_S: 3.2,
    FLOWERS_S: 240,
    /** Others this near see it: they bolt, and trust you less. */
    SEEN_M: 26,
    SEEN_TRUST: 25,
    /** Economy ticks (seconds) until another of its line turns up where it lived. */
    GONE_TICKS: 2400,
  },
  /** Between putting one thing away and having the next in hand. */
  SWAP_S: 0.28,
  /** Most a weapon throws the view up, in radians, and how fast it settles. */
  KICK_RAD: { spear: 0, bow: 0.006, thumper: 0.055, rifle: 0.007 },
} as const
