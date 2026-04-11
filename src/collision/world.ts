import { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import type { AABB } from '../math/aabb.js'
import { Vec3f } from '../math/vec3f.js'
import { f32 } from '../math/precision.js'
import { VanillaBlockShapeProvider } from './block-shapes.js'
import type { MinecraftBlock, MinecraftWorld } from '../types.js'

interface BlockSurface {
  blockId: number
  slipperiness: number
}

export interface VersionFeatures {
  velocityBlocksOnTop: boolean
  velocityBlocksOnCollision: boolean
  climbUsingJump: boolean
  proportionalLiquidGravity: boolean
}

function detectFeatures(mcData: IndexedData): VersionFeatures {
  const minorStr = mcData.version?.minecraftVersion?.split('.')[1] ?? '8'
  const minor = parseInt(minorStr, 10)
  return {
    velocityBlocksOnTop: minor >= 15,
    velocityBlocksOnCollision: minor <= 14,
    climbUsingJump: minor >= 14,
    proportionalLiquidGravity: minor >= 13,
  }
}

export class CollisionWorld {
  private readonly shapeProvider: VanillaBlockShapeProvider
  readonly features: VersionFeatures

  private readonly waterIds: Set<number>
  private readonly lavaIds: Set<number>
  private readonly waterLikeIds: Set<number>
  private readonly webIds: Set<number>
  private readonly climbableIds: Set<number>
  readonly soulsandId: number
  readonly honeyblockId: number
  private readonly slipSurfaces: BlockSurface[]

  constructor(mcData: IndexedData) {
    this.shapeProvider = new VanillaBlockShapeProvider(mcData)
    this.features = detectFeatures(mcData)

    const b = mcData.blocksByName

    this.waterIds = new Set(
      [b['water']?.id, b['flowing_water']?.id].filter((id): id is number => id != null),
    )

    this.lavaIds = new Set(
      [b['lava']?.id, b['flowing_lava']?.id].filter((id): id is number => id != null),
    )

    this.waterLikeIds = new Set<number>()
    for (const name of ['seagrass', 'tall_seagrass', 'kelp', 'kelp_plant', 'bubble_column']) {
      const entry = b[name]
      if (entry) this.waterLikeIds.add(entry.id)
    }

    this.webIds = new Set([b['cobweb']?.id, b['web']?.id].filter((id): id is number => id != null))

    this.climbableIds = new Set(
      [
        'ladder',
        'vine',
        'twisting_vines',
        'twisting_vines_plant',
        'weeping_vines',
        'weeping_vines_plant',
        'cave_vines',
        'cave_vines_plant',
        'scaffolding',
      ]
        .map((n) => b[n]?.id)
        .filter((id): id is number => id != null),
    )

    this.soulsandId = b['soul_sand']?.id ?? -1
    this.honeyblockId = b['honey_block']?.id ?? -1

    this.slipSurfaces = [
      { blockId: b['slime_block']?.id ?? b['slime']?.id ?? -1, slipperiness: 0.8 },
      { blockId: b['ice']?.id ?? -1, slipperiness: 0.98 },
      { blockId: b['packed_ice']?.id ?? -1, slipperiness: 0.98 },
      { blockId: b['frosted_ice']?.id ?? -1, slipperiness: 0.98 },
      { blockId: b['blue_ice']?.id ?? -1, slipperiness: 0.989 },
    ].filter((s) => s.blockId !== -1)
  }

  getCollisionBoxes(world: MinecraftWorld, aabb: AABB): AABB[] {
    const boxes: AABB[] = []
    for (let y = Math.floor(aabb.minY) - 1; y <= Math.floor(aabb.maxY); y++) {
      for (let z = Math.floor(aabb.minZ); z <= Math.floor(aabb.maxZ); z++) {
        for (let x = Math.floor(aabb.minX); x <= Math.floor(aabb.maxX); x++) {
          const shapes = this.shapeProvider.getCollisionShapes(world, new Vec3(x, y, z))
          for (const shape of shapes) {
            if (shape.intersects(aabb)) boxes.push(shape)
          }
        }
      }
    }
    return boxes
  }

  isInFluidBB(world: MinecraftWorld, aabb: AABB, fluidIds: Set<number>): boolean {
    for (let y = Math.floor(aabb.minY); y <= Math.floor(aabb.maxY); y++) {
      for (let z = Math.floor(aabb.minZ); z <= Math.floor(aabb.maxZ); z++) {
        for (let x = Math.floor(aabb.minX); x <= Math.floor(aabb.maxX); x++) {
          const block = world.getBlock(new Vec3(x, y, z))
          if (!block) continue
          if (fluidIds.has(block.type) || this.waterLikeIds.has(block.type)) {
            const waterLevel = this.getFluidSurfaceY(block, y)
            if (aabb.maxY > waterLevel) return true
          }
          const props = block.getProperties()
          if (props['waterlogged'] === true && fluidIds === this.waterIds) {
            if (aabb.maxY > y + 0.9) return true
          }
        }
      }
    }
    return false
  }

  applyWaterCurrent(world: MinecraftWorld, aabb: AABB, vel: Vec3f): Vec3f {
    let ax = 0,
      ay = 0,
      az = 0
    let count = 0

    for (let y = Math.floor(aabb.minY); y <= Math.floor(aabb.maxY); y++) {
      for (let z = Math.floor(aabb.minZ); z <= Math.floor(aabb.maxZ); z++) {
        for (let x = Math.floor(aabb.minX); x <= Math.floor(aabb.maxX); x++) {
          const block = world.getBlock(new Vec3(x, y, z))
          if (!block) continue
          const isWater = this.waterIds.has(block.type) || this.waterLikeIds.has(block.type)
          const isWaterlogged = block.getProperties()['waterlogged'] === true
          if (!isWater && !isWaterlogged) continue
          const waterLevel = this.getFluidSurfaceY(block, y)
          if (aabb.maxY <= waterLevel) continue

          const flow = this.getWaterFlow(world, block, x, y, z)
          ax += flow.x
          ay += flow.y
          az += flow.z
          count++
        }
      }
    }

    if (count === 0) return vel

    const len = Math.sqrt(ax * ax + ay * ay + az * az)
    if (len < 1e-7) return vel

    return new Vec3f(
      f32(vel.x + (ax / len) * 0.014),
      f32(vel.y + (ay / len) * 0.014),
      f32(vel.z + (az / len) * 0.014),
    )
  }

  isInWeb(world: MinecraftWorld, aabb: AABB): boolean {
    for (let y = Math.floor(aabb.minY); y <= Math.floor(aabb.maxY); y++) {
      for (let z = Math.floor(aabb.minZ); z <= Math.floor(aabb.maxZ); z++) {
        for (let x = Math.floor(aabb.minX); x <= Math.floor(aabb.maxX); x++) {
          const block = world.getBlock(new Vec3(x, y, z))
          if (block && this.webIds.has(block.type)) return true
        }
      }
    }
    return false
  }

  isOnClimbable(world: MinecraftWorld, point: Vec3f): boolean {
    const block = world.getBlock(point.floored())
    return block != null && this.climbableIds.has(block.type)
  }

  getSlipperiness(world: MinecraftWorld, pos: Vec3f): number {
    const blockPos = pos.floored()
    const block = world.getBlock(new Vec3(blockPos.x, blockPos.y - 1, blockPos.z))
    if (!block) return 0.6
    for (const { blockId, slipperiness } of this.slipSurfaces) {
      if (block.type === blockId) return slipperiness
    }
    return 0.6
  }

  isSoulsand(world: MinecraftWorld, pos: Vec3f): boolean {
    const blockPos = pos.floored()
    const block = world.getBlock(new Vec3(blockPos.x, blockPos.y - 1, blockPos.z))
    return block?.type === this.soulsandId
  }

  isHoneyBlock(world: MinecraftWorld, pos: Vec3f): boolean {
    const blockPos = pos.floored()
    const block = world.getBlock(new Vec3(blockPos.x, blockPos.y - 1, blockPos.z))
    return block?.type === this.honeyblockId
  }

  private getFluidSurfaceY(block: MinecraftBlock, blockY: number): number {
    if (this.waterLikeIds.has(block.type)) return blockY + 1
    const props = block.getProperties()
    if (props['waterlogged'] === true) return blockY + 1
    const meta = block.metadata
    const depth = meta >= 8 ? 0 : meta
    return blockY + 1 - (depth + 1) / 9
  }

  private getWaterFlow(
    world: MinecraftWorld,
    block: MinecraftBlock,
    bx: number,
    by: number,
    bz: number,
  ): { x: number; y: number; z: number } {
    const curLevel = this.getRenderedDepth(block)
    let fx = 0,
      fz = 0

    for (const [dx, dz] of [
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 0],
    ] as [number, number][]) {
      const adj = world.getBlock(new Vec3(bx + dx, by, bz + dz))
      const adjLevel = this.getRenderedDepth(adj)
      if (adjLevel < 0) {
        if (adj && adj.boundingBox !== 'empty') {
          const below = world.getBlock(new Vec3(bx + dx, by - 1, bz + dz))
          const belowLevel = this.getRenderedDepth(below)
          if (belowLevel >= 0) {
            const f = belowLevel - (curLevel - 8)
            fx += dx * f
            fz += dz * f
          }
        }
      } else {
        const f = adjLevel - curLevel
        fx += dx * f
        fz += dz * f
      }
    }

    const meta = block.metadata
    let fy = 0
    if (meta >= 8) {
      for (const [dx, dz] of [
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 0],
      ] as [number, number][]) {
        const adj = world.getBlock(new Vec3(bx + dx, by, bz + dz))
        const adjUp = world.getBlock(new Vec3(bx + dx, by + 1, bz + dz))
        if ((adj && adj.boundingBox !== 'empty') || (adjUp && adjUp.boundingBox !== 'empty')) {
          const len = Math.sqrt(fx * fx + fz * fz)
          if (len > 0) {
            fx /= len
            fz /= len
          }
          fy = -6
        }
      }
    }

    const len = Math.sqrt(fx * fx + fy * fy + fz * fz)
    return len > 0 ? { x: fx / len, y: fy / len, z: fz / len } : { x: 0, y: 0, z: 0 }
  }

  private getRenderedDepth(block: MinecraftBlock | null): number {
    if (!block) return -1
    if (this.waterLikeIds.has(block.type)) return 0
    const props = block.getProperties()
    if (props['waterlogged'] === true) return 0
    if (!this.waterIds.has(block.type)) return -1
    const meta = block.metadata
    return meta >= 8 ? 0 : meta
  }

  get waterBlockIds(): Set<number> {
    return this.waterIds
  }

  get lavaBlockIds(): Set<number> {
    return this.lavaIds
  }
}
