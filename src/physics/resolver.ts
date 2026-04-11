import { f32add, f32sub } from '../math/precision'
import { Vec3f } from '../math/vec3f'
import { AABB } from '../math/aabb'
import type { CollisionWorld } from '../collision/world'
import type { MinecraftWorld } from '../types'

export const PLAYER_HALF_WIDTH = 0.3
export const PLAYER_HEIGHT = 1.8

export function getPlayerBB(pos: Vec3f): AABB {
  const w = PLAYER_HALF_WIDTH
  return new AABB(
    f32sub(pos.x, w),
    pos.y,
    f32sub(pos.z, w),
    f32add(pos.x, w),
    f32add(pos.y, PLAYER_HEIGHT),
    f32add(pos.z, w),
  )
}

export function resolveCollisions(
  pos: Vec3f,
  delta: Vec3f,
  world: MinecraftWorld,
  collision: CollisionWorld,
): Vec3f {
  const bb = getPlayerBB(pos)
  let dx = delta.x
  let dy = delta.y
  let dz = delta.z

  const boxes = collision.getCollisionBoxes(
    world,
    bb.expand(Math.abs(dx), Math.abs(dy), Math.abs(dz)),
  )

  for (const box of boxes) dy = resolveAxis(bb, box, dy, 'y')
  const afterY = bb.offset(0, dy, 0)

  for (const box of boxes) dx = resolveAxis(afterY, box, dx, 'x')
  const afterX = afterY.offset(dx, 0, 0)

  for (const box of boxes) dz = resolveAxis(afterX, box, dz, 'z')

  return new Vec3f(f32add(pos.x, dx), f32add(pos.y, dy), f32add(pos.z, dz))
}

export function checkOnGround(
  world: MinecraftWorld,
  pos: Vec3f,
  vel: Vec3f,
  collision: CollisionWorld,
): boolean {
  if (vel.y > 0) return false
  const bb = getPlayerBB(pos)
  const probe = new AABB(bb.minX, bb.minY - 0.001, bb.minZ, bb.maxX, bb.minY, bb.maxZ)
  return collision
    .getCollisionBoxes(world, probe)
    .some((box) => box.maxY <= bb.minY + 1e-4 && box.maxY >= pos.y - 0.2)
}

function resolveAxis(bb: AABB, other: AABB, d: number, axis: 'x' | 'y' | 'z'): number {
  if (axis === 'y') {
    if (other.maxX <= bb.minX || other.minX >= bb.maxX) return d
    if (other.maxZ <= bb.minZ || other.minZ >= bb.maxZ) return d
    if (d < 0 && other.maxY <= bb.minY) {
      const clamped = f32sub(other.maxY, bb.minY)
      if (clamped > d) return clamped
    }
    if (d > 0 && other.minY >= bb.maxY) {
      const clamped = f32sub(other.minY, bb.maxY)
      if (clamped < d) return clamped
    }
    return d
  }

  if (axis === 'x') {
    if (other.maxY <= bb.minY || other.minY >= bb.maxY) return d
    if (other.maxZ <= bb.minZ || other.minZ >= bb.maxZ) return d
    if (d > 0 && other.minX >= bb.maxX) {
      const clamped = f32sub(other.minX, bb.maxX)
      if (clamped < d) return clamped
    }
    if (d < 0 && other.maxX <= bb.minX) {
      const clamped = f32sub(other.maxX, bb.minX)
      if (clamped > d) return clamped
    }
    return d
  }

  if (other.maxY <= bb.minY || other.minY >= bb.maxY) return d
  if (other.maxX <= bb.minX || other.minX >= bb.maxX) return d
  if (d > 0 && other.minZ >= bb.maxZ) {
    const clamped = f32sub(other.minZ, bb.maxZ)
    if (clamped < d) return clamped
  }
  if (d < 0 && other.maxZ <= bb.minZ) {
    const clamped = f32sub(other.maxZ, bb.minZ)
    if (clamped > d) return clamped
  }
  return d
}
