/**
 * Camera system types
 */

export type CameraMode = 'ride' | 'freeroam'

/** What the player asks of their arms and legs this frame. Axes run -1 to 1, angles in radians. */
export interface SwimWish {
  forward: number
  right: number
  /** Straight up or down. */
  rise: number
  fast: boolean
  yaw: number
  pitch: number
}
