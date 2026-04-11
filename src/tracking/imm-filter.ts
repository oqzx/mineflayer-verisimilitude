import { Matrix } from '../math/matrix.js'
import type { IMMModel } from '../types.js'

const STATE_DIM = 9

export class IMMFilter {
  private readonly n: number
  private readonly Qs: Matrix[]
  private readonly trans: number[][]
  private weights: number[]
  private xs: Matrix[]
  private Ps: Matrix[]
  private fusedX: Matrix
  private fusedP: Matrix

  constructor(
    initialState: number[],
    initialCovDiag: number,
    models: IMMModel[],
    initialWeights: number[],
    transitionMatrix?: number[][],
  ) {
    this.n = models.length
    this.Qs = models.map((m) => m.Q.clone())
    this.weights = normalise(initialWeights)

    const stay = 0.85
    this.trans =
      transitionMatrix ??
      Array.from({ length: this.n }, (_, i) =>
        Array.from({ length: this.n }, (_, j) => (i === j ? stay : (1 - stay) / (this.n - 1))),
      )

    const x0 = Matrix.fromVector(initialState)
    const P0 = Matrix.identity(STATE_DIM).scale(initialCovDiag)
    this.xs = Array.from({ length: this.n }, () => x0.clone())
    this.Ps = Array.from({ length: this.n }, () => P0.clone())
    this.fusedX = x0.clone()
    this.fusedP = P0.clone()
  }

  step(measurement: number[], H: Matrix, R: Matrix, dt: number): void {
    const F = buildKinematicF(dt)

    const cBar = Array.from({ length: this.n }, (_, j) =>
      this.weights.reduce((s, wi, i) => s + (this.trans[i]?.[j] ?? 0) * wi, 0),
    )

    const mu: number[][] = Array.from({ length: this.n }, (_, i) =>
      Array.from({ length: this.n }, (_, j) => {
        const c = cBar[j] ?? 0
        return c > 1e-15 ? ((this.trans[i]?.[j] ?? 0) * (this.weights[i] ?? 0)) / c : 1 / this.n
      }),
    )

    const x0j: Matrix[] = []
    const P0j: Matrix[] = []
    for (let j = 0; j < this.n; j++) {
      const xMix = this.xs.reduce(
        (acc, xi, i) => acc.add(xi.scale(mu[i]?.[j] ?? 0)),
        Matrix.zero(STATE_DIM, 1),
      )
      const PMix = this.xs.reduce(
        (acc, xi, i) => {
          const w = mu[i]?.[j] ?? 0
          if (w < 1e-15) return acc
          const Pi = this.Ps[i] ?? Matrix.identity(STATE_DIM)
          const diff = xi.sub(xMix)
          return acc.add(Pi.add(diff.mul(diff.transpose())).scale(w))
        },
        Matrix.zero(STATE_DIM, STATE_DIM),
      )
      x0j.push(xMix)
      P0j.push(PMix)
    }

    const z = Matrix.fromVector(measurement)
    const likelihoods: number[] = []
    const newXs: Matrix[] = []
    const newPs: Matrix[] = []

    for (let j = 0; j < this.n; j++) {
      const Q = this.Qs[j] ?? Matrix.identity(STATE_DIM).scale(0.1)
      const x0 = x0j[j] ?? Matrix.zero(STATE_DIM, 1)
      const P0 = P0j[j] ?? Matrix.identity(STATE_DIM)

      const xPred = F.mul(x0)
      const PPred = F.mul(P0).mul(F.transpose()).add(Q)

      const innov = z.sub(H.mul(xPred))
      const S = H.mul(PPred).mul(H.transpose()).add(R)

      let Sinv: Matrix
      try {
        Sinv = S.inv()
      } catch {
        likelihoods.push(0)
        newXs.push(xPred)
        newPs.push(PPred)
        continue
      }

      const K = PPred.mul(H.transpose()).mul(Sinv)
      const IKH = Matrix.identity(STATE_DIM).sub(K.mul(H))
      const PUp = IKH.mul(PPred).mul(IKH.transpose()).add(K.mul(R).mul(K.transpose()))

      const mahal = innov.transpose().mul(Sinv).mul(innov).get(0, 0)
      const logL = -0.5 * (S.logDet() + Math.max(mahal, 0))
      likelihoods.push(Math.exp(Math.max(logL, -500)))

      newXs.push(xPred.add(K.mul(innov)))
      newPs.push(PUp)
    }

    this.xs = newXs
    this.Ps = newPs

    const rawW = likelihoods.map((L, j) => L * (cBar[j] ?? 0))
    const totalW = rawW.reduce((s, w) => s + w, 0)
    this.weights =
      totalW > 1e-300 ? rawW.map((w) => w / totalW) : Array<number>(this.n).fill(1 / this.n)

    this.fusedX = this.xs.reduce(
      (acc, xj, j) => acc.add(xj.scale(this.weights[j] ?? 0)),
      Matrix.zero(STATE_DIM, 1),
    )

    this.fusedP = this.xs.reduce(
      (acc, xj, j) => {
        const w = this.weights[j] ?? 0
        if (w < 1e-15) return acc
        const Pj = this.Ps[j] ?? Matrix.identity(STATE_DIM)
        const diff = xj.sub(this.fusedX)
        return acc.add(Pj.add(diff.mul(diff.transpose())).scale(w))
      },
      Matrix.zero(STATE_DIM, STATE_DIM),
    )
  }

  getState(): number[] {
    return this.fusedX.toArray()
  }

  getWeights(): number[] {
    return [...this.weights]
  }

  setWeights(priors: number[]): void {
    this.weights = normalise(priors)
  }
}

function buildKinematicF(dt: number): Matrix {
  const F = Matrix.identity(STATE_DIM)
  const dt2 = 0.5 * dt * dt
  for (let i = 0; i < 3; i++) {
    F.set(i, i + 3, dt)
    F.set(i, i + 6, dt2)
    F.set(i + 3, i + 6, dt)
  }
  return F
}

function normalise(w: number[]): number[] {
  const s = w.reduce((a, b) => a + b, 0)
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length)
}
