import type { Vec3 } from 'vec3'
import { f32, f32add, f32sub } from './precision.js'

export class AABB {
  constructor(
    public minX: number,
    public minY: number,
    public minZ: number,
    public maxX: number,
    public maxY: number,
    public maxZ: number,
  ) {}

  static fromBlockShape(shape: number[], blockPos: Vec3): AABB {
    return new AABB(
      f32add(blockPos.x, f32(shape[0] ?? 0)),
      f32add(blockPos.y, f32(shape[1] ?? 0)),
      f32add(blockPos.z, f32(shape[2] ?? 0)),
      f32add(blockPos.x, f32(shape[3] ?? 1)),
      f32add(blockPos.y, f32(shape[4] ?? 1)),
      f32add(blockPos.z, f32(shape[5] ?? 1)),
    )
  }

  offset(dx: number, dy: number, dz: number): AABB {
    return new AABB(
      f32add(this.minX, dx),
      f32add(this.minY, dy),
      f32add(this.minZ, dz),
      f32add(this.maxX, dx),
      f32add(this.maxY, dy),
      f32add(this.maxZ, dz),
    )
  }

  expand(dx: number, dy: number, dz: number): AABB {
    return new AABB(
      f32sub(this.minX, dx),
      f32sub(this.minY, dy),
      f32sub(this.minZ, dz),
      f32add(this.maxX, dx),
      f32add(this.maxY, dy),
      f32add(this.maxZ, dz),
    )
  }

  contract(dx: number, dy: number, dz: number): AABB {
    return new AABB(
      f32add(this.minX, dx),
      f32add(this.minY, dy),
      f32add(this.minZ, dz),
      f32sub(this.maxX, dx),
      f32sub(this.maxY, dy),
      f32sub(this.maxZ, dz),
    )
  }

  intersects(other: AABB): boolean {
    return (
      this.minX < other.maxX &&
      this.maxX > other.minX &&
      this.minY < other.maxY &&
      this.maxY > other.minY &&
      this.minZ < other.maxZ &&
      this.maxZ > other.minZ
    )
  }

  clone(): AABB {
    return new AABB(this.minX, this.minY, this.minZ, this.maxX, this.maxY, this.maxZ)
  }
}
