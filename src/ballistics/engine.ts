import type { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import { f32, f32add, f32sub, f32mul, f32div } from '../math/precision.js'
import { Vec3f } from '../math/vec3f.js'
import { AABB } from '../math/aabb.js'
import { CollisionWorld } from '../collision/world.js'
import { getArrowParams } from './params.js'
import type {
  BallisticsParams,
  ProjectileState,
  ProjectileTickResult,
  TrajectoryResult,
  MinecraftWorld,
} from '../types.js'

const PROJECTILE_HALF_SIZE = 0.25
const TICK_DURATION = 0.05
const STEP_SIZE = 0.05
const VOID_Y = -64

export class BallisticsEngine {
  private readonly collision: CollisionWorld
  private readonly params: BallisticsParams

  constructor(mcData: IndexedData, params?: BallisticsParams) {
    this.collision = new CollisionWorld(mcData)
    this.params = params ?? getArrowParams(mcData)
  }

  simulateTick(state: ProjectileState, world: MinecraftWorld): ProjectileTickResult {
    let pos = state.pos.clone()
    let vel = state.vel.clone()

    const steps = Math.max(1, Math.ceil(vel.length() / STEP_SIZE))
    const delta = vel.scale(1 / steps)

    for (let i = 0; i < steps; i++) {
      const nextPos = pos.add(delta)
      const sweptBB = this.sweptProjectileBB(pos, nextPos)
      if (this.collision.getCollisionBoxes(world, sweptBB).length > 0) {
        return {
          pos,
          vel: new Vec3f(0, 0, 0),
          inWater: false,
          inLava: false,
          inWeb: false,
          hit: true,
        }
      }
      pos = nextPos
    }

    const pointBB = this.projectileBB(pos)
    const isInWeb = this.collision.isInWeb(world, pointBB)
    const isInWater =
      !isInWeb && this.collision.isInFluidBB(world, pointBB, this.collision.waterBlockIds)
    const isInLava =
      !isInWeb &&
      !isInWater &&
      this.collision.isInFluidBB(world, pointBB, this.collision.lavaBlockIds)

    if (isInWeb) {
      vel = new Vec3f(0, 0, 0)
    } else if (isInWater) {
      vel = this.applyDragAndGravity(
        vel,
        this.params.waterDrag,
        this.params.waterGravity,
        this.params.gravityThenDrag,
      )
    } else if (isInLava) {
      vel = this.applyDragAndGravity(
        vel,
        this.params.lavaDrag,
        this.params.lavaGravity,
        this.params.gravityThenDrag,
      )
    } else {
      vel = this.applyDragAndGravity(
        vel,
        this.params.drag,
        this.params.gravity,
        this.params.gravityThenDrag,
      )
    }

    return { pos, vel, inWater: isInWater, inLava: isInLava, inWeb: isInWeb, hit: false }
  }

  private applyDragAndGravity(
    vel: Vec3f,
    drag: number,
    gravity: number,
    gravityThenDrag: boolean,
  ): Vec3f {
    const d = f32(drag)
    const g = f32(gravity)
    if (gravityThenDrag) {
      return new Vec3f(f32mul(vel.x, d), f32mul(f32sub(vel.y, g), d), f32mul(vel.z, d))
    }
    return new Vec3f(f32mul(vel.x, d), f32sub(f32mul(vel.y, d), g), f32mul(vel.z, d))
  }

  generateTrajectory(
    origin: Vec3,
    yaw: number,
    pitch: number,
    maxTicks: number,
    world: MinecraftWorld,
  ): TrajectoryResult {
    const cosPitch = f32(Math.cos(pitch))
    const vel = new Vec3f(
      f32mul(this.params.initialVelocity, f32mul(-f32(Math.sin(yaw)), cosPitch)),
      f32mul(this.params.initialVelocity, f32(Math.sin(pitch))),
      f32mul(this.params.initialVelocity, f32mul(f32(Math.cos(yaw)), cosPitch)),
    )

    const positions: Vec3f[] = [Vec3f.fromVec3(origin)]
    const velocities: Vec3f[] = [vel.clone()]
    const tickTimes: number[] = [0]

    let simState: ProjectileState = {
      pos: Vec3f.fromVec3(origin),
      vel,
      inWater: false,
      inLava: false,
      inWeb: false,
    }

    for (let tick = 1; tick <= maxTicks; tick++) {
      const result = this.simulateTick(simState, world)
      positions.push(result.pos.clone())
      velocities.push(result.vel.clone())
      tickTimes.push(tick * TICK_DURATION)

      if (result.hit || result.pos.y < VOID_Y || result.vel.length() < 0.001) break

      simState = result
    }

    return { positions, velocities, tickTimes }
  }

  interpolatePosition(positions: Vec3f[], tickTimes: number[], time: number): Vec3f {
    const firstPos = positions[0]
    const lastPos = positions[positions.length - 1]
    const firstTime = tickTimes[0]
    const lastTime = tickTimes[tickTimes.length - 1]

    if (!firstPos || !lastPos || firstTime === undefined || lastTime === undefined) {
      return new Vec3f(0, 0, 0)
    }

    if (time <= firstTime) return firstPos
    if (time >= lastTime) return lastPos

    let lo = 0
    let hi = tickTimes.length - 1
    while (lo < hi - 1) {
      const mid = Math.floor((lo + hi) / 2)
      if ((tickTimes[mid] ?? 0) <= time) lo = mid
      else hi = mid
    }

    const tLo = tickTimes[lo] ?? 0
    const tHi = tickTimes[hi] ?? 0
    const p0 = positions[lo]
    const p1 = positions[hi]
    if (!p0 || !p1) return firstPos

    const alpha = f32div(f32sub(time, tLo), f32sub(tHi, tLo))
    return new Vec3f(
      f32add(p0.x, f32mul(f32sub(p1.x, p0.x), alpha)),
      f32add(p0.y, f32mul(f32sub(p1.y, p0.y), alpha)),
      f32add(p0.z, f32mul(f32sub(p1.z, p0.z), alpha)),
    )
  }

  private projectileBB(pos: Vec3f): AABB {
    const h = PROJECTILE_HALF_SIZE
    return new AABB(
      f32sub(pos.x, h),
      f32sub(pos.y, h),
      f32sub(pos.z, h),
      f32add(pos.x, h),
      f32add(pos.y, h),
      f32add(pos.z, h),
    )
  }

  private sweptProjectileBB(from: Vec3f, to: Vec3f): AABB {
    const h = PROJECTILE_HALF_SIZE
    return new AABB(
      Math.min(from.x, to.x) - h,
      Math.min(from.y, to.y) - h,
      Math.min(from.z, to.z) - h,
      Math.max(from.x, to.x) + h,
      Math.max(from.y, to.y) + h,
      Math.max(from.z, to.z) + h,
    )
  }
}
