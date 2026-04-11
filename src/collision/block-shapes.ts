import type { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import { AABB } from '../math/aabb'
import type { MinecraftWorld } from '../types'

interface DirectionShape {
  dx: number
  dz: number
  shape: number[]
}

export class VanillaBlockShapeProvider {
  private readonly wallIds: Set<number>
  private readonly fenceIds: Set<number>
  private readonly paneIds: Set<number>
  private readonly fenceGateIds: Set<number>

  private static readonly WALL_DIRS: DirectionShape[] = [
    { dx: 0, dz: -1, shape: [0.25, 0, 0, 0.75, 1.5, 0.25] },
    { dx: 1, dz: 0, shape: [0.75, 0, 0.25, 1, 1.5, 0.75] },
    { dx: 0, dz: 1, shape: [0.25, 0, 0.75, 0.75, 1.5, 1] },
    { dx: -1, dz: 0, shape: [0, 0, 0.25, 0.25, 1.5, 0.75] },
  ]

  private static readonly FENCE_DIRS: DirectionShape[] = [
    { dx: 0, dz: -1, shape: [0.375, 0, 0, 0.625, 1.5, 0.375] },
    { dx: 1, dz: 0, shape: [0.625, 0, 0.375, 1, 1.5, 0.625] },
    { dx: 0, dz: 1, shape: [0.375, 0, 0.625, 0.625, 1.5, 1] },
    { dx: -1, dz: 0, shape: [0, 0, 0.375, 0.375, 1.5, 0.625] },
  ]

  private static readonly PANE_DIRS: DirectionShape[] = [
    { dx: 0, dz: -1, shape: [0.4375, 0, 0, 0.5625, 1, 0.4375] },
    { dx: 1, dz: 0, shape: [0.5625, 0, 0.4375, 1, 1, 0.5625] },
    { dx: 0, dz: 1, shape: [0.4375, 0, 0.5625, 0.5625, 1, 1] },
    { dx: -1, dz: 0, shape: [0, 0, 0.4375, 0.4375, 1, 0.5625] },
  ]

  constructor(mcData: IndexedData) {
    const byName = (name: string): number => mcData.blocksByName[name]?.id ?? -1

    this.wallIds = new Set(
      [
        'cobblestone_wall',
        'mossy_cobblestone_wall',
        'stone_brick_wall',
        'mossy_stone_brick_wall',
        'granite_wall',
        'diorite_wall',
        'andesite_wall',
        'sandstone_wall',
        'red_sandstone_wall',
        'brick_wall',
        'prismarine_wall',
        'nether_brick_wall',
        'red_nether_brick_wall',
        'end_stone_brick_wall',
        'blackstone_wall',
        'polished_blackstone_wall',
        'polished_blackstone_brick_wall',
        'cobbled_deepslate_wall',
        'polished_deepslate_wall',
        'deepslate_tile_wall',
        'deepslate_brick_wall',
        'tuff_wall',
        'tuff_brick_wall',
        'polished_tuff_wall',
        'mud_brick_wall',
        'resin_brick_wall',
      ]
        .map(byName)
        .filter((id) => id !== -1),
    )

    this.fenceIds = new Set(
      [
        'fence',
        'spruce_fence',
        'birch_fence',
        'jungle_fence',
        'acacia_fence',
        'dark_oak_fence',
        'mangrove_fence',
        'bamboo_fence',
        'cherry_fence',
        'pale_oak_fence',
        'crimson_fence',
        'warped_fence',
        'nether_brick_fence',
      ]
        .map(byName)
        .filter((id) => id !== -1),
    )

    this.paneIds = new Set(
      [
        'glass_pane',
        'iron_bars',
        'white_stained_glass_pane',
        'orange_stained_glass_pane',
        'magenta_stained_glass_pane',
        'light_blue_stained_glass_pane',
        'yellow_stained_glass_pane',
        'lime_stained_glass_pane',
        'pink_stained_glass_pane',
        'gray_stained_glass_pane',
        'light_gray_stained_glass_pane',
        'cyan_stained_glass_pane',
        'purple_stained_glass_pane',
        'blue_stained_glass_pane',
        'brown_stained_glass_pane',
        'green_stained_glass_pane',
        'red_stained_glass_pane',
        'black_stained_glass_pane',
        'tinted_glass',
      ]
        .map(byName)
        .filter((id) => id !== -1),
    )

    this.fenceGateIds = new Set(
      [
        'fence_gate',
        'spruce_fence_gate',
        'birch_fence_gate',
        'jungle_fence_gate',
        'acacia_fence_gate',
        'dark_oak_fence_gate',
        'mangrove_fence_gate',
        'bamboo_fence_gate',
        'cherry_fence_gate',
        'pale_oak_fence_gate',
        'crimson_fence_gate',
        'warped_fence_gate',
      ]
        .map(byName)
        .filter((id) => id !== -1),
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
    for (const { dx, dz, shape } of VanillaBlockShapeProvider.WALL_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (
        neighbor &&
        (this.wallIds.has(neighbor.type) ||
          this.fenceGateIds.has(neighbor.type) ||
          neighbor.name.includes('glass'))
      ) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }

  private fenceShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const shapes: AABB[] = [AABB.fromBlockShape([0.375, 0, 0.375, 0.625, 1.5, 0.625], pos)]
    for (const { dx, dz, shape } of VanillaBlockShapeProvider.FENCE_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (neighbor && (this.fenceIds.has(neighbor.type) || this.fenceGateIds.has(neighbor.type))) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }

  private paneShapes(world: MinecraftWorld, pos: Vec3): AABB[] {
    const shapes: AABB[] = [AABB.fromBlockShape([0.4375, 0, 0.4375, 0.5625, 1, 0.5625], pos)]
    for (const { dx, dz, shape } of VanillaBlockShapeProvider.PANE_DIRS) {
      const neighbor = world.getBlock(pos.offset(dx, 0, dz))
      if (
        neighbor &&
        (this.paneIds.has(neighbor.type) ||
          neighbor.name.includes('glass') ||
          neighbor.name.includes('glowstone'))
      ) {
        shapes.push(AABB.fromBlockShape(shape, pos))
      }
    }
    return shapes
  }
}
