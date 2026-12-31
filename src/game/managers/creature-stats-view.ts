/**
 * What the creature stats page says about a creature
 *
 * What is shown depends on what the player can know. Their own creatures and the lab's are an open
 * book. A wild one, or a friend's, shows what can be seen by looking at it; what it eats, how it
 * wants to live, its genes and how it fights come once its species is studied in the codex (owned,
 * or photographed a few times), so finding out stays worth something.
 */

import { GAME_CONFIG } from '@core/constants'
import { ARCHETYPE_WHEEL, deriveCombatStats, typeMultiplier } from '@systems/arena'
import { requiresNight } from '@systems/capture'
import { reactionFor } from '@systems/care'
import { type Genome, generateSpeciesName, isSeaSwimmer } from '@systems/creatures/genome'
import { getCreatureEconomyProfile } from '@systems/economy'
import { FOOD_ITEMS } from '@systems/food'
import { creatureValue } from '@systems/market'
import { penLabel, scorePen } from '@systems/park'
import { outputPerCycle, temperamentNote } from '@systems/production'
import type { OwnedCreature } from '@systems/roster'
import type {
  CreatureStatsView,
  StatBar,
  StatRow,
  StatSection,
  StatTile,
} from '@ui/components/creature-stats'
import type { GameSystems } from '../SystemsCoordinator'
import type { CreatureSubject } from './creature-in-view'
import { penProblems } from './ToolBeltManager'

const { ECONOMY } = GAME_CONFIG
const { ARENA, AGE_STAGE_TICKS, TICK_SECONDS, PRODUCTION_CYCLE_TICKS } = ECONOMY

/** Happiness at which a creature makes its plain output, for one that has no mood of its own. */
const WELL_KEPT = 75
/** How many young are named before "and 3 more". */
const YOUNG_NAMED = 4

type Known = Pick<GameSystems, 'roster' | 'park' | 'breeding' | 'codex' | 'capture' | 'creatures'>

/** The page for a creature, or null once it is gone (sold or crated). */
export function creatureStatsView(
  systems: Known,
  subject: CreatureSubject,
  fromBook: boolean
): CreatureStatsView | null {
  if (subject.kind === 'owned') {
    const creature = systems.roster.get(subject.id)
    return creature ? { ...ownedView(systems, creature), fromBook } : null
  }
  const { genome } = subject.instance
  const species = generateSpeciesName(genome)
  const seen = { genome, bars: [], canReroll: false, fromBook, rarity: rarityOf(genome) }

  if (subject.kind === 'lab') {
    return {
      ...seen,
      key: `lab:${genome.seed}`,
      name: species,
      whose: 'In the lab',
      about: [bodyLine(genome), 'Grown to look at. It stays in the lab.'],
      tiles: wouldBeTiles(genome),
      sections: [
        homeSection(genome),
        arenaSection(genome),
        bodySection(genome),
        genesSection(genome),
      ],
      canReroll: true,
    }
  }

  const entry = systems.codex.get(genome.speciesId)
  const studied = entry?.studied === true
  const learned = studied
    ? [homeSection(genome), arenaSection(genome), bodySection(genome), genesSection(genome)]
    : []

  if (subject.kind === 'friend') {
    const { creature } = subject
    return {
      ...seen,
      key: `friend:${creature.id}`,
      name: creature.name,
      whose: "Your friend's",
      about: [...speciesLine(creature), `${bodyLine(genome)}, ${creature.ageStage}`],
      tiles: studied ? wouldBeTiles(genome) : UNKNOWN_TILES,
      sections: studied
        ? learned
        : [{ ...bodySection(genome), hint: 'Own or photograph one of these to learn the rest.' }],
    }
  }

  if (!systems.creatures.getCreatures().includes(subject.instance)) return null
  const rules = systems.capture.getSystem()
  const trust = rules.getTrust(subject.instance)
  const required = rules.getRequiredTrust(subject.instance)
  const left = Math.max(1, ECONOMY.CODEX.STUDY_PHOTOS_REQUIRED - (entry?.photos ?? 0))
  return {
    ...seen,
    key: `wild:${genome.seed}`,
    name: species,
    whose: 'Wild',
    about: [bodyLine(genome), ...(requiresNight(genome) ? ['Only comes out at night'] : [])],
    bars: [
      {
        label: 'Trust',
        share: (trust / required) * 100,
        text: trust >= required ? 'ready to crate' : `${Math.round(trust)} of ${required}`,
        tone: trust >= required ? 'good' : 'plain',
      },
    ],
    tiles: studied ? wouldBeTiles(genome) : UNKNOWN_TILES,
    sections: studied
      ? learned
      : [
          {
            ...bodySection(genome),
            hint: `Photograph it ${left === 1 ? 'once more' : `${left} times`} (T) to learn what it eats, how it wants to live, its genes and how it fights.`,
          },
        ],
  }
}

