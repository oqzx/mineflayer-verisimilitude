import type { Vec3 } from 'vec3'
import type { Vec3f } from './math/vec3f.js'
import type { Matrix } from './math/matrix.js'

export interface MinecraftBlock {
  type: number
  name: string
  boundingBox: 'block' | 'empty'
  shapes: number[][]
  position: Vec3
  metadata: number
  getProperties(): Record<string, unknown>
}

export interface MinecraftWorld {
  getBlock(pos: Vec3): MinecraftBlock | null
}

export interface PhysicsTickResult {
  pos: Vec3f
  vel: Vec3f
  onGround: boolean
  isCollidedHorizontally: boolean
  isInWater: boolean
  isInLava: boolean
  isInWeb: boolean
}

export interface EntityPhysicsState {
  pos: Vec3f
  vel: Vec3f
  onGround: boolean
  isCollidedHorizontally: boolean
  isInWater: boolean
  isInLava: boolean
  isInWeb: boolean
  sneaking: boolean
  sprinting: boolean
  jumpTicks: number
  moveForward: number
  moveStrafe: number
  yaw: number
}

export interface ProjectileState {
  pos: Vec3f
  vel: Vec3f
  inWater: boolean
  inLava: boolean
  inWeb: boolean
}

export interface ProjectileTickResult extends ProjectileState {
  hit: boolean
}

export interface TrajectoryResult {
  positions: Vec3f[]
  velocities: Vec3f[]
  tickTimes: number[]
}

export interface IMMModel {
  Q: Matrix
}

export interface BallisticsParams {
  initialVelocity: number
  drag: number
  gravity: number
  gravityThenDrag: boolean
  waterDrag: number
  lavaDrag: number
  waterGravity: number
  lavaGravity: number
}

export interface ResolvedAim {
  yaw: number
  pitch: number
  flightTicks: number
  impactPosition: Vec3
}

export interface AimResult extends ResolvedAim {
  weaponName: string
  knockbackDirection?: Vec3
}

export interface AimSolverConfig {
  bridgeKnockbackEnabled?: boolean
}
