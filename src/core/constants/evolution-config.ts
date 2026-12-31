/**
 * Tuning for the Kinlands, the world whose creatures evolve (docs/design/kinlands.md).
 * Kept apart from game-config.ts because only code that loads after the start needs it.
 */
export const EVOLUTION = {
  /** Every Kinlands starts from the same founders; what happens next follows this seed. */
  SEED: 7707,
  /** Sim ticks (seconds at normal speed) from one season to the next. */
  SEASON_TICKS: 30,
  /** Seasons already lived when a player first arrives, so there is a story to walk into. */
  HEAD_START: 40,

  /** Inheriting traits, in shares of a trait's full range. */
  INHERIT: {
    /** The most a child is pulled from one parent toward the other. */
    BLEND: 0.3,
    /** Spread of the small change every trait gets. */
    NOISE: 0.035,
    /** Now and then one trait takes a leap. */
    LEAP_CHANCE: 0.05,
    LEAP: 0.2,
  },

  LIFE: {
    /** Seasons before a young one breeds, and after which age starts to tell. */
    ADULT: 2,
    OLD: 9,
    /** Chance of dying in any season, and what each season past old adds. */
    BASE_DEATH: 0.03,
    AGE_DEATH: 0.1,
    /** How hard the wrong body for the place bites, and an empty stomach. */
    MISFIT_DEATH: 0.24,
    /** How quickly a body that is wrong for a place counts as a bad fit. */
    HARDSHIP: 1.3,
    HUNGER_DEATH: 0.75,
    /** Young per well-fed adult each season. */
    BIRTHS: 0.42,
    /** Below this share of its needs met, a creature doesn't breed. */
    FED_TO_BREED: 0.6,
    /** What fancy parts cost, as a share of food needed. */
    PART_COST: 0.16,
    /** What living in the wrong body costs, the same way. */
    MISFIT_COST: 0.5,
  },

  HUNT: {
    /** Food in a region's hunting, per creature that can be hunted. */
    MEAT_PER_PREY: 0.18,
    /** Share of the game in other regions that a region's hunters can reach. */
    ROAM: 0.3,
    /** Chance a season that an easy catch is caught, when hunters are as many as they can be. */
    CATCH: 0.34,
    /** From this much bite a creature lives by hunting. */
    HUNTER: 0.62,
  },

  CAMP: {
    /** The most members at each size of camp: a few nests up to a village. */
    ROOM: [5, 8, 12],
    /** Seasons a camp must stay full before it grows, or thin before it shrinks. */
    GROW_SEASONS: 5,
    /** A full camp sends explorers out with this chance a season; this many go. */
    EXPLORERS: 3,
    /** Chance a season that one creature moves in with a neighbouring camp of its own kind. */
    VISIT_CHANCE: 0.12,
  },

  /** Groups on the move from one place to another, a stretch of way each season. */
  TREK: {
    /** How often a camp looks at whether it would live better elsewhere, in seasons. */
    THINK_EVERY: 4,
    /** Seasons before a camp sends off another group. */
    REST: 24,
    /** The most groups walking between regions at once. */
    AT_ONCE: 5,
    /** The longest way anyone sets out on, in stretches. */
    FAR: 7,
    PARTY: [3, 6],
    /** A camp this small goes as a whole, when it has to go. */
    WHOLE: 6,
    /** Less than this share of what it needs, and a camp is hungry. */
    HUNGRY: 0.7,
    /** Fear past this makes a camp leave. It fades by this share each season. */
    AFRAID: 0.75,
    FEAR_FADES: 0.8,
    FEAR_PER_KILL: 0.2,
    /** How much better life elsewhere must look, for each reason to go. */
    BETTER: { room: 0, crowded: 1, hungry: 0.8, suited: 1.15, danger: 0.5 },
    /** Chance of going once there is a reason and somewhere to go. */
    GO: { room: 0.3, crowded: 0.6, hungry: 0.4, suited: 0.6, danger: 0.9 },
    /** Chance for each walker to be lost on a stretch, and how much hard country and hunters add. */
    RISK: 0.03,
    HARD_COUNTRY: 0.2,
    HUNTERS: 0.07,
    /** Finding the place taken, a group tries this many others before it gives up. */
    TRIES: 3,
    /** Journeys kept for the map and the story. */
    REMEMBER: 70,
  },
  /** Scouting beyond the camp. How each temperament does it is in `HABITS`. */
  PATROL: {
    CHANCE: 0.4,
    /** Chance that a patrol which runs into hunters loses one of its own. */
    LOST: 0.06,
    /** How much harder hunters find it to surprise a camp whose patrol has just been round. */
    WATCHED: 0.8,
  },

  /** Homes that builders put up. Work is counted in seasons of one grown creature. */
  HOMES: {
    /** The most homes at each size of camp. Big creatures build fewer and larger ones. */
    COUNT: { SMALL: [3, 5, 8], BIG: [2, 3, 5] },
    /** Work in one home, and in everything they add to it later. */
    WORK: 22,
    /** How slow each craft is. */
    EFFORT: { weave: 0.75, burrow: 0.8, spire: 1, lodge: 1, cairn: 1.35, hut: 1.2 },
    /** Too hungry to work below this share of its needs; and this well fed, they build on. */
    FED_TO_WORK: 0.55,
    FED_TO_ADD: 0.85,
    /** What a season takes off a home, how much harder hard years are, and one left empty. */
    WEAR: 0.008,
    HARSH: 1.6,
    UNTENDED: 2.4,
    /** Worn more than this, a home gets mended; work to mend one all through. */
    MEND_FROM: 0.12,
    MEND: 9,
    /** Homes others left are pulled down for new ones once they are this worn. */
    CLEAR_FROM: 0.35,
    /** Good enough to sleep in from this stage. */
    ROOFED: 0.75,
    /** With a roof over everyone: how much of bad weather it keeps off, and of hunters the young. */
    SHELTER: 0.22,
    SAFE_YOUNG: 0.4,
    /** How much better elsewhere must look before they leave good homes behind. */
    STAY: 0.12,
    /** What building costs a camp in food. */
    COST: 0.05,
  },

  KIND: {
    /** A camp's average must be this far past a body's threshold before a new kind is born. */
    MARGIN: 0.06,
    /** Seasons a kind must have lived before a camp can part from it. */
    SETTLED_SEASONS: 20,
    /** Old dead ends are forgotten past this many kinds. */
    REMEMBER: 60,
  },

  /** Fewer kinds or creatures than this and newcomers wander in from beyond the map. */
  NEWCOMERS: {
    MIN_KINDS: 4,
    MIN_CREATURES: 40,
    CHANCE: 0.004,
    SCARCE_CHANCE: 0.2,
    GROUP: 4,
    /** With this many to hunt and nobody hunting, hunters find their way here sooner or later. */
    HUNTERS_NEED_PREY: 70,
    HUNTERS_CHANCE: 0.025,
    HUNTER_BITE: 0.85,
  },
  /** Seasons a climate age lasts, from and to. */
  AGE_SEASONS: [60, 110],
  /** Seasons a creature's luck lasts after a player has fed it, and how much more it breeds. */
  GIFT: { SEASONS: 4, BIRTHS: 2.2 },
  /** A camp this small is left alone: nobody may be taken from it. */
  LEAVE_ALONE: 3,
  /** The map's history: a picture every so many seasons, this many at most (then thinned out). */
  HISTORY: { EVERY: 10, PICTURES: 60 },
  /** Events kept for the story. */
  STORY_LENGTH: 150,
  /** The most seasons worked out in one go after time away. */
  MAX_CATCH_UP: 960,
} as const