function ownedView(
  systems: Known,
  c: Readonly<OwnedCreature>
): Omit<CreatureStatsView, 'fromBook'> {
  const { roster, park } = systems
  const { genome } = c
  const pen = c.penId ? park.getPen(c.penId) : undefined
  const residents = c.penId ? roster.getByPen(c.penId) : []
  const care = (label: string, value: number): StatBar => ({
    label,
    share: value,
    text: String(Math.round(value)),
  })
  const makes = getCreatureEconomyProfile(genome).resource
  const context = pen && { props: pen.props, residents: residents.length }
  const units = pen && c.fullness > 0 ? perMinute(outputPerCycle({ ...c, pen: context })) : 0

  const home = homeSection(genome)
  const arena = arenaSection(genome)
  const sheltered = genome.temperament === 'shy' && (pen?.props.shelter ?? 0) > 0
  const note = sheltered
    ? 'shy: has a shelter to hide in'
    : context && temperamentNote(genome.temperament, context)
  if (note) {
    const nature = home.rows.find((r) => r.kind === 'fact' && r.label === 'Nature')
    if (nature?.kind === 'fact') nature.value = capital(note)
  }
  if (pen) {
    const suits = scorePen(pen, residents).occupants.find((o) => o.creatureId === c.id)
    if (suits) {
      const share = suits.quality * 100
      home.rows.unshift({
        kind: 'bar',
        label: 'Pen suits it',
        share,
        text: `${Math.round(share)}%`,
      })
      for (const problem of penProblems([suits.requirements])) {
        home.rows.splice(1, 0, { kind: 'fact', label: 'To fix', value: problem, tone: 'warn' })
      }
    }
  }

  const untilAdult = AGE_STAGE_TICKS.hatchling + AGE_STAGE_TICKS.juvenile - c.ageTicks
  const stage =
    c.ageStage === 'adult'
      ? 'adult'
      : `${c.ageStage}, adult in ${Math.ceil((untilAdult * TICK_SECONDS) / 60)} min`
  return {
    key: `owned:${c.id}`,
    name: c.name,
    whose: 'Yours',
    rarity: rarityOf(genome),
    about: [...speciesLine(c), `${bodyLine(genome)}, ${stage}`],
    genome,
    bars: [care('Fed', c.fullness), care('Mood', c.happiness), care('Trust', c.trust)],
    tiles: [
      { label: 'Worth', value: `🪙 ${creatureValue(c).toLocaleString('en-US')}` },
      units > 0
        ? { label: 'Makes', value: `${round1(units)} ${makes}`, detail: 'a minute', goods: makes }
        : { label: 'Makes', value: 'Nothing', detail: pen ? 'too hungry' : 'needs a closed pen' },
      {
        label: 'Lives in',
        value: c.penId ? penLabel(c.penId) : 'No pen',
        ...(c.penId && !pen ? { detail: 'the pen is open' } : {}),
      },
    ],
    sections: [
      home,
      c.ageStage === 'adult' ? arena : { ...arena, hint: 'Too young to fight yet.' },
      bodySection(genome),
      genesSection(genome),
      familySection(systems, c),
    ],
    canReroll: false,
  }
}

// ---- Sections --------------------------------------------------------------------------------

/** What it eats and the pen it wants. */
function homeSection(genome: Genome): StatSection {
  const { diet, habitat } = getCreatureEconomyProfile(genome)
  const named = (ids: string[]) => ids.map((id) => ({ id, name: FOOD_ITEMS[id].name }))
  const by = (reaction: string) =>
    diet.filter((d) => reactionFor(d.efficiency) === reaction).map((d) => d.foodId)
  const foods: StatRow[] = []
  for (const [label, reaction] of [
    ['Loves', 'loved'],
    ['Likes', 'liked'],
  ] as const) {
    const ids = by(reaction)
    if (ids.length > 0) foods.push({ kind: 'goods', label, goods: named(ids) })
  }
  if (foods.length === 0) {
    foods.push({ kind: 'goods', label: 'Eats', goods: named([diet[0].foodId]) })
  }
  const needs = [
    `${habitat.areaM2} m²`,
    ENCLOSURE[habitat.enclosure],
    ...(habitat.water === 'none'
      ? []
      : [`${isSeaSwimmer(genome) ? 'half its pen in ' : ''}${habitat.water} water`]),
  ]
  return {
    title: 'Food and home',
    rows: [
      ...foods,
      { kind: 'fact', label: 'Needs', value: needs.join(', ') },
      {
        kind: 'fact',
        label: 'Ground',
        value: capital(oneOf(habitat.biomes.map((b) => b.replaceAll('_', ' ')))),
      },
      { kind: 'fact', label: 'Nature', value: NATURE[genome.temperament] },
    ],
  }
}

