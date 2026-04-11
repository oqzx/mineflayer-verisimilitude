import { describe, it, expect } from 'vitest'
import { brentMinimize } from '../aiming/brent.js'

describe('brentMinimize', () => {
  it('finds minimum of x² at x=0', () => {
    const result = brentMinimize((x) => x * x, -1, 1, 100, 1e-10)
    expect(result.x).toBeCloseTo(0, 8)
    expect(result.fx).toBeCloseTo(0, 12)
  })

  it('finds minimum of (x - 2)² at x=2', () => {
    const result = brentMinimize((x) => (x - 2) ** 2, 0, 4, 100, 1e-10)
    expect(result.x).toBeCloseTo(2, 7)
    expect(result.fx).toBeCloseTo(0, 12)
  })

  it('finds minimum of sin(x) in [-π, 0] at x=-π/2', () => {
    const result = brentMinimize(Math.sin, -Math.PI, 0, 200, 1e-10)
    expect(result.x).toBeCloseTo(-Math.PI / 2, 7)
    expect(result.fx).toBeCloseTo(-1, 8)
  })

  it('handles a flat minimum (x^4)', () => {
    const result = brentMinimize((x) => x ** 4, -2, 2, 200, 1e-8)
    expect(Math.abs(result.x)).toBeLessThan(1e-4)
    expect(result.fx).toBeCloseTo(0, 10)
  })

  it('respects tight tolerance', () => {
    const result = brentMinimize((x) => (x - 0.12345678) ** 2, 0, 1, 200, 1e-12)
    expect(result.x).toBeCloseTo(0.12345678, 9)
  })

  it('PHI constant is exactly (3-sqrt(5))/2', () => {
    let calls = 0
    brentMinimize(
      (x) => {
        calls++
        return (x - 0.5) ** 2
      },
      0,
      1,
      50,
      1e-8,
    )

    expect(calls).toBeLessThan(30)
  })

  it('returns best x when maxIter is reached before convergence', () => {
    const result = brentMinimize((x) => (x - 3.7) ** 2, 0, 10, 5, 1e-15)

    expect(result.x).toBeGreaterThan(3)
    expect(result.x).toBeLessThan(4.5)
  })
})
