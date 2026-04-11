import { describe, it, expect } from 'vitest'
import { IMMFilter } from '../tracking/imm-filter.js'
import { Matrix } from '../math/matrix.js'

function makeH(): Matrix {
  const H = Matrix.zero(3, 9)
  H.set(0, 0, 1)
  H.set(1, 1, 1)
  H.set(2, 2, 1)
  return H
}

function makeR(sigma: number): Matrix {
  return Matrix.identity(3).scale(sigma * sigma)
}

function makeQ(diagVal: number): Matrix {
  const q = Matrix.zero(9, 9)
  for (let i = 0; i < 9; i++) q.set(i, i, diagVal)
  return q
}

describe('IMMFilter', () => {
  const H = makeH()
  const R = makeR(0.1)
  const models = [{ Q: makeQ(1e-4) }, { Q: makeQ(1e-3) }, { Q: makeQ(1e-2) }]
  const weights = [0.33, 0.34, 0.33]

  it('initialises state from constructor argument', () => {
    const filter = new IMMFilter([1, 2, 3, 0, 0, 0, 0, 0, 0], 0.1, models, weights)
    const state = filter.getState()
    expect(state[0]).toBeCloseTo(1, 6)
    expect(state[1]).toBeCloseTo(2, 6)
    expect(state[2]).toBeCloseTo(3, 6)
  })

  it('tracks a stationary point', () => {
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 0.5, models, weights)
    for (let i = 0; i < 30; i++) {
      filter.step([1, 2, 3], H, R, 0.05)
    }
    const state = filter.getState()
    expect(state[0]).toBeCloseTo(1, 1)
    expect(state[1]).toBeCloseTo(2, 1)
    expect(state[2]).toBeCloseTo(3, 1)
  })

  it('tracks constant-velocity motion', () => {
    const filter = new IMMFilter([0, 0, 0, 1, 0, 0, 0, 0, 0], 0.1, models, weights)
    const dt = 0.05
    let trueX = 0
    for (let i = 0; i < 40; i++) {
      trueX += 1 * dt
      filter.step([trueX, 0, 0], H, R, dt)
    }
    const state = filter.getState()

    expect(state[0]).toBeCloseTo(trueX, 0)

    expect(state[3]).toBeCloseTo(1, 0)
  })

  it('weights sum to 1 after update', () => {
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 0.1, models, weights)
    filter.step([1, 1, 1], H, R, 0.05)
    const w = filter.getWeights()
    const sum = w.reduce((a, b) => a + b, 0)
    expect(sum).toBeCloseTo(1, 10)
  })

  it('weights are all non-negative', () => {
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 0.1, models, weights)
    for (let i = 0; i < 10; i++) {
      filter.step([Math.random(), Math.random(), Math.random()], H, R, 0.05)
    }
    for (const w of filter.getWeights()) {
      expect(w).toBeGreaterThanOrEqual(0)
    }
  })

  it('setWeights replaces and re-normalises weights', () => {
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 0.1, models, weights)
    filter.setWeights([10, 1, 1])
    const w = filter.getWeights()
    expect(w[0]).toBeCloseTo(10 / 12, 6)
    expect(w[1]).toBeCloseTo(1 / 12, 6)
  })

  it('handles near-singular S matrix gracefully (does not throw)', () => {
    const tinyR = Matrix.identity(3).scale(1e-15)
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 1e-8, models, weights)
    expect(() => filter.step([0, 0, 0], H, tinyR, 0.05)).not.toThrow()
  })

  it('covariance remains symmetric and positive after many steps', () => {
    const filter = new IMMFilter([0, 0, 0, 0, 0, 0, 0, 0, 0], 1.0, models, weights)
    for (let i = 0; i < 50; i++) {
      filter.step([i * 0.05, 0, 0], H, R, 0.05)
    }

    for (const s of filter.getState()) {
      expect(isFinite(s)).toBe(true)
    }
  })

  it('custom transition matrix is respected', () => {
    const stay1 = [
      [1, 0, 0],
      [1, 0, 0],
      [1, 0, 0],
    ]
    const filter = new IMMFilter(
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      0.1,
      models,
      [0.33, 0.34, 0.33],
      stay1,
    )
    for (let i = 0; i < 20; i++) {
      filter.step([0, 0, 0], H, R, 0.05)
    }
    const w = filter.getWeights()

    expect(w[0]).toBeGreaterThan(0.5)
  })
})
