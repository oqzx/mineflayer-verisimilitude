import type { Bot } from 'mineflayer'
import type { Entity } from 'prismarine-entity'
import { Vec3f } from '../math/vec3f.js'
import { BallisticsEngine } from '../ballistics/engine.js'
import { MotionPredictor } from '../tracking/motion-predictor.js'
import { brentMinimize } from './brent.js'
import { detectBridgeEdge } from './bridge.js'
import type { AimResult, AimSolverConfig, ResolvedAim, MinecraftWorld } from '../types.js'

const MAX_FLIGHT_TICKS = 200
const COARSE_YAW_STEPS = 24
const COARSE_PITCH_STEPS = 24
const BRENT_ITERATIONS = 50
const HIT_EPSILON = 0.1
const MAX_MISS_THRESHOLD = 2.5
const PITCH_MIN = -Math.PI * 0.44
const PITCH_MAX = Math.PI * 0.22
const YAW_SWEEP = 0.5
const TICK_DURATION = 0.05

export class AimSolver {
  private readonly ballistics: BallisticsEngine
  private readonly predictor: MotionPredictor
  private readonly config: AimSolverConfig
  private readonly world: MinecraftWorld
  private lastTargetId: number | null = null

  constructor(config: AimSolverConfig, bot: Bot, world: MinecraftWorld) {
    this.config = config
    this.ballistics = new BallisticsEngine(bot.registry)
    this.predictor = new MotionPredictor(bot.registry)
    this.world = world
    this.predictor.setWorld(world)
  }

  compute(bot: Bot, target: Entity, weaponName: string): AimResult | null {
    if (this.lastTargetId !== target.id) {
      this.predictor.reset()
      this.lastTargetId = target.id
    }

    const now = performance.now()
    const meta = target.metadata as unknown as number[] | undefined
    const onGround = (target as unknown as { onGround?: boolean }).onGround ?? false
    const sneaking = !!(meta && (meta[0] ?? 0) & 0x02)
    const sprinting = !!(meta && (meta[0] ?? 0) & 0x08)

    this.predictor.update(target.position, onGround, sneaking, sprinting, target.yaw, now)

    const eyePos = Vec3f.fromVec3(bot.entity.position.offset(0, 1.62, 0))
    const targetPos = Vec3f.fromVec3(target.position)
    const targetHeight = target.height ?? 1.8

    const resolved = this.resolveAim(eyePos, targetPos, targetHeight)
    if (!resolved) return null

    if (this.config.bridgeKnockbackEnabled) {
      const bridge = detectBridgeEdge(bot, target)
      if (bridge) {
        const knockbackAim = this.resolveKnockbackAim(
          eyePos,
          targetPos,
          targetHeight,
          bridge.edgeDirection,
        )
        if (knockbackAim) {
          return { ...knockbackAim, weaponName, knockbackDirection: bridge.edgeDirection.toVec3() }
        }
      }
    }

    return { ...resolved, weaponName }
  }

  reset(): void {
    this.predictor.reset()
    this.lastTargetId = null
  }

  private resolveAim(origin: Vec3f, targetBase: Vec3f, targetHeight: number): ResolvedAim | null {
    const halfH = new Vec3f(0, targetHeight * 0.5, 0)
    const rawTraj = this.predictor.predictTrajectory(MAX_FLIGHT_TICKS)
    const targetTraj = rawTraj.map((p) => p.add(halfH))

    const evaluate = (yaw: number, pitch: number): number => {
      const traj = this.ballistics.generateTrajectory(
        origin.toVec3(),
        yaw,
        pitch,
        MAX_FLIGHT_TICKS,
        this.world,
      )
      let best = Infinity
      for (let i = 0; i < traj.positions.length; i++) {
        const pos = traj.positions[i]
        const tgt = targetTraj[i]
        if (!pos || !tgt) continue
        const d = pos.distanceTo(tgt)
        if (d < best) best = d
      }
      return best
    }

    const guessTarget = targetBase.add(halfH).add(this.predictor.getVelocity().scale(0.5))
    const directYaw = Math.atan2(-(guessTarget.x - origin.x), guessTarget.z - origin.z)

    let bestYaw = directYaw
    let bestPitch = 0
    let bestCost = Infinity

    for (let yi = 0; yi <= COARSE_YAW_STEPS; yi++) {
      const testYaw = directYaw - YAW_SWEEP + yi * ((YAW_SWEEP * 2) / COARSE_YAW_STEPS)
      for (let pi = 0; pi <= COARSE_PITCH_STEPS; pi++) {
        const testPitch = PITCH_MIN + pi * ((PITCH_MAX - PITCH_MIN) / COARSE_PITCH_STEPS)
        const cost = evaluate(testYaw, testPitch)
        if (cost < bestCost) {
          bestCost = cost
          bestYaw = testYaw
          bestPitch = testPitch
        }
      }
    }

    for (let iter = 0; iter < 3; iter++) {
      bestYaw = brentMinimize(
        (y) => evaluate(y, bestPitch),
        bestYaw - 0.3,
        bestYaw + 0.3,
        BRENT_ITERATIONS,
        1e-4,
      ).x

      const pitchResult = brentMinimize(
        (p) => evaluate(bestYaw, p),
        Math.max(PITCH_MIN, bestPitch - 0.25),
        Math.min(PITCH_MAX, bestPitch + 0.25),
        BRENT_ITERATIONS,
        1e-4,
      )
      bestPitch = pitchResult.x
      if (pitchResult.fx < HIT_EPSILON) break
    }

    if (evaluate(bestYaw, bestPitch) > MAX_MISS_THRESHOLD) return null

    const finalTraj = this.ballistics.generateTrajectory(
      origin.toVec3(),
      bestYaw,
      bestPitch,
      MAX_FLIGHT_TICKS,
      this.world,
    )

    let bestDist = Infinity
    let bestTime = 0
    let impactPos: Vec3f = finalTraj.positions[0] ?? origin

    for (let i = 0; i < finalTraj.positions.length; i++) {
      const pos = finalTraj.positions[i]
      const tgt = targetTraj[i]
      if (!pos || !tgt) continue
      const dist = pos.distanceTo(tgt)
      if (dist < bestDist) {
        bestDist = dist
        bestTime = i * TICK_DURATION
        impactPos = pos
      }
    }

    return {
      yaw: bestYaw,
      pitch: bestPitch,
      flightTicks: bestTime / TICK_DURATION,
      impactPosition: impactPos.toVec3(),
    }
  }

