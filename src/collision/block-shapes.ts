import type { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import { AABB } from '../math/aabb.js'
import type { MinecraftWorld } from '../types.js'

interface DirectionShape {
  dx: number
  dz: number
  shape: number[]
}

const WALL_DIRS: DirectionShape[] = [
  { dx: 0, dz: -1, shape: [0.25, 0, 0, 0.75, 1.5, 0.25] },
  { dx: 1, dz: 0, shape: [0.75, 0, 0.25, 1, 1.5, 0.75] },
  { dx: 0, dz: 1, shape: [0.25, 0, 0.75, 0.75, 1.5, 1] },
  { dx: -1, dz: 0, shape: [0, 0, 0.25, 0.25, 1.5, 0.75] },
]

const FENCE_DIRS: DirectionShape[] = [
  { dx: 0, dz: -1, shape: [0.375, 0, 0, 0.625, 1.5, 0.375] },
  { dx: 1, dz: 0, shape: [0.625, 0, 0.375, 1, 1.5, 0.625] },
  { dx: 0, dz: 1, shape: [0.375, 0, 0.625, 0.625, 1.5, 1] },
  { dx: -1, dz: 0, shape: [0, 0, 0.375, 0.375, 1.5, 0.625] },
]

const PANE_DIRS: DirectionShape[] = [
  { dx: 0, dz: -1, shape: [0.4375, 0, 0, 0.5625, 1, 0.4375] },
  { dx: 1, dz: 0, shape: [0.5625, 0, 0.4375, 1, 1, 0.5625] },
  { dx: 0, dz: 1, shape: [0.4375, 0, 0.5625, 0.5625, 1, 1] },
  { dx: -1, dz: 0, shape: [0, 0, 0.4375, 0.4375, 1, 0.5625] },
]

export class VanillaBlockShapeProvider {
  private readonly wallIds: Set<number>
  private readonly fenceIds: Set<number>
  private readonly paneIds: Set<number>
  private readonly fenceGateIds: Set<number>
  private readonly glassPaneIds: Set<number>

  constructor(mcData: IndexedData) {
    const allBlocks = Object.values(mcData.blocks ?? {})

    this.wallIds = new Set(allBlocks.filter((b) => b.name.endsWith('_wall')).map((b) => b.id))

    this.fenceIds = new Set(
      allBlocks
        .filter((b) => b.name.endsWith('_fence') && !b.name.endsWith('_fence_gate'))
        .map((b) => b.id),
    )

    this.paneIds = new Set(
      allBlocks
        .filter(
          (b) => b.name.endsWith('_pane') || b.name === 'iron_bars' || b.name === 'tinted_glass',
        )
        .map((b) => b.id),
    )

    this.fenceGateIds = new Set(
      allBlocks.filter((b) => b.name.endsWith('_fence_gate')).map((b) => b.id),
    )

    this.glassPaneIds = new Set(
      allBlocks
        .filter(
          (b) =>
            b.name === 'glass_pane' ||
            b.name.endsWith('_stained_glass_pane') ||
            b.name === 'tinted_glass' ||
            b.name === 'glass',
        )
        .map((b) => b.id),
    )
  }

  getCollisionShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const block = world.getBlock(pos)
    if (!block || block.boundingBox === 'empty') return []

    const { type: blockId } = block

    if (this.wallIds.has(blockId)) return this.wallShapes(world, pos)
    if (this.fenceIds.has(blockId)) return this.fenceShapes(world, pos)
    if (this.paneIds.has(blockId)) return this.paneShapes(world, pos)

    const { shapes } = block
    return Array.isArray(shapes) ? shapes.map((s) => AABB.fromBlockShape(s, pos)) : []
  }

  private wallShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const shapes: AABB[] = [AABB.fromBlockShape([0.25, 0, 0.25, 0.75, 1.5, 0.75], pos)]
    for (const { dx, dz, shape } of WALL_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (!neighbor) continue
      if (
        this.wallIds.has(neighbor.type) ||
        this.fenceGateIds.has(neighbor.type) ||
        this.isGlassLike(neighbor.name) ||
        neighbor.boundingBox === 'block'
      ) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }

  private fenceShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const shapes: AABB[] = [AABB.fromBlockShape([0.375, 0, 0.375, 0.625, 1.5, 0.625], pos)]
    for (const { dx, dz, shape } of FENCE_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (!neighbor) continue
      if (
        this.fenceIds.has(neighbor.type) ||
        this.fenceGateIds.has(neighbor.type) ||
        neighbor.boundingBox === 'block'
      ) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }

  private paneShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const shapes: AABB[] = [AABB.fromBlockShape([0.4375, 0, 0.4375, 0.5625, 1, 0.5625], pos)]
    for (const { dx, dz, shape } of PANE_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (!neighbor) continue
      if (
        this.paneIds.has(neighbor.type) ||
        this.isGlassLike(neighbor.name) ||
        neighbor.boundingBox === 'block'
      ) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }

  private isGlassLike(name: string): boolean {
    return name.includes('glass') || name.includes('glowstone')
  }
}
