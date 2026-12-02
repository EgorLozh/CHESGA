import { describe, expect, it } from 'vitest'
import { parseFen } from '../chess/fen'
import { algebraicToSquare, squareToAlgebraic } from '../chess/types'
import { AbilityChessRules } from './AbilityChessRules'
import { createDefaultCatalog } from './catalog'
import {
  ENERGY_BY_CAPTURE,
  ENERGY_PER_MOVE,
  FREEZE_TURNS,
  STARTING_ENERGY,
} from './config'
import { handIds } from './deck'
import { ARMOR_TYPE } from './effects/armor'
import { CLONE_TYPE } from './effects/clone'
import { DOOM_TYPE } from './effects/doomed'
import { FIREBALL_TYPE } from './effects/fireball'
import { FREEZE_TYPE } from './effects/freeze'
import { GHOST_TYPE } from './effects/ghost'
import { LINK_TYPE } from './effects/link'
import { SAGE_TYPE } from './effects/sage'
import { SHIELD_TYPE } from './effects/shield'
import { TRAP_TYPE } from './effects/trap'
import { WALL_TYPE } from './effects/wall'
import { WEREWOLF_TYPE } from './effects/werewolf'
import { effectsAt, hasEffectType } from './state'
import type { AbilityChessState, AbilityId, AbilityPlugin, PlayerAction } from './types'

const rules = new AbilityChessRules()

function commit(state: AbilityChessState, action: PlayerAction): AbilityChessState {
  let next = rules.apply(state, action)
  let guard = 0
  while (next.pending && !rules.defenderCanCancel(next) && guard++ < 4) {
    next = rules.apply(next, { kind: 'pass' })
  }
  return next
}

function fromFen(
  fen: string,
  extra?: Partial<AbilityChessState>,
): AbilityChessState {
  const base = rules.initialState()
  return {
    ...base,
    chess: parseFen(fen),
    energy: { w: 10, b: 10 },
    ...extra,
  }
}

function chessTo(state: AbilityChessState, from: string, to: string): PlayerAction {
  const f = algebraicToSquare(from)
  const t = algebraicToSquare(to)
  const move = rules.legalChessMoves(state).find((m) => m.from === f && m.to === t)
  if (!move) throw new Error(`no chess move ${from}${to}`)
  return { kind: 'chess', move }
}

describe('energy and the circle', () => {
  it('spends energy when a card resolves and grants it after the chess move', () => {
    const start = rules.initialState()
    expect(start.energy.w).toBe(STARTING_ENERGY)
    expect(handIds(start.ring.w)).toContain('armor')

    const afterArmor = commit(start, {
      kind: 'ability',
      abilityId: 'armor',
      target: { squares: [algebraicToSquare('e2')] },
    })
    expect(afterArmor.pending).toBeNull()
    expect(afterArmor.energy.w).toBe(STARTING_ENERGY - 3)
    expect(afterArmor.chess.turn).toBe('w')
    expect(hasEffectType(afterArmor, algebraicToSquare('e2'), ARMOR_TYPE)).toBe(true)
    expect(afterArmor.ring.w.at(-1)).toBe('armor')

    const afterMove = rules.apply(afterArmor, chessTo(afterArmor, 'd2', 'd4'))
    expect(afterMove.chess.turn).toBe('b')
    expect(afterMove.energy.w).toBe(STARTING_ENERGY - 3 + ENERGY_PER_MOVE)
  })

  it('cannot play freeze without enough energy', () => {
    const start = rules.initialState()
    const freezeActs = rules
      .legalAbilityActions(start)
      .filter((a) => a.kind === 'ability' && a.abilityId === 'freeze')
    expect(freezeActs).toHaveLength(0)
  })

  it('rotates the played card to the back and draws the next into the hand', () => {
    const ring: AbilityId[] = [
      'wall',
      'shield',
      'armor',
      'freeze',
      'teleport',
      'swap',
    ]
    let s = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ring, b: [] },
    })
    expect(handIds(s.ring.w)).toEqual(['wall', 'shield', 'armor', 'freeze'])
    s = commit(s, {
      kind: 'ability',
      abilityId: 'shield',
      target: { squares: [algebraicToSquare('e1')] },
    })
    expect(handIds(s.ring.w)).toEqual(['wall', 'armor', 'freeze', 'teleport'])
    expect(s.ring.w.at(-1)).toBe('shield')
  })
})

