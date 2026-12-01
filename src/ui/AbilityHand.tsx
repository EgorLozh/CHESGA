import type { AbilityPlugin } from '@/core/rules/ability'
import { CardView } from './CardView'
import './AbilityHand.css'

export function AbilityHand({
  cards,
  selectedId,
  playableIds,
  disabled,
  onSelect,
}: {
  cards: AbilityPlugin[]
  selectedId: string | null
  playableIds: Set<string>
  disabled?: boolean
  onSelect: (id: string | null) => void
}) {
  const spread = cards.length <= 1 ? 0 : 28 / (cards.length - 1)
  return (
    <div className={`ability-hand ${disabled ? 'is-dim' : ''}`}>
      <p className="ability-hand-title">Рука</p>
      <div className="ability-fan">
        {cards.map((card, index) => {
          const angle = (index - (cards.length - 1) / 2) * spread
          const playable = playableIds.has(card.id)
          const off = Boolean(disabled) || !playable
          const selected = selectedId === card.id
          return (
            <CardView
              key={`${card.id}-${index}`}
              plugin={card}
              angle={angle}
              selected={selected}
              disabled={off && !selected}
              onClick={() => onSelect(card.id)}
            />
          )
        })}
      </div>
    </div>
  )
}
