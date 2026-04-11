import type { IndexedData } from 'minecraft-data'
import { Matrix } from '../math/matrix.js'
import { Vec3f } from '../math/vec3f.js'
import { PlayerPhysics } from '../physics/player-physics.js'
import { IMMFilter } from './imm-filter.js'
import type { IMMModel, MinecraftWorld, EntityPhysicsState } from '../types.js'

interface Vec3Like {
  x: number
  y: number
  z: number
}

interface JumpState {
  lastOnGround: boolean
  lastY: number
  jumpStartTime: number
}

const MODELS: IMMModel[] = [
  { Q: buildQ(1e-4, 1e-3, 1e-3) },
  { Q: buildQ(1e-3, 1e-2, 1e-2) },
  { Q: buildQ(1e-2, 5e-2, 5e-2) },
  { Q: buildQStrafe(1e-3, 3e-2, 8e-2, 1e-4) },
]

const WEIGHTS_DEFAULT: number[] = [0.3, 0.4, 0.2, 0.1]
const WEIGHTS_SNEAKING: number[] = [0.75, 0.15, 0.05, 0.05]
const WEIGHTS_SPRINTING: number[] = [0.02, 0.18, 0.5, 0.3]

const H_POS = (() => {
  const H = Matrix.zero(3, 9)
  H.set(0, 0, 1)
  H.set(1, 1, 1)
  H.set(2, 2, 1)
  return H
})()

const R_POS = Matrix.identity(3).scale(0.01)

export class MotionPredictor {
  private readonly physics: PlayerPhysics
  private filter: IMMFilter | null = null
  private lastUpdateTime = 0
  private world: MinecraftWorld | null = null
  private jumpState: JumpState = { lastOnGround: true, lastY: 0, jumpStartTime: 0 }
  private lastSneaking = false
  private lastSprinting = false

  constructor(mcData: IndexedData) {
    this.physics = new PlayerPhysics(mcData)
  }

  setWorld(world: MinecraftWorld): void {
    this.world = world
  }

  update(
    position: Vec3Like,
    onGround: boolean,
    sneaking: boolean,
    sprinting: boolean,
    _yaw: number,
    timestamp: number,
  ): void {
    if (!this.world) return

    const dt = this.lastUpdateTime > 0 ? (timestamp - this.lastUpdateTime) / 1000 : 0.05
    this.lastUpdateTime = timestamp
    const obs = Vec3f.fromVec3(position)

    if (!this.filter) {
      this.filter = new IMMFilter(
        [obs.x, obs.y, obs.z, 0, 0, 0, 0, 0, 0],
        0.1,
        MODELS,
        sneaking ? WEIGHTS_SNEAKING : sprinting ? WEIGHTS_SPRINTING : WEIGHTS_DEFAULT,
      )
    } else {
      if (sneaking !== this.lastSneaking || sprinting !== this.lastSprinting) {
        this.filter.setWeights(
          sneaking ? WEIGHTS_SNEAKING : sprinting ? WEIGHTS_SPRINTING : WEIGHTS_DEFAULT,
        )
      }
      this.filter.step([obs.x, obs.y, obs.z], H_POS, R_POS, Math.max(dt, 1e-3))
    }

    const state = this.filter.getState()
    const vy = state[4] ?? 0
    if (this.jumpState.lastOnGround && !onGround && vy > 0.3) {
      this.jumpState.jumpStartTime = timestamp
    }

    this.jumpState.lastY = obs.y
    this.jumpState.lastOnGround = onGround
    this.lastSneaking = sneaking
    this.lastSprinting = sprinting
  }

  predictTrajectory(maxTicks: number): Vec3f[] {
    if (!this.filter || !this.world) {
      return Array.from({ length: maxTicks + 1 }, () => new Vec3f(0, 0, 0))
    }

    const state = this.filter.getState()
    const lateralAcc = new Vec3f(state[6] ?? 0, 0, state[8] ?? 0)

    const simState: EntityPhysicsState = {
      pos: new Vec3f(state[0] ?? 0, state[1] ?? 0, state[2] ?? 0),
      vel: new Vec3f(state[3] ?? 0, state[4] ?? 0, state[5] ?? 0),
      onGround: this.jumpState.lastOnGround,
      isCollidedHorizontally: false,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      sneaking: this.lastSneaking,
      sprinting: this.lastSprinting,
      jumpTicks: 0,
      moveForward: 0,
      moveStrafe: 0,
      yaw: 0,
    }

    const trajectory: Vec3f[] = [simState.pos.clone()]
    const dt = 0.05

    for (let tick = 1; tick <= maxTicks; tick++) {
      simState.vel = new Vec3f(
        simState.vel.x + lateralAcc.x * dt,
        simState.vel.y,
        simState.vel.z + lateralAcc.z * dt,
      )
      const result = this.physics.simulateTick(simState, this.world)
      simState.pos = result.pos
      simState.vel = result.vel
      simState.onGround = result.onGround
      simState.isCollidedHorizontally = result.isCollidedHorizontally
      simState.isInWater = result.isInWater
      simState.isInLava = result.isInLava
      simState.isInWeb = result.isInWeb
      trajectory.push(result.pos.clone())
    }

    return trajectory
  }

  getVelocity(): Vec3f {
    if (!this.filter) return new Vec3f(0, 0, 0)
    const s = this.filter.getState()
    return new Vec3f(s[3] ?? 0, s[4] ?? 0, s[5] ?? 0)
  }

  reset(): void {
    this.filter = null
    this.lastUpdateTime = 0
    this.jumpState = { lastOnGround: true, lastY: 0, jumpStartTime: 0 }
    this.lastSneaking = false
    this.lastSprinting = false
  }
}

function buildQ(posNoise: number, velNoise: number, accNoise: number): Matrix {
  const q = Matrix.zero(9, 9)
  for (let i = 0; i < 3; i++) {
    q.set(i, i, posNoise)
    q.set(i + 3, i + 3, velNoise)
    q.set(i + 6, i + 6, accNoise)
  }
  return q
}

function buildQStrafe(
  posNoise: number,
  velNoise: number,
  horizAccNoise: number,
  vertAccNoise: number,
): Matrix {
  const q = Matrix.zero(9, 9)
  for (let i = 0; i < 3; i++) {
    q.set(i, i, posNoise)
    q.set(i + 3, i + 3, velNoise)
    q.set(i + 6, i + 6, i === 1 ? vertAccNoise : horizAccNoise)
  }
  return q
}