/** The best any creature could be, so a bar shows how good this one is. */
const BEST = (() => {
  const sizes = Object.values(ECONOMY.SIZE_MULTIPLIER)
  const [smallest, biggest] = [Math.min(...sizes), Math.max(...sizes)]
  const rarity = 1 + ARENA.RARITY_BONUS
  return {
    health: ARENA.BASE_HP * biggest * 1.3 * rarity * ARENA.TERRITORIAL_HP,
    attack:
      ARENA.BASE_DAMAGE * (0.8 + biggest * 0.2) * rarity * ARENA.AGGRESSIVE_DAMAGE * ARENA.MAX_HITS,
    // Tiny, curious, with three pairs of wings and a tail (see deriveCombatStats).
    speed: (10 / (0.6 + smallest * 0.4) + 6 + 1) * ARENA.CURIOUS_SPEED,
  }
})()

function arenaSection(genome: Genome): StatSection {
  const s = deriveCombatStats(genome)
  const attack = s.damage * s.hits
  const bar = (label: string, value: number, best: number): StatRow => ({
    kind: 'bar',
    label,
    share: (value / best) * 100,
    text: String(Math.round(value)),
    tone: 'plain',
  })
  const beats = ARCHETYPE_WHEEL.filter((a) => typeMultiplier(genome.archetype, a) > 1)
  const pct = (n: number) => `${Math.round(n * 100)}%`
  const tags: Array<[boolean, string]> = [
    [s.firstStrike > 0, `First hit +${pct(s.firstStrike)}`],
    [s.reflect > 0, `Throws back ${pct(s.reflect)}`],
    [s.damageTaken < 1, `Takes ${pct(1 - s.damageTaken)} less`],
    [s.splash > 0, 'Hits two at once'],
    [s.dodge > 0, `Dodges ${pct(s.dodge)}`],
    [s.crit > 0, `Lucky hits ${pct(s.crit)}`],
  ]
  return {
    title: 'In the arena',
    rows: [
      bar('Health', s.maxHp, BEST.health),
      bar('Attack', attack, BEST.attack),
      bar('Speed', s.speed, BEST.speed),
      { kind: 'fact', label: 'Beats', value: capital(beats.join(' and ')) },
    ],
    tags: tags.filter(([has]) => has).map(([, text]) => text),
  }
}

/** What anyone can see by looking at it. */
function bodySection(genome: Genome): StatSection {
  const { wings, tails, horns, ears, antennae, spines } = genome
  const many = (n: number, one: string) => (n === 1 ? capital(one) : `${n} ${one}s`)
  const tags: Array<[number | boolean, string]> = [
    [wings.pairs, wings.pairs > 1 ? `${wings.pairs} pairs of wings` : 'Wings'],
    [tails.count, many(tails.count, 'tail')],
    [horns.count, horns.type === 'antler' ? 'Antlers' : many(horns.count, 'horn')],
    [ears.count, 'Ears'],
    [antennae.count, 'Antennae'],
    [spines.count, 'Spines'],
    [genome.furTufts, 'Fur'],
    [genome.scales, 'Scales'],
  ]
  return {
    title: 'Body',
    rows: [
      { kind: 'fact', label: 'Shape', value: `${PLAN[genome.bodyPlan]}, ${genome.bodyType}` },
      { kind: 'fact', label: 'Coat', value: COAT[genome.pattern] },
    ],
    tags: tags.filter(([has]) => Boolean(has)).map(([, text]) => text),
  }
}

/** What its young can inherit, each 0 to 100. */
function genesSection(genome: Genome): StatSection {
  const { genes, head } = genome
  const shown: Array<[boolean, string, number]> = [
    [true, 'Rarity', genome.rarity],
    [true, 'Girth', genes.girth],
    [true, 'Length', genes.length],
    [head.present, 'Head', genes.head],
    [head.eyeCount > 0, 'Eyes', genes.eye],
    [genome.limbSets.length > 0, 'Limbs', genes.limb],
    [genome.tails.count > 0, 'Tail', genes.tail],
    [genome.wings.pairs > 0, 'Wings', genes.wing],
  ]
  return {
    title: 'Genes',
    paired: true,
    rows: shown
      .filter(([has]) => has)
      .map(([, label, value]) => ({
        kind: 'bar',
        label,
        share: value * 100,
        text: String(Math.round(value * 100)),
        tone: 'plain',
      })),
  }
}

