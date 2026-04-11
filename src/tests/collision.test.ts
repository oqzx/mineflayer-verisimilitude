import { describe, it, expect } from 'vitest'
import { AABB } from '../math/aabb.js'
import { Vec3f } from '../math/vec3f.js'
import { f32, f32add, f32sub, f32mul, f32div } from '../math/precision.js'
import { Matrix } from '../math/matrix.js'
import { CollisionWorld } from '../collision/world.js'
import type { IndexedData } from 'minecraft-data'
import type { MinecraftWorld, MinecraftBlock } from '../types.js'
import { Vec3 } from 'vec3'

function mockMcData(extraBlocks: Record<string, number> = {}): IndexedData {
  const blocksByName: Record<string, { id: number }> = {}
  for (const [name, id] of Object.entries(extraBlocks)) {
    blocksByName[name] = { id }
  }
  return { blocksByName } as unknown as IndexedData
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

function worldWithType(type: number, name: string): MinecraftWorld {
  return {
    getBlock() {
      return makeBlock(type, name, 'block', [[0, 0, 0, 1, 1, 1]])
    },
  }
}

describe('AABB', () => {
  it('intersects when overlapping', () => {
    const a = new AABB(0, 0, 0, 1, 1, 1)
    const b = new AABB(0.5, 0.5, 0.5, 1.5, 1.5, 1.5)
    expect(a.intersects(b)).toBe(true)
  })

  it('does not intersect when separate', () => {
    const a = new AABB(0, 0, 0, 1, 1, 1)
    const b = new AABB(2, 0, 0, 3, 1, 1)
    expect(a.intersects(b)).toBe(false)
  })

  it('does not intersect when just touching (exclusive bounds)', () => {
    const a = new AABB(0, 0, 0, 1, 1, 1)
    const b = new AABB(1, 0, 0, 2, 1, 1)

    expect(a.intersects(b)).toBe(false)
  })

  it('expand increases all sides', () => {
    const a = new AABB(1, 1, 1, 2, 2, 2)
    const b = a.expand(0.5, 0.5, 0.5)
    expect(b.minX).toBeCloseTo(0.5, 5)
    expect(b.maxX).toBeCloseTo(2.5, 5)
  })

  it('contract shrinks all sides', () => {
    const a = new AABB(0, 0, 0, 2, 2, 2)
    const b = a.contract(0.5, 0.5, 0.5)
    expect(b.minX).toBeCloseTo(0.5, 5)
    expect(b.maxX).toBeCloseTo(1.5, 5)
  })

  it('fromBlockShape uses float32 precision', () => {
    const pos = new Vec3(1, 2, 3)
    const shape = [0, 0, 0, 1, 1, 1]
    const aabb = AABB.fromBlockShape(shape, pos)
    expect(aabb.minX).toBe(Math.fround(1))
    expect(aabb.maxY).toBe(Math.fround(3))
  })

  it('clone produces an independent copy', () => {
    const a = new AABB(1, 2, 3, 4, 5, 6)
    const b = a.clone()
    expect(b.minX).toBe(a.minX)
    ;(b as { minX: number }).minX = 99
    expect(a.minX).toBe(1)
  })
})

describe('f32 precision helpers', () => {
  it('f32 wraps to float32', () => {
    expect(f32(1 / 3)).toBe(Math.fround(1 / 3))
  })

  it('f32add rounds result', () => {
    expect(f32add(0.1, 0.2)).toBe(Math.fround(0.1 + 0.2))
  })

  it('f32sub rounds result', () => {
    expect(f32sub(1.5, 0.3)).toBe(Math.fround(1.5 - 0.3))
  })

  it('f32mul rounds result', () => {
    expect(f32mul(3.14, 2.72)).toBe(Math.fround(3.14 * 2.72))
  })

  it('f32div rounds result', () => {
    expect(f32div(1, 3)).toBe(Math.fround(1 / 3))
  })
})

describe('Matrix', () => {
  it('identity diagonal is 1, off-diagonal is 0', () => {
    const I = Matrix.identity(3)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        expect(I.get(i, j)).toBe(i === j ? 1 : 0)
      }
    }
  })

  it('mul: I × A = A', () => {
    const I = Matrix.identity(3)
    const A = Matrix.zero(3, 3)
    A.set(0, 1, 5)
    A.set(2, 2, 7)
    const result = I.mul(A)
    expect(result.get(0, 1)).toBe(5)
    expect(result.get(2, 2)).toBe(7)
  })

  it('transpose of identity is identity', () => {
    const I = Matrix.identity(4)
    const T = I.transpose()
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        expect(T.get(i, j)).toBe(I.get(i, j))
      }
    }
  })

  it('inv: A × A⁻¹ ≈ I', () => {
    const A = Matrix.zero(3, 3)
    A.set(0, 0, 2)
    A.set(1, 1, 3)
    A.set(2, 2, 4)
    const Ainv = A.inv()
    const result = A.mul(Ainv)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        expect(result.get(i, j)).toBeCloseTo(i === j ? 1 : 0, 8)
      }
    }
  })

  it('inv throws on singular matrix', () => {
    const A = Matrix.zero(2, 2)

    expect(() => A.inv()).toThrow()
  })

  it('fromVector creates a column vector', () => {
    const v = Matrix.fromVector([1, 2, 3])
    expect(v.rows).toBe(3)
    expect(v.cols).toBe(1)
    expect(v.get(1, 0)).toBe(2)
  })

  it('scale multiplies all elements', () => {
    const A = Matrix.identity(2).scale(3)
    expect(A.get(0, 0)).toBe(3)
    expect(A.get(0, 1)).toBe(0)
  })

  it('logDet of identity(n) is 0', () => {
    const I = Matrix.identity(4)
    expect(I.logDet()).toBeCloseTo(0, 10)
  })

  it('logDet of diagonal matrix is sum of log(diag)', () => {
    const D = Matrix.zero(3, 3)
    D.set(0, 0, 2)
    D.set(1, 1, 3)
    D.set(2, 2, 5)
    const expected = Math.log(2) + Math.log(3) + Math.log(5)
    expect(D.logDet()).toBeCloseTo(expected, 8)
  })
})

