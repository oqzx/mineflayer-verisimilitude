import mineflayer, { type Bot } from 'mineflayer'
import type { Entity } from 'prismarine-entity'
import { AimSolver, BallisticsEngine, createWorld } from '../src'
import type { MinecraftWorld } from '../src'

const WEAPON = 'bow'
const SERVER_HOST = 'localhost'
const SERVER_PORT = 25565
const USERNAME = 'VerisimilitudeBot'

const bot: Bot = mineflayer.createBot({
  host: SERVER_HOST,
  port: SERVER_PORT,
  username: USERNAME,
})

let solver: AimSolver | null = null
let ballistics: BallisticsEngine | null = null
let world: MinecraftWorld | null = null

bot.once('spawn', () => {
  world = createWorld(bot)
  solver = new AimSolver({ bridgeKnockbackEnabled: true }, bot, world)
  ballistics = new BallisticsEngine(bot.registry)
  bot.chat('Verisimilitude ready.')
})

bot.on('physicsTick', () => {
  if (!solver || !world) return

  const target = nearestPlayer(bot)
  if (!target) return

  const aim = solver.compute(bot, target, WEAPON)
  if (!aim) return

  bot.look(aim.yaw, aim.pitch, true)

  if (aim.flightTicks < 5) {
    bot.activateItem()
  }
})

bot.on('chat', (_username: string, message: string) => {
  if (message === 'trajectory' && ballistics && world) {
    const target = nearestPlayer(bot)
    if (!target) return

    const eye = bot.entity.position.offset(0, 1.62, 0)
    const traj = ballistics.generateTrajectory(eye, bot.entity.yaw, bot.entity.pitch, 100, world)

    bot.chat(
      `Trajectory: ${traj.positions.length} ticks, ` +
        `impact at ${traj.positions.at(-1)?.toVec3().toString() ?? 'unknown'}`,
    )
  }
})

bot.on('error', (err: Error) => {
  console.error('Bot error:', err)
})

function nearestPlayer(b: Bot): Entity | null {
  let nearest: Entity | null = null
  let nearestDist = Infinity

  for (const entity of Object.values(b.entities)) {
    if (entity.type !== 'player' || entity.username === b.username) continue
    const dist = entity.position.distanceTo(b.entity.position)
    if (dist < nearestDist) {
      nearestDist = dist
      nearest = entity
    }
  }

  return nearest
}