function familySection({ roster, breeding }: Known, c: Readonly<OwnedCreature>): StatSection {
  const link = (o: Readonly<OwnedCreature>) => ({ id: o.id, name: o.name })
  const rows: StatRow[] = []
  if (c.parentIds) {
    const parents = roster.getParents(c.id)
    const gone = c.parentIds.length - parents.length
    rows.push({
      kind: 'link',
      label: 'Parents',
      links: parents.map(link),
      ...(gone > 0
        ? { rest: gone === 1 ? 'one has left the park' : 'Both have left the park' }
        : {}),
    })
    rows.push({ kind: 'fact', label: 'Generation', value: String(c.generation) })
  } else {
    rows.push({ kind: 'fact', label: 'Born', value: 'In the wild' })
  }
  if (c.inbreeding > 0) {
    rows.push({
      kind: 'fact',
      label: 'Inbred',
      value: `${Math.round(c.inbreeding * 100)}%, so harder to please`,
      tone: 'warn',
    })
  }
  const young = roster.getChildren(c.id)
  if (young.length > 0) {
    const more = young.length - YOUNG_NAMED
    rows.push({
      kind: 'link',
      label: 'Young',
      links: young.slice(0, YOUNG_NAMED).map(link),
      ...(more > 0 ? { rest: `and ${more} more` } : {}),
    })
  }
  const [why] = breeding.checkParent(c.id)
  rows.push({
    kind: 'fact',
    label: 'Breeding',
    value: why ?? 'Ready',
    ...(why ? {} : { tone: 'good' as const }),
  })
  return { title: 'Family', rows }
}

// ---- Words -------------------------------------------------------------------------------------

/** The same for a species that isn't studied yet: there is something to find out. */
const UNKNOWN_TILES: StatTile[] = [
  { label: 'Worth', value: '?' },
  { label: 'Would make', value: '?' },
]

/** Worth and output for one that isn't the player's: a grown one, well kept. */
function wouldBeTiles(genome: Genome): StatTile[] {
  const adult = { genome, ageStage: 'adult' as const }
  const units = perMinute(outputPerCycle({ ...adult, happiness: WELL_KEPT }))
  const { resource } = getCreatureEconomyProfile(genome)
  return [
    { label: 'Worth', value: `🪙 ${creatureValue(adult).toLocaleString('en-US')}` },
    {
      label: 'Would make',
      value: `${round1(units)} ${resource}`,
      detail: 'a minute, well kept',
      goods: resource,
    },
  ]
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const oneOf = (words: string[]) =>
  [words.slice(0, -1).join(', '), words.at(-1)].filter(Boolean).join(' or ')
const round1 = (n: number) => String(Math.round(n * 10) / 10)
const perMinute = (perCycle: number) => (perCycle * 60) / (PRODUCTION_CYCLE_TICKS * TICK_SECONDS)
const rarityOf = (g: Genome) => getCreatureEconomyProfile(g).rarity.name
const bodyLine = (g: Genome) => `${capital(g.size)} ${g.archetype}`
/** The species, unless the creature still goes by it. */
const speciesLine = (c: Readonly<OwnedCreature>) => {
  const species = generateSpeciesName(c.genome)
  return species === c.name ? [] : [species]
}

const ENCLOSURE = { fenced: 'a fence', tall: 'a tall fence', roofed: 'a roof' } as const

const NATURE: Record<Genome['temperament'], string> = {
  shy: 'Shy: wants a shelter to hide in',
  curious: 'Curious: wants different things to look at',
  playful: 'Playful: wants a toy',
  territorial: 'Territorial: lives only with its own kind',
  aggressive: 'Aggressive: has to live alone',
}

const PLAN: Record<Genome['bodyPlan'], string> = {
  quadruped: 'Four legs',
  biped: 'Two legs',
  hexapod: 'Six legs',
  serpent: 'Snake',
  winged_biped: 'Two legs and wings',
  swimmer: 'Fish',
  floater: 'Drifter',
  cluster: 'Hovering cluster',
  ray: 'Ray',
  jelly: 'Jellyfish',
  octopus: 'Octopus',
  squid: 'Squid',
  nautilus: 'Nautilus',
  crab: 'Crab',
  turtle: 'Turtle',
  plesiosaur: 'Long-necked swimmer',
  seahorse: 'Seahorse',
  eel: 'Eel',
  angler: 'Anglerfish',
  radiodont: 'Ancient hunter',
}

const COAT: Record<Genome['pattern'], string> = {
  solid: 'Plain',
  spots: 'Spots',
  stripes: 'Stripes',
  gradient: 'Fading colours',
  patches: 'Patches',
  tiger: 'Tiger stripes',
  leopard: 'Leopard spots',
}
