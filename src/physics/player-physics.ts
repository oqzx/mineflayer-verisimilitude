import type { IndexedData } from 'minecraft-data'
import { f32mul, f32sub } from '../math/precision'
import { Vec3f } from '../math/vec3f'
import { CollisionWorld } from '../collision/world'
import { getPlayerBB, resolveCollisions, checkOnGround } from './resolver'
import type { EntityPhysicsState, PhysicsTickResult, MinecraftWorld } from '../types'

const GRAVITY = 0.08
const AIR_DRAG = 0.98
const GROUND_FRICTION_FACTOR = 0.91
const FLUID_DRAG_WATER = 0.8
const FLUID_DRAG_LAVA = 0.5
const FLUID_GRAVITY = 0.02

export class PlayerPhysics {
  private readonly collision: CollisionWorld

  constructor(mcData: IndexedData) {
    this.collision = new CollisionWorld(mcData)
  }

  simulateTick(state: EntityPhysicsState, world: MinecraftWorld, dt: number): PhysicsTickResult {
    let { pos, vel, onGround } = state

    const inWater = this.collision.isInFluid(world, pos, this.collision.waterBlockIds)
    const inLava = !inWater && this.collision.isInFluid(world, pos, this.collision.lavaBlockIds)
    const inWeb = this.collision.isInWeb(world, pos)

    if (inWeb) {
      vel = new Vec3f(0, 0, 0)
    } else if (inWater || inLava) {
      const drag = inWater ? FLUID_DRAG_WATER : FLUID_DRAG_LAVA
      vel = new Vec3f(
        f32mul(vel.x, drag),
        f32sub(f32mul(vel.y, drag), f32mul(FLUID_GRAVITY, dt / 0.05)),
        f32mul(vel.z, drag),
      )
    } else if (!onGround) {
      const airFriction = Math.pow(GROUND_FRICTION_FACTOR, dt / 0.05)
      vel = new Vec3f(
        f32mul(vel.x, airFriction),
        f32sub(f32mul(vel.y, Math.pow(AIR_DRAG, dt / 0.05)), f32mul(GRAVITY, dt / 0.05)),
        f32mul(vel.z, airFriction),
      )
    } else {
      const slipperiness = this.collision.getSlipperiness(world, pos)
      const friction = Math.pow(f32mul(slipperiness, GROUND_FRICTION_FACTOR), dt / 0.05)
      vel = new Vec3f(f32mul(vel.x, friction), vel.y, f32mul(vel.z, friction))
    }

    pos = resolveCollisions(pos, vel.scale(dt), world, this.collision)
    onGround = checkOnGround(world, pos, vel, this.collision)

    return { pos, vel, onGround }
  }

  getPlayerBB = getPlayerBB
}
