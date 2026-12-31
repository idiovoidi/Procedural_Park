import { WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import { type Genome, generateGenome } from '@systems/creatures/genome'
import { type Senses, WildOne } from '@systems/encounter'
import { describe, expect, it } from 'vitest'
import { arrowDamage, newHandlings, pelletDamage, weigh } from './index'

const { spear, thumper, rifle } = WEAPONS
const STEP = 1 / 30
const WALK = 6
/** How far off each weapon is used, and how often a shot lands for someone who can aim a bit. */
const PLAY: Record<WeaponId, { from: number; hits: number }> = {
  spear: { from: 2.4, hits: 1 },
  bow: { from: 15, hits: 0.75 },
  thumper: { from: 4.5, hits: 0.8 },
  rifle: { from: 13, hits: 0.75 },
}

/** The player alone with one weapon against one wild creature, on open ground. */
function duel(genome: Genome, id: WeaponId, seconds = 90) {
  const wild = new WildOne(genome)
  const weapon = newHandlings()[id]
  const { from, hits } = PLAY[id]
  const at = { wild: { x: 0, z: 0 }, player: { x: 0, z: from + 2 } }
  let facing = Math.PI
  let [t, landed, shots, sparks, sidestep] = [0, 0, 0, 0, 0]
  for (; t < seconds && wild.getMood() !== 'wornOut'; t += STEP) {
    const senses: Senses = {
      self: at.wild,
      facing,
      player: at.player,
      running: false,
      threat: true,
      foe: null,
      canStand: () => true,
    }
    const move = wild.step(STEP, senses)
    at.wild.x += Math.sin(move.heading) * move.pace * STEP
    at.wild.z += Math.cos(move.heading) * move.pace * STEP
    facing = move.face
    for (const event of wild.takeEvents()) if (event === 'charged') sidestep = 0.6

    const [dx, dz] = [at.wild.x - at.player.x, at.wild.z - at.player.z]
    const gap = Math.hypot(dx, dz)
    const go = Math.max(-WALK, Math.min(WALK, (gap - from) * 4)) * STEP
    at.player.x += (dx / gap) * go
    at.player.z += (dz / gap) * go
    sidestep -= STEP
    if (sidestep > 0) at.player.x += WALK * STEP

    // Hold until there is something to let go of, then again
    if (id === 'bow' ? weapon.drawn() >= 1 : id !== 'rifle') weapon.release()
    const near = gap < (id === 'spear' ? spear.REACH_M : from * 2)
    if (near) weapon.press()
    else weapon.release()
    weapon.update(STEP)
    for (const act of weapon.takeActs()) {
      if (act.type !== 'thrust' && act.type !== 'loose' && act.type !== 'shot') continue
      shots++
      if (landed + 1 > shots * hits) continue
      landed++
      const base =
        act.type === 'thrust'
          ? spear.THRUST
          : act.type === 'loose'
            ? arrowDamage(act.draw)
            : id === 'thumper'
              ? pelletDamage(gap) * thumper.PELLETS * 0.8
              : rifle.DAMAGE
      wild.strike(weigh(base, wild).damage, at.player, at.wild)
      if (id === 'thumper') wild.stagger(thumper.STAGGER_S)
      if (id === 'rifle' && ++sparks % rifle.STUN_SPARKS === 0) wild.stagger(rifle.STUN_S)
    }
  }
  return { won: wild.getMood() === 'wornOut', seconds: t, shots }
}

const IDS = Object.keys(PLAY) as WeaponId[]
const TEMPERS = ['shy', 'curious', 'playful', 'aggressive', 'territorial'] as const
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
const bouts = (id: WeaponId, rarity: number, temperament: Genome['temperament']) => {
  const all = Array.from({ length: 30 }, (_, i) =>
    duel({ ...generateGenome(i * 7 + 3), rarity, temperament }, id)
  )
  return {
    won: mean(all.map((r) => (r.won ? 1 : 0))),
    seconds: mean(all.map((r) => r.seconds)),
    shots: mean(all.map((r) => r.shots)),
  }
}

describe('one player, one weapon, one wild creature', () => {
  if (process.env.WEAPON_REPORT)
    it('report', () => {
      for (const rarity of [0.1, 0.95])
        for (const id of IDS)
          console.log(
            rarity,
            id,
            TEMPERS.map((t) => {
              const r = bouts(id, rarity, t)
              return `${t} ${Math.round(r.won * 100)}% ${r.seconds.toFixed(1)}s ${r.shots.toFixed(0)}`
            }).join(' | ')
          )
    })
  it('wears a common one down in ten seconds or more, whatever is in hand', () => {
    for (const id of IDS)
      for (const temperament of TEMPERS) {
        const { won, seconds } = bouts(id, 0.1, temperament)
        expect(won, `${id} ${temperament}`).toBeGreaterThan(0.75)
        expect(seconds, `${id} ${temperament}`).toBeGreaterThan(8)
      }
  })

  it('takes much longer against a legendary one', () => {
    for (const id of IDS)
      expect(bouts(id, 0.95, 'aggressive').seconds).toBeGreaterThan(
        bouts(id, 0.1, 'aggressive').seconds * 1.25
      )
  })

  it('leaves the spear for the ones that come at you, and the others for the ones that run', () => {
    const chase = bouts('spear', 0.1, 'shy').seconds
    expect(chase).toBeGreaterThan(bouts('spear', 0.1, 'aggressive').seconds * 2)
    for (const id of ['bow', 'thumper', 'rifle'] as const)
      expect(bouts(id, 0.1, 'shy').seconds).toBeLessThan(chase * 0.7)
  })
})
