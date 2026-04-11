import { Vec3 } from 'vec3'
import { f32, f32add, f32sub, f32mul, f32div } from './precision.js'

interface Vec3Like {
  x: number
  y: number
  z: number
}

export class Vec3f {
  constructor(
    public x: number,
    public y: number,
    public z: number,
  ) {}

  static fromVec3(v: Vec3Like): Vec3f {
    return new Vec3f(f32(v.x), f32(v.y), f32(v.z))
  }

  clone(): Vec3f {
    return new Vec3f(this.x, this.y, this.z)
  }

  add(v: Vec3f): Vec3f {
    return new Vec3f(f32add(this.x, v.x), f32add(this.y, v.y), f32add(this.z, v.z))
  }

  sub(v: Vec3f): Vec3f {
    return new Vec3f(f32sub(this.x, v.x), f32sub(this.y, v.y), f32sub(this.z, v.z))
  }

  scale(s: number): Vec3f {
    const sf = f32(s)
    return new Vec3f(f32mul(this.x, sf), f32mul(this.y, sf), f32mul(this.z, sf))
  }

  mul(v: Vec3f): Vec3f {
    return new Vec3f(f32mul(this.x, v.x), f32mul(this.y, v.y), f32mul(this.z, v.z))
  }

  dot(v: Vec3f): number {
    return f32(f32add(f32add(f32mul(this.x, v.x), f32mul(this.y, v.y)), f32mul(this.z, v.z)))
  }

  length(): number {
    return f32(Math.sqrt(this.dot(this)))
  }

  normalize(): Vec3f {
    const len = this.length()
    return len === 0 ? new Vec3f(0, 0, 0) : this.scale(f32div(1, len))
  }

  distanceTo(v: Vec3f): number {
    const dx = f32sub(this.x, v.x)
    const dy = f32sub(this.y, v.y)
    const dz = f32sub(this.z, v.z)
    return f32(Math.sqrt(f32add(f32add(f32mul(dx, dx), f32mul(dy, dy)), f32mul(dz, dz))))
  }

  toVec3(): Vec3 {
    return new Vec3(this.x, this.y, this.z)
  }

  floored(): Vec3 {
    return new Vec3(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z))
  }
}
