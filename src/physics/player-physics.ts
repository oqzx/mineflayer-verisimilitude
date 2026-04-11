import { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import { f32, f32mul, f32sub } from '../math/precision.js'
import { Vec3f } from '../math/vec3f.js'
import { CollisionWorld } from '../collision/world.js'
import { getPlayerBB, resolveCollisions, PLAYER_STEP_HEIGHT } from './resolver.js'
import type { EntityPhysicsState, PhysicsTickResult, MinecraftWorld } from '../types.js'

const GRAVITY = 0.08
const AIRDRAG = f32(1 - 0.02)
const AIRBORNE_INERTIA = 0.91
const WATER_INERTIA = 0.8
const LAVA_INERTIA = 0.5
const SOULSAND_SPEED = 0.4
const HONEY_SPEED = 0.4

export class PlayerPhysics {
  private readonly collision: CollisionWorld
  private readonly negligeableVelocity: number
  private readonly waterGravity: number
  private readonly lavaGravity: number

  constructor(mcData: IndexedData) {
    this.collision = new CollisionWorld(mcData)

    const minor = parseInt(mcData.version?.minecraftVersion?.split('.')[1] ?? '8', 10)
    this.negligeableVelocity = minor <= 8 ? 0.005 : 0.003

    if (this.collision.features.proportionalLiquidGravity) {
      this.waterGravity = GRAVITY / 16
      this.lavaGravity = GRAVITY / 4
    } else {
      this.waterGravity = 0.02
      this.lavaGravity = 0.02
    }
  }

  simulateTick(state: EntityPhysicsState, world: MinecraftWorld): PhysicsTickResult {
    let { pos, vel } = state

    const fullBB = getPlayerBB(pos)
    const velocityDown = vel.y < 0
    const waterBB = fullBB.contract(0.001, velocityDown ? 0.401 : 0.001, 0.001)
    const lavaBB = fullBB.contract(0.1, velocityDown ? 0.4 : 0, 0.1)

    const isInWater = this.collision.isInFluidBB(world, waterBB, this.collision.waterBlockIds)
    if (isInWater) {
      vel = this.collision.applyWaterCurrent(world, waterBB, vel)
    }
    const isInLava =
      !isInWater && this.collision.isInFluidBB(world, lavaBB, this.collision.lavaBlockIds)
    const isInWeb = this.collision.isInWeb(world, fullBB.contract(0.001, 0.001, 0.001))

    if (Math.abs(vel.x) < this.negligeableVelocity) vel = new Vec3f(0, vel.y, vel.z)
    if (Math.abs(vel.y) < this.negligeableVelocity) vel = new Vec3f(vel.x, 0, vel.z)
    if (Math.abs(vel.z) < this.negligeableVelocity) vel = new Vec3f(vel.x, vel.y, 0)

    if (isInWeb) {
      vel = new Vec3f(f32mul(vel.x, 0.25), f32mul(vel.y, 0.05), f32mul(vel.z, 0.25))
    }

    const collision = resolveCollisions(pos, vel, world, this.collision, PLAYER_STEP_HEIGHT)
    pos = collision.pos

    const newOnGround = collision.onGround

    const vx = collision.collidedX ? 0 : vel.x
    const vy = collision.collidedY ? 0 : vel.y
    const vz = collision.collidedZ ? 0 : vel.z
    vel = new Vec3f(vx, vy, vz)

    if (
      this.collision.features.velocityBlocksOnCollision &&
      (collision.collidedX || collision.collidedZ)
    ) {
      const blockAtFeet = world.getBlock(pos.floored().offset(0, -0.2, 0))
      if (blockAtFeet?.type === this.collision.soulsandId) {
        vel = new Vec3f(f32mul(vel.x, SOULSAND_SPEED), vel.y, f32mul(vel.z, SOULSAND_SPEED))
      } else if (blockAtFeet?.type === this.collision.honeyblockId) {
        vel = new Vec3f(f32mul(vel.x, HONEY_SPEED), vel.y, f32mul(vel.z, HONEY_SPEED))
      }
    }

    if (isInWeb) {
      vel = new Vec3f(0, 0, 0)
    } else if (isInWater) {
      const h = WATER_INERTIA
      vel = new Vec3f(
        f32mul(vel.x, h),
        f32mul(f32sub(vel.y, this.waterGravity), h),
        f32mul(vel.z, h),
      )
    } else if (isInLava) {
      vel = new Vec3f(
        f32mul(vel.x, LAVA_INERTIA),
        f32mul(f32sub(vel.y, this.lavaGravity), LAVA_INERTIA),
        f32mul(vel.z, LAVA_INERTIA),
      )
    } else {
      let inertia: number
      if (newOnGround) {
        const slip = this.collision.getSlipperiness(world, pos)
        inertia = f32(slip * 0.91)
      } else {
        inertia = AIRBORNE_INERTIA
      }
      vel = new Vec3f(
        f32mul(vel.x, inertia),
        f32mul(f32sub(vel.y, GRAVITY), AIRDRAG),
        f32mul(vel.z, inertia),
      )
    }

    if (this.collision.features.velocityBlocksOnTop && newOnGround) {
      const floored = pos.floored()
      const beneath = world.getBlock(new Vec3(floored.x, floored.y - 1, floored.z))
      if (beneath?.type === this.collision.soulsandId) {
        vel = new Vec3f(f32mul(vel.x, SOULSAND_SPEED), vel.y, f32mul(vel.z, SOULSAND_SPEED))
      } else if (beneath?.type === this.collision.honeyblockId) {
        vel = new Vec3f(f32mul(vel.x, HONEY_SPEED), vel.y, f32mul(vel.z, HONEY_SPEED))
      }
    }

    return {
      pos,
      vel,
      onGround: newOnGround,
      isCollidedHorizontally: collision.collidedX || collision.collidedZ,
      isInWater,
      isInLava,
      isInWeb,
    }
  }
}
