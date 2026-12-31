// Game Configuration Constants
export const GAME_CONFIG = {
  // Creature spawning
  CREATURE_COUNT: 60,
  WORLD_SEED: 1337,

  /** The shopkeeper at the food store. Distances from where they stand. */
  SHOPKEEPER: {
    NAME: 'Marlow',
    /** How near before they look up and wave, and how far before they would wave again. */
    NOTICE_RANGE_M: 11,
    FORGET_RANGE_M: 22,
    /** How near to be served. */
    SERVE_RANGE_M: 4.8,
    /** The close-up body is used this near, and nothing is drawn past the last. */
    NEAR_RANGE_M: 8,
    SEEN_RANGE_M: 110,
  },

  /**
   * Expedition maps (GDD 10). The hub is the home map and is always open. Each expedition has
   * its own terrain seed and wild founders: `archetypeLean` is how likely each archetype is to
   * be kept among the candidates (1 = always), and `rarityBonus` lifts every founder's rarity.
   * `unlock` is paid once (coins) and needs enough species in the codex. `coat` draws every
   * founder's colours toward the place's own (`share` 0 to 1); breeding passes them on.
   */
  MAPS: {
    HUB_ID: 'hub',
    /** Founders the player can crate on one expedition before they must head home. */
    CRATE_CARRY_CAPACITY: 3,
    /** The holographic globe over the plaza fountain, where worlds are picked. */
    GLOBE: {
      RADIUS_M: 4.6,
      CENTRE_Y_M: 8.9,
      /** Radians a second it turns by itself. */
      SPIN_RATE: 0.07,
      /** How near the player must stand to use it, from the middle of the fountain. */
      USE_RANGE_M: 15,
      /** How near before the names show. */
      LABEL_RANGE_M: 38,
      LABEL_NEAR_M: 21,
      /** The small one that stands where the player lands in other worlds, for the way back. */
      FIELD: { X_M: 2.7, Z_M: -3.6, SCALE: 0.17, USE_RANGE_M: 5 },
      /** The close-up view while choosing. */
      PICKER: {
        GLIDE_S: 1.1,
        /** Space kept round the planet, as a multiple of its radius. */
        ROOM: 1.55,
        DRAG_RADIANS_PER_PX: 0.006,
        STICK_RADIANS_PER_S: 2.2,
        /** The burst of light before leaving, and how long the new world takes to clear. */
        FLARE_MS: 900,
        VEIL_MS: 900,
      },
    },
    EXPEDITIONS: [
      {
        id: 'greenwood',
        name: 'Greenwood',
        description: 'A quiet forest: terrestrial and aerial founders, easy going.',
        biome: 'forest',
        seed: 7101,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 1,
          aerial: 0.8,
          aquatic: 0.1,
          ethereal: 0.15,
          crystalline: 0.05,
        },
        rarityBonus: 0.05,
        unlock: { coins: 0, ownedSpecies: 0, tier: 'settler' },
      },
      {
        id: 'frostveil',
        name: 'Frostveil',
        description: 'Snowfields and frozen lakes, with northern lights after dark.',
        biome: 'snow',
        seed: 7404,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 0.4,
          aerial: 0.1,
          aquatic: 0.35,
          ethereal: 0.1,
          crystalline: 1,
        },
        rarityBonus: 0.08,
        coat: { hue: 0.56, saturation: 0.22, lightness: 0.84, share: 0.7 },
        unlock: { coins: 250, ownedSpecies: 2, tier: 'settler' },
      },
      {
        id: 'saltmarsh',
        name: 'Saltmarsh',
        description: 'Tidal wetland alive with aquatic and ethereal founders.',
        biome: 'wetland',
        seed: 7202,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 0.1,
          aerial: 0.25,
          aquatic: 1,
          ethereal: 0.7,
          crystalline: 0.05,
        },
        rarityBonus: 0.12,
        unlock: { coins: 600, ownedSpecies: 4, tier: 'keeper' },
      },
      {
        id: 'cloudreach',
        name: 'Cloudreach',
        description: 'Blossom islands above a sea of cloud, where the fliers live.',
        biome: 'floating_islands',
        seed: 7505,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 0.1,
          aerial: 1,
          aquatic: 0.05,
          ethereal: 0.45,
          crystalline: 0.05,
        },
        rarityBonus: 0.17,
        coat: { hue: 0.93, saturation: 0.55, lightness: 0.78, share: 0.6 },
        unlock: { coins: 1400, ownedSpecies: 6, tier: 'keeper' },
      },
      {
        id: 'kinlands',
        name: 'Kinlands',
        description:
          'Five regions where wild creatures evolve, camp and spread while you are away.',
        biome: 'kinlands',
        seed: 7707,
        // Its creatures come from the living world (src/systems/evolution), not from this seed
        evolving: true,
        wildCount: 0,
        archetypeLean: {
          terrestrial: 1,
          aerial: 0.2,
          aquatic: 0.2,
          ethereal: 0.2,
          crystalline: 0.2,
        },
        rarityBonus: 0.2,
        unlock: { coins: 1500, ownedSpecies: 6, tier: 'keeper' },
      },
      {
        id: 'glimmer-caves',
        name: 'Glimmer Caves',
        description: 'Crystal caverns where rare crystalline and ethereal founders glow.',
        biome: 'crystal_cave',
        seed: 7303,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 0.05,
          aerial: 0.05,
          aquatic: 0.1,
          ethereal: 0.8,
          crystalline: 1,
        },
        rarityBonus: 0.22,
        unlock: { coins: 2500, ownedSpecies: 8, tier: 'curator' },
      },
      {
        id: 'cinderlands',
        name: 'Cinderlands',
        description: 'Black sand and rivers of lava. The rarest founders of all.',
        biome: 'lava',
        seed: 7606,
        wildCount: 40,
        archetypeLean: {
          terrestrial: 1,
          aerial: 0.3,
          aquatic: 0.02,
          ethereal: 0.1,
          crystalline: 0.6,
        },
        rarityBonus: 0.3,
        coat: { hue: 0.04, saturation: 0.8, lightness: 0.3, share: 0.65 },
        unlock: { coins: 8000, ownedSpecies: 20, tier: 'director' },
      },
    ],
  },

  /** Growing and moving creature bodies (docs/design/creatures.md, "How a body is built"). */
  CREATURE_BODY: {
    /**
     * What a frame may spend growing the bodies of creatures that spawned in a crowd: this long,
     * or this share of the last frame where frames are slow, so a slow machine doesn't wait long.
     */
    GROW_BUDGET_MS: 8,
    GROW_FRAME_SHARE: 0.25,
    /** Past this a creature moves its joints every other frame, then every eighth. */
    FULL_MOTION_M: 35,
    LOW_MOTION_M: 80,
    /** A creature turns its head to look at you from this close. */
    NOTICE_M: 15,
    /** The field of view that the detail ranges of the quality presets are meant for. */
    DETAIL_FOV_DEG: 60,
  },

  /**
   * Shell fur trial (Settings > "Shell fur (trial)", off by default). Furry creatures with a soft
   * body draw their body again as stacked shells, pushed out along the normals, with strands cut
   * from a noise pattern. All the shells are one instanced draw call per creature.
   * Lengths are fractions of the body's own radius; strand cells are per unit of that radius.
   */
  SHELL_FUR: {
    /** Shells within NEAR_M of the camera. */
    SHELLS: 8,
    /** Shells between NEAR_M and FAR_M (spread over the full fur length, so it just thins out). */
    FAR_SHELLS: 4,
    NEAR_M: 12,
    /** No shells past this distance. */
    FAR_M: 22,
    /** Fur length as a share of the body's radius. */
    LENGTH: 0.1,
    /** Strand cells across one body radius (higher = finer fur). */
    DENSITY: 24,
    /** How dark the fur is at its roots (1 = no darkening). */
    ROOT_SHADE: 0.6,
  },

  // Distance and detection
  MAX_CREATURE_DISTANCE: 25,
  CREATURE_INFO_DISTANCE: 25,
  /**
   * Which creature the player means (the prompt above the belt and the stats page, X): the one
   * nearest the middle of the view, up to SLACK_DEG past its outline. Every metre away counts as
   * DEG_PER_M off the middle, so the nearer of two wins a close call. RADIUS_M is half as wide as
   * a medium creature.
   */
  CREATURE_AIM: { SLACK_DEG: 8, DEG_PER_M: 0.5, RADIUS_M: 0.8 },
  STORE_PROXIMITY_M: 10,
  FEED_CREATURE_RANGE_M: 15,

  /** Longest frame step (seconds) fed to physics and animation, so a stalled tab doesn't jump. */
  MAX_FRAME_DT_S: 0.1,

  // Camera and movement
  CAMERA_SPEED_DEFAULT: 0.025,
  CAMERA_SPEED_VERY_SLOW: 0.015,
  CAMERA_SPEED_NORMAL: 0.035,
  CAMERA_SPEED_FAST: 0.05,
  /** Ride speed limits (the settings slider's range) and how far one +/- key press moves it. */
  RIDE_SPEED_MIN: 0.01,
  RIDE_SPEED_MAX: 0.1,
  RIDE_SPEED_KEY_STEP: 0.01,

  // Shader keys: how far one [ ] (luminance) or { } (intensity) press moves the setting
  SHADER_THRESHOLD_KEY_STEP: 0.05,
  SHADER_INTENSITY_KEY_STEP: 0.1,

  // Timing
  MAX_FRAME_TIME_MS: 50,
  LOADING_SCREEN_DELAY_MS: 1000,
  /** Wait after start-up before fetching the panels left out of the first download. */
  LATE_LOAD_DELAY_MS: 2000,
  AUTO_SAVE_INTERVAL_MS: 120_000,

  // Photo scoring thresholds
  PHOTO_SCORE_EXCELLENT: 80,
  PHOTO_SCORE_GREAT: 60,
  PHOTO_SCORE_GOOD: 40,

  // Audio volumes
  AUDIO_PHOTO_SCORE: 0.8,
  AUDIO_UI_CLICK: 0.5,
  AUDIO_UI_HOVER: 0.3,

  /** Music, background and effects (src/systems/audio). Levels are linear gains. */
  SOUND: {
    MASTER_GAIN: 1.6,
    MUSIC_GAIN: 1.25,
    AMBIENT_GAIN: 2.1,
    EFFECTS_GAIN: 1.2,
    /** How much of the music is left while the game is paused. */
    PAUSED_LEVEL: 0.35,
    /** Distance in metres at which a creature is heard at full level, and how fast it fades. */
    NEAR_DISTANCE: 5,
    FALLOFF: 1.3,
    /** Level of creature voices. */
    VOICE: 0.55,
    /** Sounds fetched or made side by side, and when a place's own instruments are let go. */
    LOADS_AT_ONCE: 3,
    FORGET_AFTER_MS: 15_000,
    MUSIC: {
      /** Seconds before the first bar, and how far ahead bars are written. */
      LEAD_IN: 0.4,
      LOOKAHEAD: 1.2,
      /** Notes land up to half this many seconds early or late, as hands do. */
      LOOSENESS: 0.03,
      PAD_ATTACK: 1.6,
      PAD_RELEASE: 2.6,
    },
    AMBIENCE: {
      LOOKAHEAD: 1.2,
      WIND: 0.5,
      WATER: 0.5,
      FAR_BIRDS: 0.16,
      CRICKETS: 0.08,
      /** Average calls a minute when conditions are at their best. */
      BIRD_CALLS: 13,
      EXOTIC_CALLS: 9,
      TIT_PHRASES: 2.2,
      FROGS: 11,
      OWLS: 1.3,
      DRIPS: 26,
      /** Lava: its low rumble, and how many bubbles and crackles a minute. */
      LAVA: 0.22,
      BUBBLES: 34,
      CRACKLES: 80,
      /** Chimes in the wind among the floating islands, and creaking ice, per minute. */
      CHIMES: 5,
      CREAKS: 2.2,
    },
    /** The globe: how loud it hums, and from how far it is heard, in metres. */
    HUM: { LEVEL: 0.07, REACH: 20 },
    TRAIN: {
      LOOKAHEAD: 0.4,
      RUMBLE: 0.26,
      IDLE_HISS: 0.02,
      CHUFF: 0.3,
      JOINT: 0.12,
      /** Chuffs a second when it starts to roll and at full speed. */
      CHUFFS_SLOW: 1.3,
      CHUFFS_FAST: 6,
      /** Seconds between rail joints at full speed. */
      JOINT_SECONDS: 1.1,
      BELL: 0.2,
      WHISTLE: 0.07,
      BRAKE: 0.05,
      /** Heard from this far away on foot, in metres, and how loud it is right beside you. */
      REACH: 75,
      BESIDE: 0.75,
      /** Slowing down below this speed, in metres a second, the brakes squeal. */
      BRAKES_AT: 2.4,
    },
    CREATURES: {
      /** Creatures further away than this are not heard, in metres. */
      REACH: 38,
      /** Seconds between any two creatures speaking, and before one speaks again. */
      GAP: 0.5,
      REST: 7,
      /** Unprompted calls a minute from the creatures around you. */
      CALLS: 9,
    },
    /** Metres between footsteps, walking and sprinting. */
    STRIDE: 1.9,
    STRIDE_FAST: 2.7,
    /** Water is heard from this far away, in metres. */
    WATER_REACH: 22,
  },

  // Mini-map
  MINIMAP_SIZE: 150,
  /** The whole hub map (MAP_SIZE is 300 m), so the player is always on it. */
  MINIMAP_BOUNDS: { minX: -150, maxX: 150, minZ: -150, maxZ: 150 },
  MINIMAP_PATH_STEP: 0.02,
  MINIMAP_BIOME_SAMPLE_STEP: 10,
  MINIMAP_BIOME_SAMPLE_RANGE: { min: -145, max: 145 },

  // UI
  /** How long a message stays: a base time plus reading time per character. */
  TOAST_DURATION_MS: 1600,
  TOAST_MS_PER_CHARACTER: 45,

  // Economy
  STARTING_CURRENCY: 100,

  /**
   * Park economy tuning. Starting values from GDD sections 5-7; expect to retune after
   * playtesting. Everything the simulation multiplies or counts lives here so balance
   * changes never touch logic.
   */
  ECONOMY: {
    // Simulation clock: the economy advances in fixed steps, independent of frame rate.
    TICK_SECONDS: 1,
    /** Most ticks one rendered frame may run; extra time is dropped, not queued. */
    MAX_STEPS_PER_FRAME: 10,
    /** Fastest allowed time scale (1 = real time, 0 = paused). */
    MAX_SPEED: 8,
    /**
     * Day and night (the rarest founders only come out at night). One game day runs
     * DAY_TICKS sim ticks, so at 1 tick a second a day is 24 minutes and each tick is one game
     * minute. A new park starts at START_HOUR; night runs from NIGHT_START_HOUR to
     * NIGHT_END_HOUR (8 game hours, 8 real minutes). The time comes from the saved sim clock,
     * so a reload keeps the time of day.
     */
    DAY_NIGHT: {
      DAY_TICKS: 1440,
      START_HOUR: 8,
      NIGHT_START_HOUR: 20,
      NIGHT_END_HOUR: 4,
    },
    /** Longest gap simulated when loading a save (GDD 13.2, decision Q6). */
    OFFLINE_CAP_SECONDS: 8 * 60 * 60,

    /** Ticks per production cycle: a creature yields output once per cycle. */
    PRODUCTION_CYCLE_TICKS: 60,
    /** Ticks per feeding cycle: hunger and food use advance once per cycle. */
    FEED_CYCLE_TICKS: 60,

    /** Output and food scale with body size. */
    SIZE_MULTIPLIER: { tiny: 0.5, small: 0.75, medium: 1, large: 1.5, huge: 2 },

    /**
     * Rarity tiers; `min` is the lowest rarity (0..1) in the tier. `multiplier` scales what a
     * creature sells for; `outputMultiplier` scales what it produces. Output is deliberately
     * gentler than value, so a rare creature is worth far more to sell without a single
     * legendary out-earning a whole ranch of ordinary ones.
     */
    RARITY_TIERS: [
      { name: 'common', min: 0, multiplier: 1, outputMultiplier: 1 },
      { name: 'uncommon', min: 0.4, multiplier: 1.6, outputMultiplier: 1.3 },
      { name: 'rare', min: 0.6, multiplier: 2.5, outputMultiplier: 1.7 },
      { name: 'epic', min: 0.8, multiplier: 4, outputMultiplier: 2.3 },
      { name: 'legendary', min: 0.92, multiplier: 7, outputMultiplier: 3 },
    ],

    /** Output multiplier by growth stage (no lifespan: adults stay adults, decision Q4). */
    AGE_MULTIPLIER: { hatchling: 0.25, juvenile: 0.6, adult: 1 },

    /** Sim ticks spent as a hatchling, then as a juvenile, before becoming an adult. */
    AGE_STAGE_TICKS: { hatchling: 600, juvenile: 1800 },

    /** Stats (0..100) a newly owned creature starts with. */
    STARTING_STATS: { fullness: 80, happiness: 60, trust: 50 },

    /** Happiness (0..1) maps linearly onto this output multiplier range. */
    HAPPINESS_MULTIPLIER: { min: 0.25, max: 1.25 },

    /**
     * Temperament bonus (GDD 7.5): how a pen's setup suits a creature's character changes its
     * output. Playful creatures want a toy; curious ones want variety (at least `CURIOUS_KINDS`
     * different enrichment props); shy ones need a shelter to hide in, or they make less;
     * territorial ones work best alone in their pen. Aggressive creatures have no preference.
     */
    TEMPERAMENT_OUTPUT: {
      PLAYFUL_TOY_BONUS: 0.1,
      CURIOUS_VARIETY_BONUS: 0.1,
      CURIOUS_KINDS: 2,
      SHY_NO_SHELTER_PENALTY: 0.1,
      TERRITORIAL_ALONE_BONUS: 0.1,
    },

    /** Resource units a medium, common, adult creature yields per cycle at 75 happiness (1x). */
    BASE_OUTPUT_PER_CYCLE: {
      terrestrial: 6,
      aerial: 5,
      aquatic: 5,
      ethereal: 3,
      crystalline: 3,
    },

    /** Food servings a medium creature eats per feeding cycle at 100% diet efficiency. */
    BASE_FOOD_PER_CYCLE: 1,

    /** Market prices and demand (GDD 7.2, 7.7; decision Q7: base price with demand saturation). */
    MARKET: {
      /**
       * Coins per unit at full demand. Set so a well-kept common creature of every archetype
       * earns a similar margin over its own cheapest adequate food: fibre 3 vs a 10-coin berry,
       * down 5 vs berry at 70%, brine 9 vs fish, essence 12 vs berry at 50%, shards 30 vs a
       * 50-coin crystal. (See docs/BALANCE.md.)
       */
      BASE_UNIT_PRICE: { fibre: 3, down: 5, brine: 9, essence: 12, shards: 30 },
      /** Demand lost for every unit sold (demand starts at 1). */
      DEMAND_DROP_PER_UNIT: 0.005,
      /** Demand never falls below this, so a flooded market still pays something. */
      MIN_DEMAND: 0.25,
      /**
       * Share of the missing demand regained every economy tick. Recovery is proportional to
       * how far demand has fallen, so a flooded market bounces back faster than a slightly
       * dented one, and steady selling settles at a price instead of sinking to the floor.
       */
      DEMAND_RECOVERY_RATE: 0.008,

      /** Coins for a medium, common, adult creature with no extra parts. */
      CREATURE_BASE_VALUE: 40,
      /** Younger creatures sell for less. */
      CREATURE_AGE_FACTOR: { hatchling: 0.4, juvenile: 0.7, adult: 1 },
      /** Each optional body part (wings, horns, tails ...) adds this, up to the maximum. */
      CREATURE_PART_PREMIUM: 0.04,
      CREATURE_MAX_PART_PREMIUM: 0.5,
    },

    /**
     * Staff (GDD 8, tier 5). A keeper is hired for one pen. Every feeding cycle they are paid a
     * wage, then top up the troughs (from your food bag first, else by buying at the store),
     * empty the bin, and give the pen's creatures a little attention. If the wage cannot be paid
     * they simply do not work that cycle; nobody is harmed.
     */
    STAFF: {
      /**
       * The care jobs: what the first person in the job costs to hire, and their wage per feeding
       * cycle at level 1. Each further person in the same job costs HIRE_GROWTH times more, and a
       * wage grows by WAGE_PER_LEVEL of itself with every level.
       */
      JOBS: {
        keeper: { HIRE_COST: 250, WAGE: 3 },
        groomer: { HIRE_COST: 600, WAGE: 5 },
        vet: { HIRE_COST: 1500, WAGE: 8 },
      },
      HIRE_GROWTH: 1.6,
      WAGE_PER_LEVEL: 0.25,

      /**
       * Levels. An employee gets practice for every paid cycle at work, faster with their
       * favourite kind of creature. With enough of it they can be trained, for coins: both grow
       * by a fixed factor per level and there is no last level, so there is always a next goal.
       */
      PRACTICE_BASE: 10,
      PRACTICE_GROWTH: 1.1,
      FAVOURITE_PRACTICE: 1.5,
      /** Training costs this share of the job's hire cost at level 1, then grows. */
      TRAIN_COST_SHARE: 0.6,
      TRAIN_COST_GROWTH: 1.25,
      /** Highest level a park may train to, by park tier. Legend has no limit. */
      LEVEL_CAP_BY_TIER: [3, 3, 6, 12, Number.POSITIVE_INFINITY],
      /** Pens on one person's round: one, and one more every this many levels. */
      LEVELS_PER_EXTRA_PEN: 3,

      /** Happiness a keeper's and a groomer's attention adds to each creature every cycle. */
      ATTENTION_HAPPINESS: 2,
      GROOM_HAPPINESS: 3,
      /** Keepers buy food better with every level: the bill is divided by 1 + this per level. */
      KEEPER_SAVING_PER_LEVEL: 0.05,
      /** Goods from groomed creatures sell for this much more, plus this per further level. */
      GROOM_PRICE_BONUS: 0.1,
      GROOM_PRICE_PER_LEVEL: 0.08,
      /** Creatures under a vet sell, and fill contracts, for this much more. */
      VET_VALUE_BONUS: 0.1,
      VET_VALUE_PER_LEVEL: 0.08,
      /** Extra growing the young do under a vet (0.5 = half again as fast), up to a limit. */
      VET_GROWTH_BONUS: 0.5,
      VET_GROWTH_PER_LEVEL: 0.1,
      VET_GROWTH_MAX: 2,
      /** Trust a vet's visits add each cycle, up to what breeding needs with a little to spare. */
      VET_TRUST: 3,
      VET_TRUST_UP_TO: 60,

      /** Employees out in the park. For show: none of it changes what their work is worth. */
      WALK: {
        WALK_M_S: 1.5,
        TURN_RAD_S: 5,
        /** Climbing a fence, where there is no gate: how fast, how high, how far either side. */
        CLIMB_M_S: 0.7,
        CLIMB_LIFT_M: 0.95,
        FENCE_CLEAR_M: 0.5,
        /** What a route counts as cells walked: over a fence, through a prop's cell, wading. */
        CLIMB_COST: 14,
        PROP_COST: 4,
        WATER_COST: 5,
        /** How far from the middle of a trough or bin they stand. */
        PROP_REACH_M: 1.05,
        /** The gap between a creature's side and whoever is looking after it. */
        BESIDE_M: 0.46,
        /** Nobody picks a spot to work that is nearer than this to someone else's. */
        ELBOW_ROOM_M: 0.9,
        /** A creature further off than this has wandered away, and they go after it. */
        CREATURE_SLACK_M: 0.6,
        /** How long a creature waits for someone on their way to it. */
        HOLD_SECONDS: 12,
        PAUSE_SECONDS: 4,
        ARRIVE_M: 0.5,
        /** Beyond this they stand still, and beyond the second they aren't drawn. */
        MOVE_WITHIN_M: 60,
        DRAW_WITHIN_M: 110,
        SHADOW_WITHIN_M: 30,
        /** Nearer than this they glance at the player. */
        NOTICE_WITHIN_M: 5,
        /** How near, and how close to the middle of the view, to read who someone is. */
        READ_WITHIN_M: 9,
        READ_CONE: 0.94,
      },

      /**
       * Breeders' assistant (GDD 8, tier 5): hired for a pen with a breeding den. Every feeding
       * cycle they are paid, then, if a den is free, breed the pair of residents whose sample
       * offspring come closest to the player's target. Unpaid, they simply wait.
       */
      ASSISTANT: {
        HIRE_COST: 400,
        WAGE_PER_CYCLE: 5,
        /** Sample children per pair used to judge how close a pair gets to the target. */
        SAMPLES: 24,
      },
    },

    /**
     * Arena (GDD 11): derived combat stats and a deterministic auto-battler. Optional and never
     * required for progression; there is no permadeath. All values are tunable.
     */
    ARENA: {
      TEAM_SIZE: 3,
      MAX_ROUNDS: 40,
      BASE_HP: 60,
      BASE_DAMAGE: 8,
      /** Hits per action: 1 + one more per this many legs and arms, up to MAX_HITS. */
      LIMBS_PER_EXTRA_HIT: 4,
      MAX_HITS: 3,
      /** Rarity makes creatures tougher: x(1 + rarity x this) to hp and damage. */
      RARITY_BONUS: 0.5,
      /** Archetype wheel: each beats the next two, loses to the previous two. */
      TYPE_ADVANTAGE: 1.25,
      TYPE_DISADVANTAGE: 0.8,
      /** Specials from parts. */
      HORN_FIRST_STRIKE: 0.5,
      SPINE_REFLECT: 0.2,
      SCALE_DAMAGE_TAKEN: 0.85,
      WING_DODGE: 0.2,
      TAIL_SWEEP_SPLASH: 0.35,
      /** Temperament leanings. */
      AGGRESSIVE_DAMAGE: 1.15,
      SHY_DODGE: 0.15,
      TERRITORIAL_HP: 1.1,
      CURIOUS_SPEED: 1.1,
      PLAYFUL_CRIT: 0.15,
      CRIT_MULTIPLIER: 1.5,
      /** Ladder opponents: each rung is stronger. Coins for the first win on a rung, and after. */
      LADDER_RUNGS: 8,
      FIRST_WIN_COINS: 40,
      FIRST_WIN_COINS_PER_RUNG: 25,
      REPEAT_WIN_COINS: 4,
    },

    /** Contract Board (GDD 7.3): buyers who pay a premium for creatures with specific traits. */
    CONTRACTS: {
      BOARD_SLOTS: 4,
      /** Sim ticks a contract stays on the board before it is replaced. */
      DURATION_TICKS: 7200,
      /** Sim ticks before a fulfilled slot posts a new contract. */
      REPLACE_DELAY_TICKS: 120,
      /**
       * Reward = value of an ideal matching adult x SCALE x (BASE + PER_REQUIREMENT x requirements).
       * SCALE is large because a creature is worth far more as a producer than at market: a contract
       * has to beat what the bot loses by giving one up (see docs/BALANCE.md).
       */
      REWARD_SCALE: 8,
      REWARD_BASE: 1.15,
      REWARD_PER_REQUIREMENT: 0.35,
      /** How many requirements a contract has, by slot number (the last entry repeats). */
      REQUIREMENTS_BY_SLOT: [1, 2, 2, 3],
      /**
       * Harder asks as the park grows, by park tier (Settler, Keeper, Curator, Director, Legend;
       * the last entry repeats). EXTRA_REQUIREMENTS adds that many to every slot's count, as far
       * as the template has traits to ask for. MIN_RARITY lifts the template's rarity, and when
       * that makes it uncommon or better the contract always asks for that tier; the reward
       * rises with it, since it is the template's value.
       */
      BY_TIER: {
        EXTRA_REQUIREMENTS: [0, 0, 0, 1, 1],
        /** 0.4 is uncommon, 0.6 rare (RARITY_TIERS). */
        MIN_RARITY: [0, 0, 0, 0.4, 0.6],
        /**
         * Reward multiplier, so a harder ask is still worth breeding for. Without it the
         * breeding bot ends behind a hands-off one (see docs/BALANCE.md).
         */
        REWARD_MULTIPLIER: [1, 1, 1, 1.3, 1.5],
      },
    },

    /** Breeding (GDD 6): pairing rules, costs, timers and the odds preview. */
    BREEDING: {
      /** Sim ticks an egg takes to hatch. */
      GESTATION_TICKS: 300,
      /** Sim ticks a parent must rest after a litter before breeding again. */
      COOLDOWN_TICKS: 900,
      /** A parent must be at least this happy (0..100) and trusting, and not starving. */
      MIN_HAPPINESS: 50,
      MIN_TRUST: 40,
      /** Parents may differ by at most this many size classes (tiny..huge). */
      MAX_SIZE_GAP: 1,
      /** Coins to start a breeding, multiplied by 1 + COST_PER_TIER x the parents' average rarity tier. */
      BASE_COST: 40,
      COST_PER_TIER: 0.5,
      /** Chance a hatchling mutates a little, and how strongly (see `mutate`). */
      /**
       * Rarity ratchet: when both parents are at least `RARITY_LIFT_MIN_PARENT` rarity, the child's
       * rarity gets `RARITY_LIFT` added to the parents' average, so a line of good parents climbs.
       */
      RARITY_LIFT: 0.03,
      RARITY_LIFT_MIN_PARENT: 0.3,
      /**
       * Inbreeding (GDD 6.5). A creature's coefficient F is half the relatedness of its parents:
       * 0.25 for full siblings or parent x child, 0.125 for half siblings, and so on. Its
       * happiness can only reach (1 - F x HAPPINESS_PENALTY) of what its pen deserves, and the
       * rest it needs between litters grows by F x COOLDOWN_PENALTY.
       */
      INBREEDING: { HAPPINESS_PENALTY: 1.2, COOLDOWN_PENALTY: 4 },
      /** Of the mutations, the share that grow a part or colour neither parent had. */
      NEW_TRAIT_CHANCE: 0.4,
      MUTATION_CHANCE: 0.2,
      MUTATION_RATE: 0.12,
      /** How many example offspring the preview shows, and how many crossovers it samples for odds. */
      PREVIEW_CHILDREN: 3,
      PREVIEW_SAMPLES: 200,
      /** Stats a newborn starts with (0..100). */
      NEWBORN_STATS: { fullness: 70, happiness: 70, trust: 60 },
    },

    /** Codex: how species become known (GDD 9). */
    CODEX: {
      /** Photos of a wild species needed before its diet and habitat are revealed. */
      STUDY_PHOTOS_REQUIRED: 2,
    },

    /** Capturing wild creatures: trust from feeding, lures and the transport crate (GDD 10.2). */
    CAPTURE: {
      /** Trust (0..100) gained per feeding: the food's trust bonus x diet efficiency x this. */
      TRUST_FEED_SCALE: 2.5,
      /** How readily each temperament warms up to being fed. */
      TRUST_TEMPERAMENT_MULT: {
        shy: 0.6,
        curious: 1.2,
        playful: 1.2,
        aggressive: 0.5,
        territorial: 0.7,
      },
      /** Trust needed before a creature will enter a crate: base plus this per rarity tier. */
      TRUST_REQUIRED_BASE: 60,
      TRUST_REQUIRED_PER_TIER: 8,
      /**
       * Special conditions (GDD 10.2): founders at least this rare are elusive. They only come
       * out at night, so by day they cannot be seen, fed, baited or crated.
       */
      NIGHT_ONLY_MIN_RARITY: 0.8,
      /** On expeditions wild creatures are skittish: untended trust drains this much per second. */
      SKITTISH_TRUST_LOSS_PER_SEC: 0.25,
      /** How close the player must be to crate a creature, in metres. */
      CAPTURE_RANGE_M: 10,
      /** Coins for one transport crate. */
      CRATE_COST: 25,
      LURE: {
        DURATION_S: 30,
        RADIUS_M: 12,
        /** Trust per second for a creature in range, before multipliers. */
        TRUST_PER_SEC: 1.2,
        /** Lures draw shy creatures best; aggressive ones barely respond. */
        TEMPERAMENT_MULT: { shy: 1.6, curious: 1.2, playful: 1, aggressive: 0.4, territorial: 0.6 },
        /** Metres per second a lured creature drifts toward the bait. */
        PULL_SPEED_M_S: 1.5,
      },
    },

    /** Build mode: what each piece costs, and how aiming works. */
    BUILD: {
      COSTS: {
        /** Price of the first strip of land; later strips cost more (see LAND). */
        land: 150,
        fence: 3,
        tallFence: 6,
        gate: 10,
        trough: 20,
        hopper: 45,
        bin: 25,
        collector: 80,
        silo: 120,
        valve: 150,
        farm: 150,
        den: 60,
        toy: 15,
        shelter: 20,
        plant: 10,
        roof: 8,
        /** Digging one level of water: open ground to a shallow pond, shallow to deep. */
        pond: 15,
        /** Laying one cell of a different ground type (wetland, forest floor, rock ...). */
        ground: 4,
      },
      /**
       * Ground types the Ground tool lays, in the order repeated clicks on the tool cycle
       * through. Meadow is the park's own ground, so laying it puts a cell back to normal.
       */
      GROUND_TYPES: ['wetland', 'forest', 'rocky', 'crystal_cave', 'floating_islands', 'meadow'],
      /**
       * Resources some pieces cost as well as coins (GDD 7.4, decision Q2), so creature output
       * has a use besides selling. Fences, gates, troughs, the machines, plants, ponds and land
       * stay coin-only, so a new park can never get stuck for lack of output.
       */
      MATERIALS: {
        roof: { fibre: 2 },
        shelter: { fibre: 3 },
        toy: { down: 2 },
      },
      /** Resources for laying one cell of ground, by ground type (the rest are coin-only). */
      GROUND_MATERIALS: {
        crystal_cave: { shards: 2 },
      },
      /**
       * Market warning (Building materials 2): a sale that would leave too little for the
       * piece in hand warns first; a second sale of that resource within WARN_MS goes ahead.
       */
      MATERIAL_SALE: { WARN_MS: 4000 },
      /** Share of a piece's cost (coins and materials) returned when it is removed. */
      REFUND_FRACTION: 0.5,
      /** How far ahead (metres) the player can aim a placement. */
      MAX_REACH_M: 14,
      /** Aiming closer than this fraction of a cell to an edge selects that edge for removal. */
      EDGE_PICK_FRACTION: 0.3,
      /** The view from above in build mode (BuildCamera). */
      VIEW: {
        START_DISTANCE_M: 24,
        MIN_DISTANCE_M: 8,
        MAX_DISTANCE_M: 70,
        /** Camera tilt below the horizon, close in and zoomed right out. */
        NEAR_TILT_DEG: 42,
        FAR_TILT_DEG: 68,
        FOV_DEG: 45,
        /** The walking camera's field of view, which the swoop up starts from. */
        WALK_FOV_DEG: 70,
        /** How far past the build zone the camera may look. */
        MARGIN_M: 6,
        /** Opening the view from above, how far inside the zone it starts. */
        START_INSET_M: 6,
        /** How far short of its focus the camera aims, as a share of its distance (the bar is below). */
        AIM_SHORT: 0.12,
        SWOOP_S: 0.45,
        EASE_PER_S: 12,
        /** Keys and sticks: share of the viewing distance crossed per second, turns, zoom. */
        MOVE_PER_S: 0.9,
        TURN_RAD_PER_S: 1.8,
        ZOOM_PER_S: 1.6,
        /** Mouse: turning by dragging the right button, and one notch of the wheel. */
        TURN_RAD_PER_PX: 0.006,
        ZOOM_PER_WHEEL_PX: 0.0012,
        /** A press that moves less than this is a click, not a drag. */
        DRAG_SLOP_PX: 6,
        /** Most pieces drawn see-through at once (a whole zone of ground is 48 x 48). */
        MAX_PREVIEW_PIECES: 2400,
      },
      /**
       * Buying land (GDD 5.1, decision Q3). Each purchase pushes one side of the build zone out
       * by `STRIP_CELLS`. The n-th strip (counting from 0) costs `COSTS.land` x `PRICE_GROWTH`^n,
       * so land stays a coin sink for the whole game. The zone can't grow past the park's
       * buildings, plaza or railway, or more than `MAX_EXTENT_CELLS` from the centre.
       */
      LAND: { STRIP_CELLS: 2, PRICE_GROWTH: 1.3, MAX_EXTENT_CELLS: 24, AIM_REACH_CELLS: 4 },
    },

    /** Collector bins: how much output a pen can store before the rest is wasted. */
    PRODUCTION: {
      /** Units (all resource types combined) one collector bin holds. */
      BIN_CAPACITY_UNITS: 100,
      /** Units of each resource the player can carry without a silo. */
      INVENTORY_BASE_CAPACITY: 150,
      /** Extra units of each resource every resource silo adds (silos work park-wide). */
      SILO_CAPACITY: 500,
      /**
       * Auto-sell valve: while at least one valve stands, every production cycle sells a resource
       * as long as its price stays at or above `floor` x its base price. The player sets the floor.
       */
      AUTO_SELL: { DEFAULT_FLOOR: 0.7, MIN_FLOOR: 0.3, MAX_FLOOR: 1, FLOOR_STEP: 0.05 },
    },

    /** Care loop: feeding, hunger and mood. All values per feeding cycle unless noted. */
    CARE: {
      /** Fullness lost every feeding cycle. */
      FULLNESS_DECAY_PER_CYCLE: 20,
      /** Fullness gained from a complete meal (scaled down for a partial one). */
      FULLNESS_PER_MEAL: 25,
      /** A creature only eats when its fullness has dropped to this or below. */
      EAT_AT_OR_BELOW: 85,
      /**
       * A creature leaves trough food it digests worse than this: at 9% it would eat ten
       * servings for one serving's worth and empty the trough for everyone else.
       */
      MIN_TROUGH_EFFICIENCY: 0.25,
      /**
       * A creature takes a food it likes a little less (by up to this much diet efficiency) when
       * its favourite in the trough is another resident's favourite too, leaving it to them.
       */
      SHARE_FOOD_WITHIN: 0.2,
      /** Servings one trough holds. */
      TROUGH_CAPACITY_SERVINGS: 20,
      /** Servings one feeder hopper holds; it tops the pen's troughs up every cycle. */
      HOPPER_CAPACITY_SERVINGS: 80,
      /**
       * Food farms: each farm grows `SERVINGS_PER_CYCLE` servings every feeding cycle of the
       * cheap staple its pen's residents like best (only these foods can be farmed; meat, crystal
       * and energy stay in the store). The servings go to the troughs, then the hoppers.
       */
      FARM: { FOODS: ['berry', 'fish'], SERVINGS_PER_CYCLE: 1.5, MIN_EFFICIENCY: 0.5 },

      /** Happiness moves this far toward its target each cycle. */
      HAPPINESS_DRIFT_PER_CYCLE: 10,
      /** Target happiness for a creature with no closed pen (it is not looked after). */
      UNPENNED_HAPPINESS_TARGET: 30,
      /** Below this fullness the happiness target is halved. */
      HUNGRY_BELOW: 20,
      /** Extra happiness from a meal, as a share of the food's happiness x diet efficiency. */
      MEAL_HAPPINESS_SCALE: 0.3,
      /** Trust gained from a meal, as a share of the food's trust bonus x diet efficiency. */
      MEAL_TRUST_SCALE: 0.5,
    },

    /** Floor for diet efficiency when computing food use, so a bad match is costly but finite. */
    MIN_DIET_EFFICIENCY: 0.1,

    /**
     * Rarer creatures are pickier: a food's effectiveness is raised to the power
     * 1 + this * tierIndex, so a mismatch hurts more as rarity rises while a perfect
     * match (1.0) is unaffected (GDD 6.4).
     */
    DIET_PICKINESS_PER_TIER: 0.25,

    /** Pen floor space (square metres) each creature needs, by size. Huge is 8x tiny. */
    HABITAT_AREA_M2: { tiny: 4, small: 6, medium: 10, large: 20, huge: 32 },
  },

  /** Hub build grid and pen quality tuning (GDD section 5.2). */
  PARK: {
    /** Edge length of one build-grid cell in metres. */
    CELL_SIZE_M: 2,
    /** Build zone at the start, in inclusive cell coordinates (grows by purchase). */
    INITIAL_BOUNDS: { minX: -6, minZ: -6, maxX: 5, maxZ: 5 },

    /** Share of a pen's cells that must be water for a water-loving creature to be content. */
    WATER_FRACTION_REQUIRED: 0.15,
    /** Enrichment props (toys, shelters, plants) wanted per creature, by enrichment need. */
    ENRICHMENT_PROPS_PER_CREATURE: { low: 0, medium: 0.5, high: 1 },
    /** Score when the pen's enclosure falls 0, 1 or 2 levels short of what a creature needs. */
    ENCLOSURE_SHORTFALL_SCORE: [1, 0.4, 0],

    /** Weights of each requirement in the overall quality score (sum to 1). */
    QUALITY_WEIGHTS: {
      space: 0.2,
      water: 0.2,
      enclosure: 0.2,
      enrichment: 0.1,
      biome: 0.2,
      company: 0.1,
    },
    /** Score at or above which a requirement shows green / amber (below amber is red). */
    STATUS_THRESHOLDS: { good: 0.9, warn: 0.5 },
  },

  /** Choosing the one track a park keeps for good. */
  RAILWAY: {
    /** Random lines tried before settling for the best of them. About one in five is good. */
    LINES_TO_TRY: 40,
    /** The most a good line may turn within BEND_METRES, in degrees: no kinks or hairpins. */
    GENTLE_BEND_DEG: 75,
    BEND_METRES: 6,
  },

  /**
   * The park train. Distances are metres along the rails and speeds are at the default train speed;
   * a faster or slower setting plays the same motion faster or slower.
   */
  TRAIN: {
    /** Speed on the open line, and how briskly it gets there and slows for a bend or a halt. */
    CRUISE: 7,
    PULL_AWAY: 1.1,
    BRAKE: 1.2,
    /** Braking for someone on the line. */
    HARD_BRAKE: 4,
    /** Sideways pull allowed in a bend, in m/s². Only the sharper bends slow it down. */
    BEND_GRIP: 6,
    DWELL_SECONDS: 8,
    /** Gap left to whoever is on the line, and how far to the side of the rails still counts. */
    KEEP_CLEAR: 1.8,
    HALF_WIDTH: 1.25,
    /** How far ahead it looks, and how fast a creature trots off the line, in metres a second. */
    LOOK_AHEAD: 16,
    STEP_ASIDE: 2.6,
  },

  /**
   * Park tiers (GDD 15.1). A park reaches a tier once it meets every threshold of that tier:
   * net worth (coins plus what the creatures would sell for), species owned at some point
   * (from the codex) and pens built. A tier, once reached, is never lost. Settler is the start.
   * Set from the balance bot: it reaches Keeper in about 10 minutes, Curator in about 20,
   * Director within the hour and Legend in two to three hours; a person plays slower.
   */
  PARK_TIERS: [
    { id: 'settler', name: 'Settler', netWorth: 0, species: 0, pens: 0 },
    { id: 'keeper', name: 'Keeper', netWorth: 1500, species: 4, pens: 2 },
    { id: 'curator', name: 'Curator', netWorth: 12000, species: 15, pens: 4 },
    { id: 'director', name: 'Director', netWorth: 50000, species: 35, pens: 6 },
    { id: 'legend', name: 'Legend', netWorth: 110000, species: 60, pens: 9 },
  ],

  /**
   * What each park tier opens (GDD 15.1), beside the maps (each map's `unlock.tier`). Only new
   * purchases are gated: keepers already hired, pieces already built and maps already unlocked
   * stay, whatever the save's tier. The balance bot uses none of these, so its pace is unchanged.
   */
  TIER_UNLOCKS: {
    keepers: { tier: 'keeper', label: 'Keepers for your pens' },
    groomers: { tier: 'curator', label: 'Groomers' },
    silo: { tier: 'curator', label: 'Resource silos' },
    valve: { tier: 'curator', label: 'Auto-sell valves' },
    vets: { tier: 'director', label: 'Vets' },
    assistant: { tier: 'director', label: "Breeders' assistants" },
    masters: { tier: 'legend', label: 'Employee training with no limit' },
    contractSlot: { tier: 'legend', label: 'A fifth contract on the board' },
  },
} as const
