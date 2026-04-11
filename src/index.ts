import type { Bot } from 'mineflayer'
import type { Vec3 } from 'vec3'
import type { MinecraftBlock, MinecraftWorld } from './types'

export * from './math'
export * from './collision'
export * from './physics'
export * from './tracking'
export * from './ballistics'
export * from './aiming'
export type {
  MinecraftBlock,
  MinecraftWorld,
  PhysicsTickResult,
  EntityPhysicsState,
  ProjectileState,
  ProjectileTickResult,
  TrajectoryResult,
  IMMModel,
  BallisticsParams,
  ResolvedAim,
  AimResult,
  AimSolverConfig,
} from './types'

export function createWorld(bot: Bot): MinecraftWorld {
  return {
    getBlock(pos: Vec3): MinecraftBlock | null {
      const block = bot.blockAt(pos)
      if (!block) return null
      return {
        type: block.type,
        name: block.name,
        boundingBox: block.boundingBox as 'block' | 'empty',
        shapes: block.shapes as number[][],
        position: pos,
        metadata: block.metadata,
        getProperties: () => block.getProperties() as Record<string, unknown>,
      }
    },
  }
}
