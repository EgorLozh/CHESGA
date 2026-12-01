import type { EffectHandler } from '../types'

export const WALL_TYPE = 'wall'

export const wallHandler: EffectHandler = {
  typeId: WALL_TYPE,
  view: { overlay: 'wall' },
  stack: 'reject',
  occupancy: {
    blocksTraversal: () => true,
    blocksLanding: () => true,
  },
}
