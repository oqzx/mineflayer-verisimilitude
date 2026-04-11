export interface BrentResult {
  x: number
  fx: number
}

export function brentMinimize(
  f: (x: number) => number,
  a: number,
  b: number,
  maxIter: number,
  tol: number,
): BrentResult {
  const PHI = 0.3819660112501051
  let x = a + PHI * (b - a)
  let w = x
  let v = x
  let fx = f(x)
  let fw = fx
  let fv = fx
  let d = 0
  let e = 0

  for (let i = 0; i < maxIter; i++) {
    const mid = 0.5 * (a + b)
    const tol1 = tol * Math.abs(x) + 1e-10

    if (Math.abs(x - mid) <= 2 * tol1 - 0.5 * (b - a)) break

    let useParabolic = false
    let p = 0
    let q = 0

    if (Math.abs(e) > tol1) {
      let r = (x - w) * (fx - fv)
      q = (x - v) * (fx - fw)
      p = (x - v) * q - (x - w) * r
      q = 2 * (q - r)
      if (q > 0) p = -p
      else q = -q
      r = e
      e = d

      if (Math.abs(p) < Math.abs(0.5 * q * r) && p > q * (a - x) && p < q * (b - x)) {
        d = p / q
        useParabolic = true
        if (x + d - a < 2 * tol1 || b - (x + d) < 2 * tol1) d = mid > x ? tol1 : -tol1
      }
    }

    if (!useParabolic) {
      e = (x < mid ? b : a) - x
      d = PHI * e
    }

    const u = Math.abs(d) >= tol1 ? x + d : x + (d > 0 ? tol1 : -tol1)
    const fu = f(u)

    if (fu <= fx) {
      if (u < x) b = x
      else a = x
      v = w
      fv = fw
      w = x
      fw = fx
      x = u
      fx = fu
    } else {
      if (u < x) a = u
      else b = u
      if (fu <= fw || w === x) {
        v = w
        fv = fw
        w = u
        fw = fu
      } else if (fu <= fv || v === x || v === w) {
        v = u
        fv = fu
      }
    }
  }

  return { x, fx }
}
