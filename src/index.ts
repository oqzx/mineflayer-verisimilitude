import type { Bot } from 'mineflayer'
import type { Vec3 } from 'vec3'
import type { MinecraftBlock, MinecraftWorld } from './types.js'

export * from './math/index.js'
export * from './collision/index.js'
export * from './physics/index.js'
export * from './tracking/index.js'
export * from './ballistics/index.js'
export * from './aiming/index.js'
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
} from './types.js'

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
