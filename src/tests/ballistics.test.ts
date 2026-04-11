import { describe, it, expect } from 'vitest'
import { BallisticsEngine } from '../ballistics/engine.js'
import { Vec3f } from '../math/vec3f.js'
import type { MinecraftWorld, MinecraftBlock } from '../types.js'
import type { IndexedData } from 'minecraft-data'
import { Vec3 } from 'vec3'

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

function emptyWorld(): MinecraftWorld {
  return {
    getBlock(_pos) {
      return makeBlock(0, 'air', 'empty', [])
    },
  }
}

function mockMcData(): IndexedData {
  return {
    blocksByName: {},
  } as unknown as IndexedData
}

function worldWithBlock(bx: number, by: number, bz: number): MinecraftWorld {
  return {
    getBlock(pos: Vec3) {
      if (pos.x === bx && pos.y === by && pos.z === bz) {
        return makeBlock(1, 'stone', 'block', [[0, 0, 0, 1, 1, 1]])
      }
      return makeBlock(0, 'air', 'empty', [])
    },
  }
}

describe('BallisticsEngine', () => {
  const engine = new BallisticsEngine(mockMcData())

  describe('generateTrajectory — empty world', () => {
    it('produces at least 2 positions', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 20, emptyWorld())
      expect(result.positions.length).toBeGreaterThanOrEqual(2)
    })

    it('first position equals origin', () => {
      const origin = new Vec3(5, 70, 5)
      const result = engine.generateTrajectory(origin, 0, 0, 20, emptyWorld())
      expect(result.positions[0]?.x).toBeCloseTo(5, 4)
      expect(result.positions[0]?.y).toBeCloseTo(70, 4)
      expect(result.positions[0]?.z).toBeCloseTo(5, 4)
    })

    it('arrow falls due to gravity (y decreases over time at pitch=0)', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 100, emptyWorld())
      const first = result.positions[1]
      const last = result.positions[result.positions.length - 1]
      expect(last!.y).toBeLessThan(first!.y)
    })

    it('arrow travels in +Z direction at yaw=0, pitch=0', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 20, emptyWorld())
      const p1 = result.positions[1]!
      expect(p1.z).toBeGreaterThan(0)
      expect(Math.abs(p1.x)).toBeLessThan(1e-3)
    })

    it('positions and velocities arrays have the same length', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 50, emptyWorld())
      expect(result.positions.length).toBe(result.velocities.length)
    })

    it('tickTimes are monotonically increasing', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 30, emptyWorld())
      for (let i = 1; i < result.tickTimes.length; i++) {
        expect(result.tickTimes[i]!).toBeGreaterThan(result.tickTimes[i - 1]!)
      }
    })
  })

  describe('generateTrajectory — block collision', () => {
    it('stops when hitting a solid block', () => {
      const world = worldWithBlock(0, 64, 5)
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 200, world)
      expect(result.positions.length).toBeLessThan(200)
    })
  })

  describe('swept AABB — thin block anti-tunnelling', () => {
    it('detects collision with thin block when approached head-on', () => {
      const world = worldWithBlock(0, 64, 3)
      const resultHit = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 200, world)
      const maxZ = Math.max(...resultHit.positions.map((p) => p.z))
      expect(maxZ).toBeLessThan(4)
    })
  })

  describe('interpolatePosition', () => {
    it('returns first position at t=0', () => {
      const result = engine.generateTrajectory(new Vec3(1, 2, 3), 0, 0, 10, emptyWorld())
      const interp = engine.interpolatePosition(result.positions, result.tickTimes, 0)
      expect(interp.x).toBeCloseTo(1, 3)
    })

    it('returns last position at t beyond end', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 5, emptyWorld())
      const lastTime = result.tickTimes[result.tickTimes.length - 1]!
      const last = result.positions[result.positions.length - 1]!
      const interp = engine.interpolatePosition(result.positions, result.tickTimes, lastTime + 1)
      expect(interp.y).toBeCloseTo(last.y, 3)
    })

    it('interpolates linearly between two known ticks', () => {
      const result = engine.generateTrajectory(new Vec3(0, 64, 0), 0, 0, 10, emptyWorld())
      const t0 = result.tickTimes[2]!
      const t1 = result.tickTimes[3]!
      const mid = (t0 + t1) / 2
      const p0 = result.positions[2]!
      const p1 = result.positions[3]!
      const interp = engine.interpolatePosition(result.positions, result.tickTimes, mid)
      expect(interp.y).toBeCloseTo((p0.y + p1.y) / 2, 2)
    })
  })
})

describe('Vec3f', () => {
  it('add is f32', () => {
    const a = new Vec3f(1.5, 2.5, 3.5)
    const b = new Vec3f(0.1, 0.2, 0.3)
    const c = a.add(b)
    expect(c.x).toBe(Math.fround(1.6))
  })

  it('normalize returns unit vector', () => {
    const v = new Vec3f(3, 4, 0)
    const n = v.normalize()
    expect(n.length()).toBeCloseTo(1, 5)
  })

  it('normalize of zero vector returns zero', () => {
    const v = new Vec3f(0, 0, 0)
    const n = v.normalize()
    expect(n.x).toBe(0)
    expect(n.y).toBe(0)
    expect(n.z).toBe(0)
  })

  it('distanceTo is symmetric', () => {
    const a = new Vec3f(1, 2, 3)
    const b = new Vec3f(4, 5, 6)
    expect(a.distanceTo(b)).toBeCloseTo(b.distanceTo(a), 5)
  })

  it('dot product is correct', () => {
    const a = new Vec3f(1, 0, 0)
    const b = new Vec3f(0, 1, 0)
    expect(a.dot(b)).toBeCloseTo(0, 6)
    const c = new Vec3f(1, 0, 0)
    expect(a.dot(c)).toBeCloseTo(1, 6)
  })
})
