import type { Color } from '../../chess/types'
import type { EffectHandler } from '../types'

export const CLONE_TYPE = 'clone'

export interface ClonePayload {
  owner: Color
  left: number
}

export const cloneHandler: EffectHandler = {
  typeId: CLONE_TYPE,
  view: { overlay: 'clone' },
  stack: 'replace',
}