describe('king capture', () => {
  it('wins by capturing the king', () => {
    const s = fromFen('8/8/8/8/8/8/3k4/3QK3 w - - 0 1')
    const after = rules.apply(s, chessTo(s, 'd1', 'd2'))
    const st = rules.status(after)
    expect(st.kind).toBe('won')
    expect(st.winner).toBe('w')
    expect(st.reason).toBe('king-capture')
  })
})

describe('wall', () => {
  it('blocks a rook and cannot be landed on by a knight', () => {
    const a4 = algebraicToSquare('a4')
    const b3 = algebraicToSquare('b3')
    let s = fromFen('8/8/8/8/8/8/8/R3K2k w - - 0 1')
    s = commit(s, {
      kind: 'ability',
      abilityId: 'wall',
      target: { squares: [a4] },
    })
    const rookTos = rules
      .legalChessMoves(s)
      .filter((m) => squareToAlgebraic(m.from) === 'a1')
      .map((m) => squareToAlgebraic(m.to))
    expect(rookTos).toContain('a2')
    expect(rookTos).toContain('a3')
    expect(rookTos).not.toContain('a4')
    expect(rookTos).not.toContain('a5')

    let n = fromFen('8/8/8/8/8/8/8/N3K2k w - - 0 1')
    n = commit(n, {
      kind: 'ability',
      abilityId: 'wall',
      target: { squares: [b3] },
    })
    const knightTos = rules
      .legalChessMoves(n)
      .filter((m) => squareToAlgebraic(m.from) === 'a1')
      .map((m) => squareToAlgebraic(m.to))
    expect(knightTos).toContain('c2')
    expect(knightTos).not.toContain('b3')
  })

  it('destruction clears a wall and leaves a trap', () => {
    const a4 = algebraicToSquare('a4')
    let s = fromFen('8/8/8/8/8/8/8/R3K2k w - - 0 1')
    s = commit(s, { kind: 'ability', abilityId: 'wall', target: { squares: [a4] } })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'destruction',
      target: { squares: [a4] },
    })
    expect(hasEffectType(s, a4, WALL_TYPE)).toBe(false)
    const rookTos = rules
      .legalChessMoves(s)
      .filter((m) => squareToAlgebraic(m.from) === 'a1')
      .map((m) => squareToAlgebraic(m.to))
    expect(rookTos).toContain('a4')
  })
})

describe('shield', () => {
  it('stops the capture and knocks the attacker one square back', () => {
    const a5 = algebraicToSquare('a5')
    const a2 = algebraicToSquare('a2')
    let s = fromFen('4k3/8/8/p7/8/R7/8/4K3 w - - 0 1', {
      ring: { w: [], b: ['shield'] },
      chess: parseFen('4k3/8/8/p7/8/R7/8/4K3 b - - 0 1'),
    })
    s = commit(s, { kind: 'ability', abilityId: 'shield', target: { squares: [a5] } })
    expect(s.chess.turn).toBe('b')
    s = rules.apply(s, chessTo(s, 'e8', 'e7'))
    expect(s.chess.turn).toBe('w')
    const after = rules.apply(s, chessTo(s, 'a3', 'a5'))
    expect(after.chess.board[a5]).toBe('bp')
    expect(after.chess.board[a2]).toBe('wr')
    expect(after.chess.board[algebraicToSquare('a3')]).toBeNull()
    expect(hasEffectType(after, a5, SHIELD_TYPE)).toBe(false)
    expect(after.chess.turn).toBe('b')
  })
})

