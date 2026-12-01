import { DECK_MAX, HAND_SIZE } from './config'
import type { AbilityId } from './types'

export function handIds(ring: AbilityId[]): AbilityId[] {
  return ring.slice(0, Math.min(HAND_SIZE, ring.length))
}

/** Played card leaves the hand and goes to the back of the circle. */
export function rotatePlayed(ring: AbilityId[], id: AbilityId): AbilityId[] {
  const hand = handIds(ring)
  const idx = hand.indexOf(id)
  if (idx < 0) return ring
  const next = ring.slice()
  const [card] = next.splice(idx, 1)
  next.push(card)
  return next
}

export function shuffleIds(
  ids: AbilityId[],
  rng: () => number = Math.random,
): AbilityId[] {
  const next = ids.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const swap = next[i]
    next[i] = next[j]
    next[j] = swap
  }
  return next
}

export function drawBattleDeck(rng: () => number = Math.random): AbilityId[] {
  return shuffleIds(
    [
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
    ],
    rng,
  ).slice(0, DECK_MAX)
}
