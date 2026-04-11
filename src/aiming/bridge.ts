import { Vec3 } from 'vec3'
import type { Bot } from 'mineflayer'
import type { Entity } from 'prismarine-entity'
import { Vec3f } from '../math/vec3f.js'

export interface BridgeEdge {
  edgeDirection: Vec3f
  bridgeAxis: Vec3f
}

const EDGE_PROBE_LATERAL = 1.6

const OPEN_AIR_DEPTH = 8

const DROP_DEPTH_SCAN = 16

const MAX_TARGET_EDGE_DISTANCE = 1.1

export function detectBridgeEdge(bot: Bot, target: Entity): BridgeEdge | null {
  const tp = target.position
  const cardinals = [new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)]

  const openDirs = cardinals.filter((dir) => {
    for (let dy = -1; dy >= -OPEN_AIR_DEPTH; dy--) {
      const block = bot.blockAt(tp.plus(dir.scaled(EDGE_PROBE_LATERAL)).offset(0, dy, 0))
      if (block && block.name !== 'air') return false
    }
    return true
  })

  if (openDirs.length === 0) return null

  const dropDepth = (dir: Vec3): number => {
    let depth = 0
    for (let dy = -1; dy >= -DROP_DEPTH_SCAN; dy--) {
      const block = bot.blockAt(tp.plus(dir.scaled(EDGE_PROBE_LATERAL)).offset(0, dy, 0))
      if (block && block.name !== 'air') break
      depth++
    }
    return depth
  }

  const bestDir = openDirs.reduce((a, b) => (dropDepth(a) >= dropDepth(b) ? a : b))

  const edgeProbeX = tp.x + bestDir.x * EDGE_PROBE_LATERAL
  const edgeProbeZ = tp.z + bestDir.z * EDGE_PROBE_LATERAL
  const distToEdge =
    Math.sqrt((edgeProbeX - tp.x) ** 2 + (edgeProbeZ - tp.z) ** 2) - EDGE_PROBE_LATERAL
  if (distToEdge > MAX_TARGET_EDGE_DISTANCE) return null

  const perps = cardinals.filter((d) => Math.abs(d.x * bestDir.x + d.z * bestDir.z) < 0.1)
  const fallback = new Vec3(-bestDir.z, 0, bestDir.x)
  const bridgeAxis = perps[0] ?? fallback

  return {
    edgeDirection: Vec3f.fromVec3(bestDir),
    bridgeAxis: Vec3f.fromVec3(bridgeAxis),
  }
}