describe('armor', () => {
  it('refuses freeze on an armored enemy and lasts three of their turns', () => {
    const e1 = algebraicToSquare('e1')
    const a7 = algebraicToSquare('a7')
    let s = fromFen('p3k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['freeze'], b: ['armor'] },
      energy: { w: 10, b: 10 },
    })
    s = {
      ...s,
      chess: { ...s.chess, turn: 'b' },
    }
    s = commit(s, { kind: 'ability', abilityId: 'armor', target: { squares: [a7] } })
    s = rules.apply(s, chessTo(s, 'e8', 'e7'))
    const freeze = rules
      .legalAbilityActions(s)
      .filter(
        (a) =>
          a.kind === 'ability' &&
          a.abilityId === 'freeze' &&
          a.target.squares[0] === a7,
      )
    expect(freeze).toHaveLength(0)

    const bare = fromFen('p3k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: [], b: [] },
      effectsBySquare: {
        [a7]: [
          {
            typeId: ARMOR_TYPE,
            migrateWithPiece: true,
            payload: { owner: 'b', left: 1 },
          },
        ],
      },
    })
    const ended = rules.apply(bare, chessTo(bare, 'e1', 'd1'))
    expect(hasEffectType(ended, a7, ARMOR_TYPE)).toBe(false)
    expect(e1).toBe(algebraicToSquare('e1'))
  })
})

describe('freeze', () => {
  it('removes moves from the frozen piece and refreshes duration', () => {
    const a7 = algebraicToSquare('a7')
    let s = rules.initialState()
    s = { ...s, energy: { w: 10, b: 10 }, ring: { w: ['freeze'], b: [] } }
    s = commit(s, { kind: 'ability', abilityId: 'freeze', target: { squares: [a7] } })
    const blackToMove: AbilityChessState = {
      ...s,
      chess: { ...s.chess, turn: 'b' },
    }
    const fromA7 = rules.legalChessMoves(blackToMove).filter((m) => m.from === a7)
    expect(fromA7).toHaveLength(0)
    expect(rules.legalChessMoves(blackToMove).length).toBeGreaterThan(0)

    s = commit(s, { kind: 'ability', abilityId: 'freeze', target: { squares: [a7] } })
    const fx = effectsAt(s, a7).find((e) => e.typeId === FREEZE_TYPE)
    expect(fx?.remainingTurns).toBe(FREEZE_TURNS)
  })
})

describe('teleport', () => {
  it('moves only your own piece', () => {
    const s = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['teleport'], b: [] },
    })
    const acts = rules
      .legalAbilityActions(s)
      .filter((a) => a.kind === 'ability' && a.abilityId === 'teleport')
    expect(acts.some((a) => a.kind === 'ability' && a.target.squares[0] === algebraicToSquare('e8'))).toBe(
      false,
    )
    expect(
      acts.some(
        (a) =>
          a.kind === 'ability' &&
          a.target.squares[0] === algebraicToSquare('e1') &&
          a.target.squares[1] === algebraicToSquare('a4'),
      ),
    ).toBe(true)
    const after = commit(s, {
      kind: 'ability',
      abilityId: 'teleport',
      target: { squares: [algebraicToSquare('e1'), algebraicToSquare('a4')] },
    })
    expect(after.chess.board[algebraicToSquare('a4')]).toBe('wk')
    expect(after.chess.board[algebraicToSquare('e1')]).toBeNull()
    expect(after.chess.turn).toBe('w')
  })
})

