import { describe, expect, it } from 'vitest'
import { HumanPlayer } from '../players/HumanPlayer'
import { abilityChessRules } from '../rules/ability'
import type { AbilityChessState, PlayerAction } from '../rules/ability'
import { GameSession } from './GameSession'

describe('GameSession', () => {
  it('forfeit awards the opponent a timeout win', () => {
    const human = new HumanPlayer<AbilityChessState, PlayerAction>('human')
    const other = new HumanPlayer<AbilityChessState, PlayerAction>('ai')
    const session = new GameSession({
      rules: abilityChessRules,
      players: { w: human, b: other },
    })
    session.forfeit('w', 'timeout')
    const snap = session.getSnapshot()
    expect(snap.status.kind).toBe('won')
    expect(snap.status.winner).toBe('b')
    expect(snap.status.reason).toBe('timeout')
  })
})
