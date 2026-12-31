/**
 * The flight of a thrown crate, a net or a dart. The line shown while aiming and the throw itself
 * take the same steps, so it goes exactly where the line said (unless the creature has moved).
 */

import { ENCOUNTER } from '@core/constants/encounter-config'

const { THROW, FLIGHT } = ENCOUNTER

export type Missile = keyof typeof FLIGHT

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface Flight {
  what: Missile
  at: Point3
  velocity: Point3
  seconds: number
}

/** An upright capsule: the space a creature fills. */
export interface Body {
  x: number
  z: number
  /** Heights of its lowest and highest point. */
  low: number
  high: number
  radius: number
}

/** Throw from `from` along `look` (a unit vector), lifted by the loft. */
export function launch(from: Point3, look: Point3, what: Missile = 'crate'): Flight {
  const flat = Math.hypot(look.x, look.z)
  const pitch = Math.min(1.45, Math.atan2(look.y, flat) + FLIGHT[what].LOFT_RAD)
  const along = flat > 1e-6 ? 1 / flat : 0
  const v = FLIGHT[what].SPEED_M_S
  return {
    what,
    at: { ...from },
    velocity: {
      x: look.x * along * Math.cos(pitch) * v,
      y: Math.sin(pitch) * v,
      z: look.z * along * Math.cos(pitch) * v,
    },
    seconds: 0,
  }
}

function touches(p: Point3, body: Body, assist: number): boolean {
  const reach = body.radius + assist
  if (Math.hypot(p.x - body.x, p.z - body.z) > reach) return false
  return p.y > body.low - assist && p.y < body.high + assist
}

export type Landing<T> = { on: 'creature'; target: T } | { on: 'ground' } | { on: 'nothing' }

/** One small step of the flight. Null while it is still in the air. */
export function flyStep<T>(
  flight: Flight,
  groundAt: (x: number, z: number) => number,
  bodies: Iterable<readonly [T, Body]>
): Landing<T> | null {
  const dt = THROW.STEP_S
  const { at, velocity } = flight
  const { GRAVITY_M_S2: g, ASSIST_M: assist } = FLIGHT[flight.what]
  at.x += velocity.x * dt
  at.y += velocity.y * dt - 0.5 * g * dt * dt
  at.z += velocity.z * dt
  velocity.y -= g * dt
  flight.seconds += dt
  for (const [target, body] of bodies)
    if (touches(at, body, assist)) return { on: 'creature', target }
  const ground = groundAt(at.x, at.z)
  if (at.y <= ground) {
    at.y = ground
    return { on: 'ground' }
  }
  return flight.seconds >= THROW.MAX_FLIGHT_S ? { on: 'nothing' } : null
}

export interface Path<T> {
  points: Point3[]
  landing: Landing<T>
}

/** The whole flight ahead of time, with a point every `every` steps. */
export function predict<T>(
  from: Point3,
  look: Point3,
  groundAt: (x: number, z: number) => number,
  bodies: ReadonlyArray<readonly [T, Body]>,
  what: Missile = 'crate',
  every = 2
): Path<T> {
  const flight = launch(from, look, what)
  const points: Point3[] = [{ ...flight.at }]
  for (let i = 1; ; i++) {
    const landing = flyStep(flight, groundAt, bodies)
    if (landing || i % every === 0) points.push({ ...flight.at })
    if (landing) return { points, landing }
  }
}
