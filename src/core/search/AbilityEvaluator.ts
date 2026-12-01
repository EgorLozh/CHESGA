import type { Evaluator } from '../types'
import type { AbilityChessState } from '../rules/ability'
import { chessEvaluator } from './ChessEvaluator'

export class AbilityEvaluator implements Evaluator<AbilityChessState> {
  evaluate(state: AbilityChessState): number {
    return chessEvaluator.evaluate(state.chess)
  }
}

export const abilityEvaluator = new AbilityEvaluator()
