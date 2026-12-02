import { generateLegalMoves } from '../../chess/moves'
import type { ChessMove, Color, Square } from '../../chess/types'
import {
  makeSquare,
  opposite,
  pieceColor,
  pieceType,
  squareFile,
  squareRank,
} from '../../chess/types'
import {
  ABILITY_COSTS,
  ARMOR_TURNS,
  CLONE_ROUNDS,
  FREEZE_TURNS,
} from '../config'
import { ARMOR_TYPE } from '../effects/armor'
import { CLONE_TYPE } from '../effects/clone'
import { FREEZE_TYPE } from '../effects/freeze'
import { SHIELD_TYPE } from '../effects/shield'
import { TRAP_TYPE } from '../effects/trap'
import { WALL_TYPE } from '../effects/wall'
import { occupancyFromEffects, filterMovesThroughEffects } from '../hooks/pipeline'
import {
  adjacent,
  flipPiece,
  hasArmor,
  hasTrap,
  hasWall,
  isLeapLanding,
  relocatePiece,
  resolveTrap,
  swapSquares,
} from '../pieceOps'
import { addEffect, cloneAbilityState, removeEffectsOfType } from '../state'
import type { AbilityChessState, AbilityPlugin, EffectHandler } from '../types'
import { createCursePlugin } from './curse'
import { createFireballPlugin } from './fireball'
import { createGhostPlugin } from './ghost'
import { createHealPlugin } from './heal'
import { createLinkPlugin } from './link'
import { createLurePlugin } from './lure'
import { createSagePlugin } from './sage'
import { createWerewolfPlugin } from './werewolf'

function friendly(state: AbilityChessState, side: Color, sq: Square): boolean {
  const piece = state.chess.board[sq]
  return Boolean(piece && pieceColor(piece) === side)
}

function enemy(state: AbilityChessState, side: Color, sq: Square): boolean {
  const piece = state.chess.board[sq]
  return Boolean(piece && pieceColor(piece) !== side)
}

function emptyLanding(state: AbilityChessState, sq: Square): boolean {
  return state.chess.board[sq] === null && !hasWall(state, sq)
}

function chessMoves(state: AbilityChessState, handlers: EffectHandler[]): ChessMove[] {
  return generateLegalMoves(state.chess, {
    occupancy: occupancyFromEffects(state, handlers),
    policy: 'king-capture',
    filterFrom: (from, moves) =>
      filterMovesThroughEffects(from, moves, state, handlers),
  })
}

function capturable(moves: ChessMove[], sq: Square): boolean {
  return moves.some((m) => {
    if (m.capture && m.to === sq) return true
    if (!m.isEnPassant) return false
    return makeSquare(squareFile(m.to), squareRank(m.from)) === sq
  })
}