describe('CollisionWorld', () => {
  it('isInWeb returns true for cobweb block', () => {
    const cw = new CollisionWorld(mockMcData({ cobweb: 7 }))
    const world = worldWithType(7, 'cobweb')
    expect(cw.isInWeb(world, new AABB(0, 0, 0, 1, 1, 1))).toBe(true)
  })

  it('isInWeb returns true for legacy "web" block id', () => {
    const cw = new CollisionWorld(mockMcData({ web: 30 }))
    const world = worldWithType(30, 'web')
    expect(cw.isInWeb(world, new AABB(0, 0, 0, 1, 1, 1))).toBe(true)
  })

  it('isInWeb returns false for air', () => {
    const cw = new CollisionWorld(mockMcData({ cobweb: 7 }))
    const world: MinecraftWorld = {
      getBlock() {
        return makeBlock(0, 'air', 'empty', [])
      },
    }
    expect(cw.isInWeb(world, new AABB(0, 0, 0, 1, 1, 1))).toBe(false)
  })

  it('getSlipperiness returns 0.989 for blue_ice', () => {
    const cw = new CollisionWorld(mockMcData({ blue_ice: 42 }))

    const world = worldWithType(42, 'blue_ice')
    expect(cw.getSlipperiness(world, new Vec3f(0, 1, 0))).toBeCloseTo(0.989, 5)
  })

  it('getSlipperiness returns 0.98 for ice', () => {
    const cw = new CollisionWorld(mockMcData({ ice: 79 }))
    const world = worldWithType(79, 'ice')
    expect(cw.getSlipperiness(world, new Vec3f(0, 1, 0))).toBeCloseTo(0.98, 5)
  })

  it('getSlipperiness returns 0.6 for normal ground', () => {
    const cw = new CollisionWorld(mockMcData())
    const world = worldWithType(1, 'stone')
    expect(cw.getSlipperiness(world, new Vec3f(0, 1, 0))).toBeCloseTo(0.6, 5)
  })

  it('isSoulsand returns true for soul_sand block', () => {
    const cw = new CollisionWorld(mockMcData({ soul_sand: 88 }))
    const world = worldWithType(88, 'soul_sand')
    expect(cw.isSoulsand(world, new Vec3f(0, 1, 0))).toBe(true)
  })

  it('isOnClimbable returns true for twisting_vines', () => {
    const cw = new CollisionWorld(mockMcData({ twisting_vines: 11 }))
    const world = worldWithType(11, 'twisting_vines')
    expect(cw.isOnClimbable(world, new Vec3f(0.5, 0.5, 0.5))).toBe(true)
  })

  it('waterBlockIds and lavaBlockIds are exposed', () => {
    const cw = new CollisionWorld(mockMcData({ water: 9, lava: 11 }))
    expect(cw.waterBlockIds).toBeInstanceOf(Set)
    expect(cw.lavaBlockIds).toBeInstanceOf(Set)
  })
})
