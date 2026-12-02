import { ABILITY_COSTS } from '../config'
import {
  adjacent,
  emptyLanding,
  hasArmor,
  isEnemy,
  relocatePiece,
} from '../pieceOps'
import type { AbilityPlugin } from '../types'

export function createLurePlugin(): AbilityPlugin {
  return {
    id: 'lure',
    cost: ABILITY_COSTS.lure,
    arity: 2,
    view: {
      title: 'Приманка',
      description:
        'Сдвигает вражескую фигуру без брони на одну соседнюю свободную клетку.',
    },
    canPlay(state, side, target) {
      const [from, to] = target.squares
      if (from === undefined || to === undefined || from === to) return false
      if (!isEnemy(state, side, from) || hasArmor(state, from)) return false
      return adjacent(from, to) && emptyLanding(state, to)
    },
    execute(state, _side, target) {
      return relocatePiece(state, target.squares[0], target.squares[1])
    },
  }
}
