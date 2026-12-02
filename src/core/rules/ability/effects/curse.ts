import { addEffect } from '../state'
import type { EffectHandler } from '../types'
import { DOOM_TYPE, DOOM_TURNS, doomedHandler } from './doomed'

export const CURSE_TYPE = 'curse'

export const curseHandler: EffectHandler = {
  typeId: CURSE_TYPE,
  view: { overlay: 'curse' },
  stack: 'replace',
  polarity: 'buff',
  onAfterCapture(state, ctx) {
    if (!ctx.capturedEffects.some((e) => e.typeId === CURSE_TYPE)) return state
    return addEffect(
      state,
      ctx.killerSquare,
      {
        typeId: DOOM_TYPE,
        remainingTurns: DOOM_TURNS,
        migrateWithPiece: true,
      },
      doomedHandler,
    )
  },
}
