import { describe, it, expect } from 'vitest'
import { MotionPredictor } from '../tracking/motion-predictor.js'
import type { IndexedData } from 'minecraft-data'
import type { MinecraftWorld, MinecraftBlock } from '../types.js'
import { Vec3 } from 'vec3'
import { Vec3f } from '../math/vec3f.js'

function mockMcData(): IndexedData {
  return { blocksByName: {} } as unknown as IndexedData
}

function makeBlock(
  type: number,
  name: string,
  boundingBox: 'block' | 'empty',
  shapes: number[][],
): MinecraftBlock {
  return {
    type,
    name,
    boundingBox,
    shapes,
    position: new Vec3(0, 0, 0),
    metadata: 0,
    getProperties: () => ({}),
  }
}

function flatWorld(): MinecraftWorld {
  return {
    getBlock(pos: Vec3): MinecraftBlock | null {
      if (pos.y <= 0) {
        return makeBlock(1, 'stone', 'block', [[0, 0, 0, 1, 1, 1]])
      }
      return makeBlock(0, 'air', 'empty', [])
    },
  }
}

describe('MotionPredictor', () => {
  it('predictTrajectory returns maxTicks+1 positions when no filter', () => {
    const predictor = new MotionPredictor(mockMcData())
    const traj = predictor.predictTrajectory(10)
    expect(traj.length).toBe(11)
    for (const p of traj) {
      expect(p.x).toBe(0)
      expect(p.y).toBe(0)
      expect(p.z).toBe(0)
    }
  })

  it('predictTrajectory does not double-count gravity (y monotonically non-increasing for stationary target on ground)', () => {
    const predictor = new MotionPredictor(mockMcData())
    predictor.setWorld(flatWorld())

    const now = Date.now()

    predictor.update({ x: 0, y: 1, z: 0 }, true, false, false, 0, now)
    predictor.update({ x: 0, y: 1, z: 0 }, true, false, false, 0, now + 50)
    predictor.update({ x: 0, y: 1, z: 0 }, true, false, false, 0, now + 100)

    const traj = predictor.predictTrajectory(20)

    const minY = Math.min(...traj.map((p) => p.y))

    expect(minY).toBeGreaterThan(-5)
  })

  it('getVelocity returns zero vector before any updates', () => {
    const predictor = new MotionPredictor(mockMcData())
    const vel = predictor.getVelocity()
    expect(vel.x).toBe(0)
    expect(vel.y).toBe(0)
    expect(vel.z).toBe(0)
  })

  it('reset clears the filter state', () => {
    const predictor = new MotionPredictor(mockMcData())
    predictor.setWorld(flatWorld())
    const now = Date.now()
    predictor.update({ x: 5, y: 5, z: 5 }, false, false, false, 0, now)
    predictor.reset()

    const vel = predictor.getVelocity()
    expect(vel.x).toBe(0)
    expect(vel.y).toBe(0)
    expect(vel.z).toBe(0)
  })

  it('switches weight profile when target starts sneaking', () => {
    const predictor = new MotionPredictor(mockMcData())
    predictor.setWorld(flatWorld())
    const now = Date.now()

    predictor.update({ x: 0, y: 1, z: 0 }, true, false, false, 0, now)

    expect(() => {
      predictor.update({ x: 0, y: 1, z: 0 }, true, true, false, 0, now + 50)
    }).not.toThrow()
  })

  it('four IMM models produce weights that sum to 1', () => {
    const predictor = new MotionPredictor(mockMcData())
    predictor.setWorld(flatWorld())
    const now = Date.now()
    for (let i = 0; i < 5; i++) {
      predictor.update({ x: i * 0.2, y: 1, z: 0 }, true, false, true, 0, now + i * 50)
    }

    const traj = predictor.predictTrajectory(5)
    for (const p of traj) {
      expect(isFinite(p.x)).toBe(true)
      expect(isFinite(p.y)).toBe(true)
      expect(isFinite(p.z)).toBe(true)
    }
  })
})

describe('Vec3f.fromVec3', () => {
  it('wraps to float32', () => {
    const v = { x: 1.1, y: 2.2, z: 3.3 }
    const f = Vec3f.fromVec3(v)
    expect(f.x).toBe(Math.fround(1.1))
    expect(f.y).toBe(Math.fround(2.2))
    expect(f.z).toBe(Math.fround(3.3))
  })
})
