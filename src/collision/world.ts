import { Vec3 } from 'vec3'
import type { IndexedData } from 'minecraft-data'
import type { AABB } from '../math/aabb'
import type { Vec3f } from '../math/vec3f'
import { VanillaBlockShapeProvider } from './block-shapes'
import type { MinecraftWorld } from '../types'

export class CollisionWorld {
  private readonly shapeProvider: VanillaBlockShapeProvider
  private readonly waterIds: number[]
  private readonly lavaIds: number[]

  private readonly webIds: number[]

  private readonly ladderIds: number[]
  private readonly soulsandId: number
  private readonly slimeId: number

  private readonly iceIds: number[]
  private readonly blueIceIds: number[]

  constructor(mcData: IndexedData) {
    this.shapeProvider = new VanillaBlockShapeProvider(mcData)

    const byName = (name: string): number => mcData.blocksByName[name]?.id ?? -1

    this.waterIds = ['water', 'flowing_water'].map(byName).filter((id) => id !== -1)
    this.lavaIds = ['lava', 'flowing_lava'].map(byName).filter((id) => id !== -1)

    this.webIds = ['web', 'cobweb'].map(byName).filter((id) => id !== -1)

    this.ladderIds = [
      'ladder',
      'vine',
      'twisting_vines',
      'twisting_vines_plant',
      'weeping_vines',
      'weeping_vines_plant',
      'cave_vines',
      'cave_vines_plant',
    ]
      .map(byName)
      .filter((id) => id !== -1)

    this.soulsandId = byName('soul_sand')
    this.slimeId = byName('slime_block') !== -1 ? byName('slime_block') : byName('slime')

    this.iceIds = ['ice', 'packed_ice'].map(byName).filter((id) => id !== -1)
    this.blueIceIds = ['blue_ice'].map(byName).filter((id) => id !== -1)
  }

  getCollisionBoxes(world: MinecraftWorld, aabb: AABB): AABB[] {
    const boxes: AABB[] = []

    for (let y = Math.floor(aabb.minY) - 1; y <= Math.floor(aabb.maxY) + 1; y++) {
      for (let z = Math.floor(aabb.minZ) - 1; z <= Math.floor(aabb.maxZ) + 1; z++) {
        for (let x = Math.floor(aabb.minX) - 1; x <= Math.floor(aabb.maxX) + 1; x++) {
          const shapes = this.shapeProvider.getCollisionShapes(world, new Vec3(x, y, z))
          for (const shape of shapes) {
            if (shape.intersects(aabb)) boxes.push(shape)
          }
        }
      }
    }

    return boxes
  }

  isInFluid(world: MinecraftWorld, point: Vec3f, fluidIds: number[]): boolean {
    const block = world.getBlock(point.floored())
    return block ? fluidIds.includes(block.type) : false
  }

  isInWeb(world: MinecraftWorld, point: Vec3f): boolean {
    const type = world.getBlock(point.floored())?.type
    return type !== undefined && this.webIds.includes(type)
  }

  isOnLadder(world: MinecraftWorld, point: Vec3f): boolean {
    const type = world.getBlock(point.floored())?.type
    return type !== undefined && this.ladderIds.includes(type)
  }

  getSlipperiness(world: MinecraftWorld, pos: Vec3f): number {
    const block = world.getBlock(pos.floored().offset(0, -1, 0))
    if (!block) return 0.6
    if (block.type === this.slimeId) return 0.8
    if (this.blueIceIds.includes(block.type)) return 0.989
    if (this.iceIds.includes(block.type)) return 0.98
    return 0.6
  }

  isSoulsand(world: MinecraftWorld, pos: Vec3f): boolean {
    return world.getBlock(pos.floored().offset(0, -1, 0))?.type === this.soulsandId
  }

  get waterBlockIds(): number[] {
    return this.waterIds
  }

  get lavaBlockIds(): number[] {
    return this.lavaIds
  }
}
