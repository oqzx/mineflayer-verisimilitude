import { Vec3 } from 'vec3'
import { f32, f32add, f32sub } from '../math/precision'
import { Vec3f } from '../math/vec3f'
import { AABB } from '../math/aabb'
import type { CollisionWorld } from '../collision/world'
import type { MinecraftWorld } from '../types'

export const PLAYER_HALF_WIDTH = 0.3
export const PLAYER_HEIGHT = 1.8
export const PLAYER_STEP_HEIGHT = 0.6

export interface CollisionResult {
  pos: Vec3f
  collidedX: boolean
  collidedY: boolean
  collidedZ: boolean
  onGround: boolean
}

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

function offsetY(bb: AABB, other: AABB, d: number): number {
  if (other.maxX <= bb.minX || other.minX >= bb.maxX) return d
  if (other.maxZ <= bb.minZ || other.minZ >= bb.maxZ) return d
  if (d < 0 && other.maxY <= bb.minY) {
    const c = f32sub(other.maxY, bb.minY)
    if (c > d) return c
  }
  if (d > 0 && other.minY >= bb.maxY) {
    const c = f32sub(other.minY, bb.maxY)
    if (c < d) return c
  }
  return d
}

function offsetX(bb: AABB, other: AABB, d: number): number {
  if (other.maxY <= bb.minY || other.minY >= bb.maxY) return d
  if (other.maxZ <= bb.minZ || other.minZ >= bb.maxZ) return d
  if (d > 0 && other.minX >= bb.maxX) {
    const c = f32sub(other.minX, bb.maxX)
    if (c < d) return c
  }
  if (d < 0 && other.maxX <= bb.minX) {
    const c = f32sub(other.maxX, bb.minX)
    if (c > d) return c
  }
  return d
}

function offsetZ(bb: AABB, other: AABB, d: number): number {
  if (other.maxY <= bb.minY || other.minY >= bb.maxY) return d
  if (other.maxX <= bb.minX || other.minX >= bb.maxX) return d
  if (d > 0 && other.minZ >= bb.maxZ) {
    const c = f32sub(other.minZ, bb.maxZ)
    if (c < d) return c
  }
  if (d < 0 && other.maxZ <= bb.minZ) {
    const c = f32sub(other.maxZ, bb.minZ)
    if (c > d) return c
  }
  return d
}

export function resolveCollisions(
  pos: Vec3f,
  vel: Vec3f,
  world: MinecraftWorld,
  collision: CollisionWorld,
  stepHeight: number,
): CollisionResult {
  const bb = getPlayerBB(pos)
  const origDx = vel.x
  const origDy = vel.y
  const origDz = vel.z

  const queryBB = bb.expand(Math.abs(origDx), Math.abs(origDy) + stepHeight, Math.abs(origDz))
  const boxes = collision.getCollisionBoxes(world, queryBB)

  let dx = origDx
  let dy = origDy
  let dz = origDz

  for (const box of boxes) dy = offsetY(bb, box, dy)
  const afterY = bb.offset(0, dy, 0)

  for (const box of boxes) dx = offsetX(afterY, box, dx)
  const afterYX = afterY.offset(dx, 0, 0)

  for (const box of boxes) dz = offsetZ(afterYX, box, dz)

  const collidedY = dy !== origDy
  const collidedX = dx !== origDx
  const collidedZ = dz !== origDz
  const onGround = collidedY && origDy < 0

  if (stepHeight > 0 && (onGround || (collidedY && origDy < 0)) && (collidedX || collidedZ)) {
    let sdx = origDx
    let sdy = stepHeight
    let sdz = origDz

    const BB_XZ = bb.clone().expand(Math.abs(sdx), 0, Math.abs(sdz))

    let sdy1 = sdy
    let sdy2 = sdy

    for (const box of boxes) sdy1 = offsetY(BB_XZ, box, sdy1)
    for (const box of boxes) sdy2 = offsetY(bb, box, sdy2)

    const bb1s = bb.offset(0, sdy1, 0)
    const bb2s = bb.offset(0, sdy2, 0)

    let sdx1 = origDx
    let sdx2 = origDx
    for (const box of boxes) sdx1 = offsetX(bb1s, box, sdx1)
    for (const box of boxes) sdx2 = offsetX(bb2s, box, sdx2)

    const bb1sx = bb1s.offset(sdx1, 0, 0)
    const bb2sx = bb2s.offset(sdx2, 0, 0)

    let sdz1 = origDz
    let sdz2 = origDz
    for (const box of boxes) sdz1 = offsetZ(bb1sx, box, sdz1)
    for (const box of boxes) sdz2 = offsetZ(bb2sx, box, sdz2)

    const norm1 = sdx1 * sdx1 + sdz1 * sdz1
    const norm2 = sdx2 * sdx2 + sdz2 * sdz2

    let stepDx: number
    let stepDy: number
    let stepDz: number
    let stepBB: AABB

    if (norm1 > norm2) {
      stepDx = sdx1
      stepDy = -sdy1
      stepDz = sdz1
      stepBB = bb1sx.offset(0, 0, sdz1)
    } else {
      stepDx = sdx2
      stepDy = -sdy2
      stepDz = sdz2
      stepBB = bb2sx.offset(0, 0, sdz2)
    }

    for (const box of boxes) stepDy = offsetY(stepBB, box, stepDy)
    stepBB = stepBB.offset(0, stepDy, 0)

    if (stepDx * stepDx + stepDz * stepDz > dx * dx + dz * dz) {
      dx = stepDx
      dy = stepDy
      dz = stepDz
    }
  }

  return {
    pos: new Vec3f(f32add(pos.x, dx), f32add(pos.y, dy), f32add(pos.z, dz)),
    collidedX,
    collidedY,
    collidedZ,
    onGround: collidedY && origDy < 0,
  }
}
