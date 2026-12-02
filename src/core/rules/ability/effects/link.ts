import type { Square } from '../../chess/types'
import { removePiece } from '../pieceOps'
import type { CaptureContext, EffectHandler, AbilityChessState } from '../types'

export const LINK_TYPE = 'link'

export interface LinkPayload {
  partner: Square
}

export const linkHandler: EffectHandler = {
  typeId: LINK_TYPE,
  view: { overlay: 'link' },
  stack: 'replace',
  polarity: 'debuff',
  onAfterCapture(state, ctx: CaptureContext): AbilityChessState {
    const link = ctx.capturedEffects.find((e) => e.typeId === LINK_TYPE)
    if (!link) return state
    const partner = (link.payload as LinkPayload | undefined)?.partner
    if (partner === undefined || partner === ctx.square) return state
    return removePiece(state, partner)
  },
}
