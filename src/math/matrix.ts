export class Matrix {
  constructor(
    public readonly rows: number,
    public readonly cols: number,
    public readonly data: Float64Array,
  ) {}

  static zero(rows: number, cols: number): Matrix {
    return new Matrix(rows, cols, new Float64Array(rows * cols))
  }

  static identity(n: number): Matrix {
    const m = Matrix.zero(n, n)
    for (let i = 0; i < n; i++) m.set(i, i, 1)
    return m
  }

  static fromVector(v: number[]): Matrix {
    const m = Matrix.zero(v.length, 1)
    v.forEach((val, i) => m.set(i, 0, val))
    return m
  }

  get(i: number, j: number): number {
    return this.data[i * this.cols + j] ?? 0
  }

  set(i: number, j: number, v: number): void {
    this.data[i * this.cols + j] = v
  }

  clone(): Matrix {
    return new Matrix(this.rows, this.cols, new Float64Array(this.data))
  }

  add(other: Matrix): Matrix {
    const result = Matrix.zero(this.rows, this.cols)
    for (let i = 0; i < this.data.length; i++)
      result.data[i] = (this.data[i] ?? 0) + (other.data[i] ?? 0)
    return result
  }

  sub(other: Matrix): Matrix {
    const result = Matrix.zero(this.rows, this.cols)
    for (let i = 0; i < this.data.length; i++)
      result.data[i] = (this.data[i] ?? 0) - (other.data[i] ?? 0)
    return result
  }

  mul(other: Matrix): Matrix {
    const result = Matrix.zero(this.rows, other.cols)
    for (let i = 0; i < this.rows; i++) {
      for (let k = 0; k < this.cols; k++) {
        const aik = this.get(i, k)
        if (aik === 0) continue
        for (let j = 0; j < other.cols; j++)
          result.set(i, j, result.get(i, j) + aik * other.get(k, j))
      }
    }
    return result
  }

  scale(s: number): Matrix {
    const result = Matrix.zero(this.rows, this.cols)
    for (let i = 0; i < this.data.length; i++) result.data[i] = (this.data[i] ?? 0) * s
    return result
  }

  transpose(): Matrix {
    const result = Matrix.zero(this.cols, this.rows)
    for (let i = 0; i < this.rows; i++)
      for (let j = 0; j < this.cols; j++) result.set(j, i, this.get(i, j))
    return result
  }

  inv(): Matrix {
    if (this.rows !== this.cols) throw new Error('Matrix must be square to invert')
    const n = this.rows
    const aug = new Float64Array(n * n * 2)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) aug[i * (n * 2) + j] = this.get(i, j)
      aug[i * (n * 2) + n + i] = 1
    }
    for (let i = 0; i < n; i++) {
      let pivot = i
      for (let j = i + 1; j < n; j++) {
        if (Math.abs(aug[j * (n * 2) + i] ?? 0) > Math.abs(aug[pivot * (n * 2) + i] ?? 0)) pivot = j
      }
      if (pivot !== i) {
        for (let j = 0; j < n * 2; j++) {
          const tmp = aug[i * (n * 2) + j] ?? 0
          aug[i * (n * 2) + j] = aug[pivot * (n * 2) + j] ?? 0
          aug[pivot * (n * 2) + j] = tmp
        }
      }
      const div = aug[i * (n * 2) + i] ?? 0
      if (Math.abs(div) < 1e-15) throw new Error('Matrix is singular or nearly singular')
      for (let j = 0; j < n * 2; j++) aug[i * (n * 2) + j] = (aug[i * (n * 2) + j] ?? 0) / div
      for (let j = 0; j < n; j++) {
        if (j === i) continue
        const factor = aug[j * (n * 2) + i] ?? 0
        for (let k = 0; k < n * 2; k++)
          aug[j * (n * 2) + k] = (aug[j * (n * 2) + k] ?? 0) - factor * (aug[i * (n * 2) + k] ?? 0)
      }
    }
    const result = Matrix.zero(n, n)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) result.set(i, j, aug[i * (n * 2) + n + j] ?? 0)
    return result
  }

  logDet(): number {
    if (this.rows !== this.cols) throw new Error('logDet requires a square matrix')
    const n = this.rows
    const a = new Float64Array(this.data)
    let logAbs = 0
    for (let i = 0; i < n; i++) {
      let pivot = i
      for (let j = i + 1; j < n; j++) {
        if (Math.abs(a[j * n + i] ?? 0) > Math.abs(a[pivot * n + i] ?? 0)) pivot = j
      }
      if (pivot !== i) {
        for (let k = 0; k < n; k++) {
          const tmp = a[i * n + k] ?? 0
          a[i * n + k] = a[pivot * n + k] ?? 0
          a[pivot * n + k] = tmp
        }
      }
      const diag = a[i * n + i] ?? 0
      if (Math.abs(diag) < 1e-15) return -Infinity
      logAbs += Math.log(Math.abs(diag))
      for (let j = i + 1; j < n; j++) {
        const factor = (a[j * n + i] ?? 0) / diag
        for (let k = i; k < n; k++)
          a[j * n + k] = (a[j * n + k] ?? 0) - factor * (a[i * n + k] ?? 0)
      }
    }
    return logAbs
  }

  toArray(): number[] {
    return Array.from(this.data)
  }
}