describe('trap and clone', () => {
  it('removes an enemy that lands on a trap and pays the owner', () => {
    const a3 = algebraicToSquare('a3')
    let s = fromFen('4k3/8/8/8/r7/8/8/4K3 w - - 0 1', {
      ring: { w: ['trap'], b: [] },
      energy: { w: 4, b: 0 },
    })
    s = commit(s, { kind: 'ability', abilityId: 'trap', target: { squares: [a3] } })
    s = rules.apply(s, chessTo(s, 'e1', 'e2'))
    const before = s.energy.w
    const after = rules.apply(s, chessTo(s, 'a4', 'a3'))
    expect(after.chess.board[a3]).toBeNull()
    expect(hasEffectType(after, a3, TRAP_TYPE)).toBe(false)
    expect(after.energy.w).toBe(before + 3)
  })

  it('removes a clone at the end of the opponent’s second turn', () => {
    const e3 = algebraicToSquare('e3')
    let s = fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', {
      ring: { w: ['clone'], b: [] },
    })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'clone',
      target: { squares: [algebraicToSquare('e2'), e3] },
    })
    expect(s.chess.board[e3]).toBe('wp')
    expect(hasEffectType(s, e3, CLONE_TYPE)).toBe(true)
    s = rules.apply(s, chessTo(s, 'e1', 'd1'))
    s = rules.apply(s, chessTo(s, 'e8', 'e7'))
    expect(s.chess.board[e3]).toBe('wp')
    s = rules.apply(s, chessTo(s, 'd1', 'e1'))
    s = rules.apply(s, chessTo(s, 'e7', 'e8'))
    expect(s.chess.board[e3]).toBeNull()
    expect(hasEffectType(s, e3, CLONE_TYPE)).toBe(false)
  })
})

describe('cancel and silence', () => {
  it('cancel spends both cards and does not place the wall', () => {
    const a4 = algebraicToSquare('a4')
    let s = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['wall'], b: ['cancel'] },
      energy: { w: 6, b: 2 },
    })
    s = rules.apply(s, { kind: 'ability', abilityId: 'wall', target: { squares: [a4] } })
    expect(s.pending?.abilityId).toBe('wall')
    expect(rules.sideToMove(s)).toBe('b')
    expect(hasEffectType(s, a4, WALL_TYPE)).toBe(false)
    s = rules.apply(s, { kind: 'ability', abilityId: 'cancel', target: { squares: [] } })
    expect(s.pending?.abilityId).toBe('cancel')
    expect(rules.defenderCanCancel(s)).toBe(false)
    s = rules.apply(s, { kind: 'pass' })
    expect(s.pending).toBeNull()
    expect(hasEffectType(s, a4, WALL_TYPE)).toBe(false)
    expect(s.energy.w).toBe(3)
    expect(s.energy.b).toBe(0)
    expect(s.ring.b).toEqual(['cancel'])
  })

  it('silence blocks cards on the opponent’s next turn only', () => {
    let s = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['silence'], b: ['wall', 'shield', 'armor', 'freeze'] },
      energy: { w: 10, b: 10 },
    })
    s = commit(s, { kind: 'ability', abilityId: 'silence', target: { squares: [] } })
    s = rules.apply(s, chessTo(s, 'e1', 'e2'))
    expect(rules.legalAbilityActions(s)).toHaveLength(0)
    s = rules.apply(s, chessTo(s, 'e8', 'e7'))
    expect(s.silence.b).toBe(0)
  })
})

describe('plugin registry', () => {
  it('accepts a dummy ability without changing core code', () => {
    const dummy: AbilityPlugin = {
      id: 'dummy',
      cost: 0,
      arity: 1,
      view: { title: 'Пустышка', description: 'Ничего не делает.' },
      canPlay(_state, _side, target) {
        return target.squares[0] === 0
      },
      execute(state) {
        return state
      },
    }
    const catalog = createDefaultCatalog()
    catalog.register(dummy)
    const custom = new AbilityChessRules(catalog)
    const start = custom.initialState()
    start.ring.w = ['dummy']
    const acts = custom.legalAbilityActions(start)
    expect(acts.some((a) => a.kind === 'ability' && a.abilityId === 'dummy')).toBe(true)
    let after = custom.apply(start, {
      kind: 'ability',
      abilityId: 'dummy',
      target: { squares: [0] },
    })
    after = custom.apply(after, { kind: 'pass' })
    expect(after.chess.turn).toBe('w')
    expect(after.energy.w).toBe(STARTING_ENERGY)
  })
})

