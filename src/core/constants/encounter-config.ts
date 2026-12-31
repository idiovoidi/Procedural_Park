/**
 * Tuning for throwing crates and for how wild creatures react (docs/design/capture-and-combat.md).
 * Kept apart from game-config.ts because only code that loads after the start needs it.
 */
export const ENCOUNTER = {
  /** The chance that a crate holds: what is added up, then what multiplies it. */
  CATCH: {
    /** A healthy creature that has seen you. */
    BASE: 0.1,
    /** Added in full once it has no strength left, in part before that. */
    WORN: 0.55,
    /** Added in full at the trust that makes it walk in by itself (which is then certain). */
    TRUST: 0.35,
    /** It hasn't noticed you. */
    UNSEEN: 0.12,
    /** It has just charged past you. */
    WINDED: 0.2,
    /** It is lying down, worn out. */
    WORN_OUT: 0.2,
    /** By rarity tier, common to legendary. */
    RARITY: [1, 0.85, 0.68, 0.5, 0.36],
    TEMPERAMENT: { shy: 0.95, curious: 1.1, playful: 1.05, aggressive: 0.8, territorial: 0.88 },
    /** Each crate it has broken out of teaches it. */
    PER_BREAKOUT: 0.85,
    /** After too many crates it is too worked up to hold. */
    SPOOKED: 0.25,
    MIN: 0.01,
    MAX: 0.95,
    /** What the board calls a chance, from this share up. */
    WORDS: [
      [1, 'Trusts you'],
      [0.7, 'Very likely'],
      [0.45, 'Good chance'],
      [0.22, 'Risky'],
      [0, 'Slim'],
    ],
  },

  THROW: {
    SPEED_M_S: 20,
    GRAVITY_M_S2: 14,
    /** The crate leaves the hand a little above where you look. */
    LOFT_RAD: 0.16,
    /** How forgiving the aim is, added to the creature's own size. */
    ASSIST_M: 0.35,
    MAX_FLIGHT_S: 3,
    STEP_S: 1 / 60,
    /** A crate that hit nothing is folded up and back in hand after this. */
    RETURN_S: 1.1,
    /** Between two throws. */
    COOLDOWN_S: 0.5,
  },

  COST: {
    /** Patching up a crate that burst. A crate that holds costs CAPTURE.CRATE_COST. */
    BURST: 10,
    /** Trust lost by being shut in a crate and breaking out. */
    BURST_TRUST: 20,
  },

  /** The crate once it has sprung open. */
  CRATE: {
    MIN_M: 1,
    MAX_M: 4.2,
    /** Room left around the creature. */
    MARGIN_M: 0.2,
    SPRING_S: 0.38,
    SETTLE_S: 0.45,
    ROCK_S: 0.75,
    LATCH_S: 0.5,
    /** How long the shut crate stands there before it is on its way. */
    STAND_S: 1.7,
    ROCKS: 3,
  },

  /** Strength: what a fight wears down. Nothing dies; at nothing left a creature lies down. */
  STRENGTH: {
    /** Seconds without a hit before it starts to recover, and the share it regains a second. */
    REST_S: 10,
    REGAIN_PER_S: 0.03,
    WORN_OUT_S: 20,
    /** Share it gets up with. */
    GETS_UP_WITH: 0.35,
  },

  MOOD: {
    /** How near you can come, by temperament, before it takes notice of a crate in hand. */
    NOTICE_M: { shy: 17, curious: 12, playful: 12, aggressive: 14, territorial: 12 },
    /** It hears you behind it at this share of that distance walking, and all of it running. */
    BEHIND: 0.3,
    /** Half the width of what it sees, in radians. */
    SIGHT_RAD: 1.35,
    /** How long it watches you before it does something about it. */
    PATIENCE_S: { shy: 1.3, curious: 6, playful: 2.6, aggressive: 1.6, territorial: 2.4 },
    /** An angry one charges from no further than this. */
    CHARGE_FROM_M: 13,
    /** The wind-up you can read and step out of. */
    WINDUP_S: 0.95,
    CHARGE_MAX_S: 1.5,
    CHARGE_SPEED: 11,
    /** How much of its heading it can still correct while charging, radians a second. */
    CHARGE_STEER: 0.5,
    /** A charge that gets this close has hit you: a shove, never harm. */
    BUMP_M: 1.3,
    SHOVE_M: 3.2,
    SHOVE_S: 0.35,
    WINDED_S: 2.6,
    CHARGE_AGAIN_S: 4,
    FLEE_S: 3.6,
    SKIP_S: 0.9,
    /** Metres a second: this plus a bit for each point of arena speed. */
    FLEE_BASE: 3.2,
    FLEE_PER_SPEED: 0.32,
    /** Far enough to feel safe. */
    SAFE_M: 34,
    /** Out of trouble for this long, it goes back to its own business. */
    CALM_AFTER_S: 5,
    /** Crates it breaks out of before it is spooked, and for how long. */
    BREAKOUTS: 3,
    SPOOKED_S: 60,
  },
} as const
