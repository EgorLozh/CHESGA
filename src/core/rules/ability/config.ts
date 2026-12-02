import type { PieceType } from '../chess/types'
import type { AbilityId } from './types'

export const ENERGY_PER_MOVE = 1
export const ENERGY_CAP = 10
export const STARTING_ENERGY = 3

export const ENERGY_BY_CAPTURE: Record<PieceType, number> = {
  p: 1,
  n: 2,
  b: 2,
  r: 3,
  q: 5,
  k: 0,
}

/** Starting prices. Change numbers here; card logic does not depend on them. */
export const ABILITY_COSTS: Record<string, number> = {
  shield: 3,
  armor: 3,
  freeze: 4,
  conversion: 5,
  teleport: 5,
  doubleMove: 6,
  wall: 3,
  destruction: 2,
  trap: 4,
  swap: 3,
  clone: 5,
  leap: 3,
  silence: 4,
  cancel: 2,
  link: 4,
  heal: 2,
  lure: 3,
  werewolf: 5,
  curse: 4,
  fireball: 6,
  ghost: 4,
  sage: 3,
}

export const ALL_ABILITY_IDS: AbilityId[] = [
  'shield',
  'armor',
  'freeze',
  'conversion',
  'teleport',
  'doubleMove',
  'wall',
  'destruction',
  'trap',
  'swap',
  'clone',
  'leap',
  'silence',
  'cancel',
  'link',
  'heal',
  'lure',
  'werewolf',
  'curse',
  'fireball',
  'ghost',
  'sage',
]

/** Stable opening deck so the first hand contains armor and freeze. */
export const DEFAULT_BATTLE_DECK: AbilityId[] = [
  'armor',
  'freeze',
  'wall',
  'destruction',
  'shield',
  'teleport',
]

export const HAND_SIZE = 4
export const DECK_MAX = 6

export const FREEZE_TURNS = 1
export const ARMOR_TURNS = 3
export const CLONE_ROUNDS = 2
export const FIREBALL_TURNS = 2
/** Two because the capture turn still ticks the doomed piece's owner. */
export const DOOM_TURNS = 2
export const WEREWOLF_TURNS = 1

/** Card fly (0.7s) plus the burst under it (0.4s). The card leaves when that ends. */
export const REVEAL_MS = 1200

/** Default time each side has on the clock (ms). Five minutes. */
export const CLOCK_MS = 5 * 60 * 1000