describe('link', () => {
  it('kills the partner when one linked piece is captured', () => {
    const a7 = algebraicToSquare('a7')
    const b7 = algebraicToSquare('b7')
    let s = fromFen('4k3/pp6/8/8/8/8/8/R3K3 w - - 0 1', {
      ring: { w: ['link'], b: [] },
    })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'link',
      target: { squares: [a7, b7] },
    })
    expect(hasEffectType(s, a7, LINK_TYPE)).toBe(true)
    expect(hasEffectType(s, b7, LINK_TYPE)).toBe(true)
    const after = rules.apply(s, chessTo(s, 'a1', 'a7'))
    expect(after.chess.board[a7]).toBe('wr')
    expect(after.chess.board[b7]).toBeNull()
  })

  it('cannot link an armored piece', () => {
    const a7 = algebraicToSquare('a7')
    const b7 = algebraicToSquare('b7')
    const s = fromFen('4k3/pp6/8/8/8/8/8/R3K3 w - - 0 1', {
      ring: { w: ['link'], b: [] },
      effectsBySquare: {
        [a7]: [
          {
            typeId: ARMOR_TYPE,
            migrateWithPiece: true,
            payload: { owner: 'b', left: 3 },
          },
        ],
      },
    })
    const acts = rules
      .legalAbilityActions(s)
      .filter((a) => a.kind === 'ability' && a.abilityId === 'link')
    expect(
      acts.some(
        (a) =>
          a.kind === 'ability' &&
          a.target.squares.includes(a7) &&
          a.target.squares.includes(b7),
      ),
    ).toBe(false)
  })
})

describe('heal', () => {
  it('clears freeze and leaves armor', () => {
    const e2 = algebraicToSquare('e2')
    let s = fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', {
      ring: { w: ['heal'], b: [] },
      effectsBySquare: {
        [e2]: [
          {
            typeId: FREEZE_TYPE,
            remainingTurns: 1,
            migrateWithPiece: true,
          },
          {
            typeId: ARMOR_TYPE,
            migrateWithPiece: true,
            payload: { owner: 'w', left: 3 },
          },
        ],
      },
    })
    s = commit(s, { kind: 'ability', abilityId: 'heal', target: { squares: [e2] } })
    expect(hasEffectType(s, e2, FREEZE_TYPE)).toBe(false)
    expect(hasEffectType(s, e2, ARMOR_TYPE)).toBe(true)
  })

  it('does not remove a fireball mark on the square', () => {
    const e2 = algebraicToSquare('e2')
    let s = fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', {
      ring: { w: ['heal'], b: [] },
      effectsBySquare: {
        [e2]: [
          {
            typeId: FIREBALL_TYPE,
            remainingTurns: 2,
            migrateWithPiece: false,
            payload: { caster: 'b' },
          },
          {
            typeId: FREEZE_TYPE,
            remainingTurns: 1,
            migrateWithPiece: true,
          },
        ],
      },
    })
    s = commit(s, { kind: 'ability', abilityId: 'heal', target: { squares: [e2] } })
    expect(hasEffectType(s, e2, FREEZE_TYPE)).toBe(false)
    expect(hasEffectType(s, e2, FIREBALL_TYPE)).toBe(true)
  })
})

describe('lure', () => {
  it('shifts an enemy one square and refuses occupied or armored targets', () => {
    const a7 = algebraicToSquare('a7')
    const a6 = algebraicToSquare('a6')
    let s = fromFen('4k3/p7/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['lure'], b: [] },
    })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'lure',
      target: { squares: [a7, a6] },
    })
    expect(s.chess.board[a6]).toBe('bp')
    expect(s.chess.board[a7]).toBeNull()

    const blocked = fromFen('4k3/p7/p7/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['lure'], b: [] },
    })
    const occupied = rules
      .legalAbilityActions(blocked)
      .filter(
        (a) =>
          a.kind === 'ability' &&
          a.abilityId === 'lure' &&
          a.target.squares[0] === a7 &&
          a.target.squares[1] === a6,
      )
    expect(occupied).toHaveLength(0)

    const armored = fromFen('4k3/p7/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['lure'], b: [] },
      effectsBySquare: {
        [a7]: [
          {
            typeId: ARMOR_TYPE,
            migrateWithPiece: true,
            payload: { owner: 'b', left: 3 },
          },
        ],
      },
    })
    const lureArmored = rules
      .legalAbilityActions(armored)
      .filter(
        (a) =>
          a.kind === 'ability' &&
          a.abilityId === 'lure' &&
          a.target.squares[0] === a7 &&
          a.target.squares[1] === a6,
      )
    expect(lureArmored).toHaveLength(0)
  })
})