  private resolveKnockbackAim(
    origin: Vec3f,
    targetPos: Vec3f,
    targetHeight: number,
    edgeDirection: Vec3f,
  ): ResolvedAim | null {
    const halfH = new Vec3f(0, targetHeight * 0.5, 0)
    const base = this.resolveAim(origin, targetPos, targetHeight)
    if (!base) return null

    const rawTraj = this.predictor.predictTrajectory(MAX_FLIGHT_TICKS)
    const targetTraj = rawTraj.map((p) => p.add(halfH))

    const scoreAim = (yaw: number, pitch: number): number => {
      const traj = this.ballistics.generateTrajectory(
        origin.toVec3(),
        yaw,
        pitch,
        MAX_FLIGHT_TICKS,
        this.world,
      )

      let bestDist = Infinity
      let bestIdx = -1

      for (let i = 0; i < traj.positions.length; i++) {
        const pos = traj.positions[i]
        const tgt = targetTraj[i]
        if (!pos || !tgt) continue
        const d = pos.distanceTo(tgt)
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }

      if (bestDist > 1.5 || bestIdx < 0) return Infinity

      const impactVel = traj.velocities[bestIdx]
      if (!impactVel) return Infinity
      const vMag = impactVel.length()
      if (vMag < 1e-6) return Infinity

      const alignment = (impactVel.x * edgeDirection.x + impactVel.z * edgeDirection.z) / vMag

      return -(alignment - bestDist * 0.5)
    }

    const YAW_RANGE = Math.PI / 4
    const PITCH_RANGE = 0.25
    const COARSE_YAW_N = 32
    const COARSE_PITCH_N = 10

    let coarseBestYaw = base.yaw
    let coarseBestPitch = base.pitch
    let coarseBestScore = scoreAim(base.yaw, base.pitch)

    for (let yi = 0; yi <= COARSE_YAW_N; yi++) {
      const testYaw = base.yaw - YAW_RANGE + yi * ((YAW_RANGE * 2) / COARSE_YAW_N)
      for (let pi = 0; pi <= COARSE_PITCH_N; pi++) {
        const testPitch = base.pitch - PITCH_RANGE + pi * ((PITCH_RANGE * 2) / COARSE_PITCH_N)
        const s = scoreAim(testYaw, testPitch)
        if (s < coarseBestScore) {
          coarseBestScore = s
          coarseBestYaw = testYaw
          coarseBestPitch = testPitch
        }
      }
    }

    if (coarseBestScore >= 0 && scoreAim(base.yaw, base.pitch) < 0.1) return base

    let refinedYaw = coarseBestYaw
    let refinedPitch = coarseBestPitch

    for (let iter = 0; iter < 3; iter++) {
      refinedYaw = brentMinimize(
        (y) => scoreAim(y, refinedPitch),
        refinedYaw - 0.3,
        refinedYaw + 0.3,
        BRENT_ITERATIONS,
        1e-4,
      ).x

      refinedPitch = brentMinimize(
        (p) => scoreAim(refinedYaw, p),
        Math.max(PITCH_MIN, refinedPitch - 0.2),
        Math.min(PITCH_MAX, refinedPitch + 0.2),
        BRENT_ITERATIONS,
        1e-4,
      ).x
    }

    const finalTraj = this.ballistics.generateTrajectory(
      origin.toVec3(),
      refinedYaw,
      refinedPitch,
      MAX_FLIGHT_TICKS,
      this.world,
    )

    let bestDist = Infinity
    let bestTime = 0
    let impactPos: Vec3f = finalTraj.positions[0] ?? origin

    for (let i = 0; i < finalTraj.positions.length; i++) {
      const pos = finalTraj.positions[i]
      const tgt = targetTraj[i]
      if (!pos || !tgt) continue
      const dist = pos.distanceTo(tgt)
      if (dist < bestDist) {
        bestDist = dist
        bestTime = i * TICK_DURATION
        impactPos = pos
      }
    }

    if (bestDist > MAX_MISS_THRESHOLD) return base

    return {
      yaw: refinedYaw,
      pitch: refinedPitch,
      flightTicks: bestTime / TICK_DURATION,
      impactPosition: impactPos.toVec3(),
    }
  }
}
