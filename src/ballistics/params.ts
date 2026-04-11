import type { IndexedData } from 'minecraft-data'
import type { BallisticsParams } from '../types.js'

const ARROW_GRAVITY = 0.05
const ARROW_DRAG = Math.fround(0.99)
const ARROW_WATER_DRAG = 0.6
const ARROW_LAVA_DRAG = 1.0

export function getArrowParams(mcData: IndexedData): BallisticsParams {
  const minor = parseInt(mcData.version?.minecraftVersion?.split('.')[1] ?? '8', 10)
  const proportional = minor >= 13

  const waterGravity = proportional ? ARROW_GRAVITY / 16 : 0.02
  const lavaGravity = proportional ? ARROW_GRAVITY / 4 : 0.02

  return {
    initialVelocity: 3.0,
    drag: ARROW_DRAG,
    gravity: ARROW_GRAVITY,
    gravityThenDrag: false,
    waterDrag: ARROW_WATER_DRAG,
    lavaDrag: ARROW_LAVA_DRAG,
    waterGravity,
    lavaGravity,
  }
}

export function getTridentParams(mcData: IndexedData): BallisticsParams {
  const base = getArrowParams(mcData)
  return {
    ...base,
    waterDrag: Math.fround(0.99),
  }
}

export function getFishingBobberParams(mcData: IndexedData): BallisticsParams {
  const minor = parseInt(mcData.version?.minecraftVersion?.split('.')[1] ?? '8', 10)
  const proportional = minor >= 13
  const waterGravity = proportional ? 0.03 / 16 : 0.02
  return {
    initialVelocity: 1.0,
    drag: Math.fround(0.92),
    gravity: 0.03,
    gravityThenDrag: false,
    waterDrag: 0.6,
    lavaDrag: 1.0,
    waterGravity,
    lavaGravity: proportional ? 0.03 / 4 : 0.02,
  }
}

export const DEFAULT_ARROW_PARAMS: BallisticsParams = {
  initialVelocity: 3.0,
  drag: ARROW_DRAG,
  gravity: ARROW_GRAVITY,
  gravityThenDrag: false,
  waterDrag: ARROW_WATER_DRAG,
  lavaDrag: ARROW_LAVA_DRAG,
  waterGravity: 0.02,
  lavaGravity: 0.02,
}