describe('werewolf', () => {
  it('lets a pawn move as a knight for one turn', () => {
    const e2 = algebraicToSquare('e2')
    let s = fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', {
      ring: { w: ['werewolf'], b: [] },
    })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'werewolf',
      target: { squares: [e2], pieceType: 'n' },
    })
    expect(hasEffectType(s, e2, WEREWOLF_TYPE)).toBe(true)
    const tos = rules
      .legalChessMoves(s)
      .filter((m) => m.from === e2)
      .map((m) => squareToAlgebraic(m.to))
    expect(tos).toContain('d4')
    expect(tos).toContain('f4')
    expect(tos).not.toContain('e3')

    s = rules.apply(s, chessTo(s, 'e2', 'd4'))
    expect(s.chess.board[algebraicToSquare('d4')]).toBe('wp')
    expect(hasEffectType(s, algebraicToSquare('d4'), WEREWOLF_TYPE)).toBe(false)
    s = rules.apply(s, chessTo(s, 'e8', 'e7'))
    const pawnTos = rules
      .legalChessMoves(s)
      .filter((m) => m.from === algebraicToSquare('d4'))
      .map((m) => squareToAlgebraic(m.to))
    expect(pawnTos).toContain('d5')
    expect(pawnTos).not.toContain('e6')
  })
})

describe('curse', () => {
  it('kills the capturer at the end of their next turn', () => {
    const e4 = algebraicToSquare('e4')
    const d5 = algebraicToSquare('d5')
    let s = fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', {
      ring: { w: ['curse'], b: [] },
    })
    s = commit(s, { kind: 'ability', abilityId: 'curse', target: { squares: [e4] } })
    s = rules.apply(s, chessTo(s, 'e1', 'e2'))
    const afterTake = rules.apply(s, chessTo(s, 'd5', 'e4'))
    expect(afterTake.chess.board[e4]).toBe('bp')
    expect(hasEffectType(afterTake, e4, DOOM_TYPE)).toBe(true)
    s = rules.apply(afterTake, chessTo(afterTake, 'e2', 'e1'))
    expect(s.chess.board[e4]).toBe('bp')
    s = rules.apply(s, chessTo(s, 'e8', 'd8'))
    expect(s.chess.board[e4]).toBeNull()
    expect(hasEffectType(s, e4, DOOM_TYPE)).toBe(false)
    expect(d5).toBe(algebraicToSquare('d5'))
  })

  it('heal removes doomed before it kills', () => {
    const e4 = algebraicToSquare('e4')
    let s = fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', {
      ring: { w: ['curse'], b: ['heal'] },
    })
    s = commit(s, { kind: 'ability', abilityId: 'curse', target: { squares: [e4] } })
    s = rules.apply(s, chessTo(s, 'e1', 'e2'))
    s = rules.apply(s, chessTo(s, 'd5', 'e4'))
    s = rules.apply(s, chessTo(s, 'e2', 'e1'))
    s = commit(s, { kind: 'ability', abilityId: 'heal', target: { squares: [e4] } })
    expect(hasEffectType(s, e4, DOOM_TYPE)).toBe(false)
    s = rules.apply(s, chessTo(s, 'e8', 'd8'))
    s = rules.apply(s, chessTo(s, 'e1', 'e2'))
    s = rules.apply(s, chessTo(s, 'd8', 'e8'))
    expect(s.chess.board[e4]).toBe('bp')
  })
})

