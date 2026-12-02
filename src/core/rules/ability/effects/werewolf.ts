import { addMovesAsType } from '../../chess/moves'
import type { PieceType } from '../../chess/types'
import type { EffectHandler } from '../types'

export const WEREWOLF_TYPE = 'werewolf'

export interface WerewolfPayload {
  asType: PieceType
}

export const werewolfHandler: EffectHandler = {
  typeId: WEREWOLF_TYPE,
  view: { overlay: 'werewolf' },
  stack: 'replace',
  polarity: 'buff',
  tickOn: 'pieceOwner',
  onExpire: 'drop',
  replacesMoves: true,
  filterMoves(_from, effects, moves, ctx) {
    const wolf = effects.find((e) => e.typeId === WEREWOLF_TYPE)
    if (!wolf) return moves
    const asType = (wolf.payload as WerewolfPayload | undefined)?.asType
    if (!asType) return moves
    const generated: typeof moves = []
    addMovesAsType(ctx.state.chess, _from, asType, ctx.occupancy, generated)
    return generated
  },
  onTurnEnd(effect) {
    if (effect.remainingTurns === undefined) return null
    const next = effect.remainingTurns - 1
    if (next <= 0) return null
    return { ...effect, remainingTurns: next }
  },
}