export function createAbilityPlugins(
  handlers: EffectHandler[],
): AbilityPlugin[] {
  const byType = new Map(handlers.map((h) => [h.typeId, h]))

  const shield: AbilityPlugin = {
    id: 'shield',
    cost: ABILITY_COSTS.shield,
    arity: 1,
    view: {
      title: 'Щит',
      description:
        'Защищает свою фигуру от одного взятия. Атакующий отлетает назад, ход его закончен.',
      overlay: 'shield',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return sq !== undefined && friendly(state, side, sq)
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        { typeId: SHIELD_TYPE, migrateWithPiece: true },
        byType.get(SHIELD_TYPE),
      )
    },
  }

  const armor: AbilityPlugin = {
    id: 'armor',
    cost: ABILITY_COSTS.armor,
    arity: 1,
    view: {
      title: 'Броня',
      description:
        'Три хода противника фигура не получает заморозку, переманивание, чужой прыжок и ловушку.',
      overlay: 'armor',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return sq !== undefined && friendly(state, side, sq)
    },
    execute(state, side, target) {
      return addEffect(
        state,
        target.squares[0],
        {
          typeId: ARMOR_TYPE,
          migrateWithPiece: true,
          payload: { owner: side, left: ARMOR_TURNS },
        },
        byType.get(ARMOR_TYPE),
      )
    },
  }

  const freeze: AbilityPlugin = {
    id: 'freeze',
    cost: ABILITY_COSTS.freeze,
    arity: 1,
    view: {
      title: 'Заморозка',
      description: 'Вражеская фигура без брони не ходит один свой ход.',
      overlay: 'freeze',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return (
        sq !== undefined &&
        enemy(state, side, sq) &&
        !hasArmor(state, sq)
      )
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        {
          typeId: FREEZE_TYPE,
          remainingTurns: FREEZE_TURNS,
          migrateWithPiece: true,
        },
        byType.get(FREEZE_TYPE),
      )
    },
  }

  const conversion: AbilityPlugin = {
    id: 'conversion',
    cost: ABILITY_COSTS.conversion,
    arity: 1,
    view: {
      title: 'Переманивание',
      description:
        'Вражеская фигура, которую вы можете взять, переходит на вашу сторону и остаётся на месте. Короля взять так нельзя.',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      if (sq === undefined || !enemy(state, side, sq) || hasArmor(state, sq)) {
        return false
      }
      const piece = state.chess.board[sq]
      if (!piece || pieceType(piece) === 'k') return false
      return capturable(chessMoves(state, handlers), sq)
    },
    execute(state, _side, target) {
      const sq = target.squares[0]
      const next = cloneAbilityState(state)
      const piece = next.chess.board[sq]
      if (!piece) return next
      next.chess.board[sq] = flipPiece(piece)
      const list = (next.effectsBySquare[sq] ?? []).filter(
        (e) => e.typeId !== CLONE_TYPE,
      )
      if (list.length > 0) next.effectsBySquare[sq] = list
      else delete next.effectsBySquare[sq]
      return next
    },
  }

  const teleport: AbilityPlugin = {
    id: 'teleport',
    cost: ABILITY_COSTS.teleport,
    arity: 2,
    view: {
      title: 'Телепорт',
      description: 'Переносит свою фигуру на любую свободную клетку без стены.',
    },
    canPlay(state, side, target) {
      const [from, to] = target.squares
      if (from === undefined || to === undefined || from === to) return false
      return friendly(state, side, from) && emptyLanding(state, to)
    },
    execute(state, _side, target) {
      return relocatePiece(state, target.squares[0], target.squares[1])
    },
  }

  const doubleMove: AbilityPlugin = {
    id: 'doubleMove',
    cost: ABILITY_COSTS.doubleMove,
    arity: 1,
    view: {
      title: 'Двойной ход',
      description:
        'Выбранная своя фигура делает два шахматных хода подряд. Между ними другие карты сыграть нельзя.',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      if (sq === undefined || !friendly(state, side, sq)) return false
      return chessMoves(state, handlers).some((m) => m.from === sq)
    },
    execute(state, side, target) {
      const next = cloneAbilityState(state)
      next.forcedMove = { side, square: target.squares[0], left: 2 }
      return next
    },
  }

  const wall: AbilityPlugin = {
    id: 'wall',
    cost: ABILITY_COSTS.wall,
    arity: 1,
    view: {
      title: 'Стена',
      description: 'Непроходимая преграда на свободной клетке. На неё нельзя встать.',
      overlay: 'wall',
    },
    canPlay(state, _side, target) {
      const sq = target.squares[0]
      return (
        sq !== undefined &&
        state.chess.board[sq] === null &&
        !hasWall(state, sq) &&
        !hasTrap(state, sq)
      )
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        { typeId: WALL_TYPE, migrateWithPiece: false },
        byType.get(WALL_TYPE),
      )
    },
  }

  const destruction: AbilityPlugin = {
    id: 'destruction',
    cost: ABILITY_COSTS.destruction,
    arity: 1,
    view: {
      title: 'Разрушение',
      description: 'Убирает одну стену. Ловушки не трогает.',
    },
    canPlay(state, _side, target) {
      const sq = target.squares[0]
      return sq !== undefined && hasWall(state, sq)
    },
    execute(state, _side, target) {
      return removeEffectsOfType(state, target.squares[0], WALL_TYPE)
    },
  }

  const trap: AbilityPlugin = {
    id: 'trap',
    cost: ABILITY_COSTS.trap,
    arity: 1,
    view: {
      title: 'Ловушка',
      description:
        'Чужая фигура, вставшая на клетку, снимается с доски. Свои проходят. Броня спасает фигуру.',
      overlay: 'trap',
    },
    canPlay(state, _side, target) {
      const sq = target.squares[0]
      return (
        sq !== undefined &&
        state.chess.board[sq] === null &&
        !hasWall(state, sq) &&
        !hasTrap(state, sq)
      )
    },
    execute(state, side, target) {
      return addEffect(
        state,
        target.squares[0],
        {
          typeId: TRAP_TYPE,
          migrateWithPiece: false,
          payload: { owner: side },
        },
        byType.get(TRAP_TYPE),
      )
    },
  }

  const swap: AbilityPlugin = {
    id: 'swap',
    cost: ABILITY_COSTS.swap,
    arity: 2,
    view: {
      title: 'Обмен',
      description: 'Меняет местами две свои фигуры.',
    },
    canPlay(state, side, target) {
      const [a, b] = target.squares
      if (a === undefined || b === undefined || a === b) return false
      return friendly(state, side, a) && friendly(state, side, b)
    },
    execute(state, _side, target) {
      return swapSquares(state, target.squares[0], target.squares[1])
    },
  }

  const clone: AbilityPlugin = {
    id: 'clone',
    cost: ABILITY_COSTS.clone,
    arity: 2,
    view: {
      title: 'Копия',
      description:
        'Временная копия своей фигуры, кроме короля, на свободной соседней клетке. Живёт два хода противника.',
      overlay: 'clone',
    },
    canPlay(state, side, target) {
      const [from, to] = target.squares
      if (from === undefined || to === undefined) return false
      const piece = state.chess.board[from]
      if (!piece || pieceColor(piece) !== side || pieceType(piece) === 'k') {
        return false
      }
      return adjacent(from, to) && emptyLanding(state, to)
    },
    execute(state, side, target) {
      const [from, to] = target.squares
      const piece = state.chess.board[from]
      if (!piece) return state
      let next = cloneAbilityState(state)
      next.chess.board[to] = piece
      next = addEffect(
        next,
        to,
        {
          typeId: CLONE_TYPE,
          migrateWithPiece: true,
          payload: { owner: side, left: CLONE_ROUNDS },
        },
        byType.get(CLONE_TYPE),
      )
      return resolveTrap(next, to)
    },
  }

  const leap: AbilityPlugin = {
    id: 'leap',
    cost: ABILITY_COSTS.leap,
    arity: 2,
    view: {
      title: 'Прыжок',
      description:
        'Фигура перепрыгивает одно препятствие — стену, ловушку или фигуру — и встаёт на свободную клетку сразу за ним. Чужую броню не сдвинуть.',
    },
    canPlay(state, side, target) {
      const [from, to] = target.squares
      if (from === undefined || to === undefined) return false
      const piece = state.chess.board[from]
      if (!piece) return false
      if (pieceColor(piece) !== side && hasArmor(state, from)) return false
      return isLeapLanding(state, from, to)
    },
    execute(state, _side, target) {
      return relocatePiece(state, target.squares[0], target.squares[1])
    },
  }

  const silence: AbilityPlugin = {
    id: 'silence',
    cost: ABILITY_COSTS.silence,
    arity: 0,
    view: {
      title: 'Тишина',
      description:
        'Противник не играет карты на своём следующем ходу. Ответить Отменой на этот ход он ещё может.',
    },
    canPlay() {
      return true
    },
    execute(state, side) {
      const next = cloneAbilityState(state)
      next.silence[opposite(side)] = 1
      return next
    },
  }

  const cancel: AbilityPlugin = {
    id: 'cancel',
    cost: ABILITY_COSTS.cancel,
    arity: 0,
    reaction: true,
    view: {
      title: 'Отмена',
      description:
        'Отменяет карту, которую противник разыгрывает прямо сейчас. Только во время чужого хода.',
    },
    canPlay() {
      return false
    },
    execute(state) {
      return state
    },
  }

  return [
    shield,
    armor,
    freeze,
    conversion,
    teleport,
    doubleMove,
    wall,
    destruction,
    trap,
    swap,
    clone,
    leap,
    silence,
    cancel,
    createLinkPlugin(handlers),
    createHealPlugin(handlers),
    createLurePlugin(),
    createWerewolfPlugin(handlers),
    createCursePlugin(handlers),
    createFireballPlugin(handlers),
    createGhostPlugin(handlers),
    createSagePlugin(handlers),
  ]
}