describe('fireball', () => {
  it('kills a piece that stays two opponent turns and spares one that left', () => {
    const e7 = algebraicToSquare('e7')
    let s = fromFen('4k3/4p3/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['fireball'], b: [] },
    })
    s = commit(s, {
      kind: 'ability',
      abilityId: 'fireball',
      target: { squares: [e7] },
    })
    expect(hasEffectType(s, e7, FIREBALL_TYPE)).toBe(true)
    s = rules.apply(s, chessTo(s, 'e1', 'd1'))
    s = rules.apply(s, chessTo(s, 'e8', 'd8'))
    expect(s.chess.board[e7]).toBe('bp')
    s = rules.apply(s, chessTo(s, 'd1', 'e1'))
    s = rules.apply(s, chessTo(s, 'd8', 'e8'))
    expect(s.chess.board[e7]).toBeNull()
    expect(hasEffectType(s, e7, FIREBALL_TYPE)).toBe(false)

    let flee = fromFen('4k3/4p3/8/8/8/8/8/4K3 w - - 0 1', {
      ring: { w: ['fireball'], b: [] },
    })
    flee = commit(flee, {
      kind: 'ability',
      abilityId: 'fireball',
      target: { squares: [e7] },
    })
    flee = rules.apply(flee, chessTo(flee, 'e1', 'd1'))
    flee = rules.apply(flee, chessTo(flee, 'e7', 'e6'))
    flee = rules.apply(flee, chessTo(flee, 'd1', 'e1'))
    flee = rules.apply(flee, chessTo(flee, 'e8', 'd8'))
    expect(flee.chess.board[algebraicToSquare('e6')]).toBe('bp')
    expect(flee.chess.board[e7]).toBeNull()
  })
})

describe('ghost', () => {
  it('gets a last breath then is removed; retaliate kills both', () => {
    const e4 = algebraicToSquare('e4')
    let s = fromFen('4k3/8/8/3q4/4N3/8/8/4K3 w - - 0 1', {
      ring: { w: ['ghost'], b: [] },
    })
    s = commit(s, { kind: 'ability', abilityId: 'ghost', target: { squares: [e4] } })
    s = rules.apply(s, chessTo(s, 'e1', 'd1'))
    const afterTake = rules.apply(s, chessTo(s, 'd5', 'e4'))
    expect(afterTake.forcedMove?.expireAfter).toBe(true)
    expect(afterTake.chess.board[e4]).toBe('bq')
    expect(hasEffectType(afterTake, e4, GHOST_TYPE)).toBe(false)
    const retaliate = rules
      .legalChessMoves(afterTake)
      .find((m) => m.from === e4 && m.to === e4)
    expect(retaliate).toBeTruthy()
    const afterBreath = rules.apply(afterTake, { kind: 'chess', move: retaliate! })
    expect(afterBreath.chess.board[e4]).toBeNull()
    expect(afterBreath.forcedMove).toBeNull()
    expect(afterBreath.chess.turn).toBe('w')
  })

  it('does not trigger lastBreath against a shield', () => {
    const e4 = algebraicToSquare('e4')
    let s = fromFen('4k3/8/8/3q4/4N3/8/8/4K3 w - - 0 1', {
      ring: { w: ['ghost', 'shield'], b: [] },
    })
    s = commit(s, { kind: 'ability', abilityId: 'ghost', target: { squares: [e4] } })
    s = commit(s, { kind: 'ability', abilityId: 'shield', target: { squares: [e4] } })
    s = rules.apply(s, chessTo(s, 'e1', 'd1'))
    const after = rules.apply(s, chessTo(s, 'd5', 'e4'))
    expect(after.forcedMove).toBeNull()
    expect(after.chess.board[e4]).toBe('wn')
    expect(hasEffectType(after, e4, SHIELD_TYPE)).toBe(false)
  })
})

describe('sage', () => {
  it('grants one extra energy on a chess capture', () => {
    const e4 = algebraicToSquare('e4')
    let s = fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', {
      ring: { w: ['sage'], b: [] },
      energy: { w: 10, b: 10 },
    })
    s = commit(s, { kind: 'ability', abilityId: 'sage', target: { squares: [e4] } })
    expect(hasEffectType(s, e4, SAGE_TYPE)).toBe(true)
    const before = s.energy.w
    const after = rules.apply(s, chessTo(s, 'e4', 'd5'))
    expect(after.energy.w).toBe(before + ENERGY_BY_CAPTURE.p + 1 + ENERGY_PER_MOVE)
  })
})
