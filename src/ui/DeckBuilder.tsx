import {
  ALL_ABILITY_IDS,
  DECK_MAX,
  defaultCatalog,
  type AbilityId,
} from '@/core/rules/ability'
import { CardView } from './CardView'
import './AbilityHand.css'

export function DeckBuilder({
  chosen,
  onChange,
  onStart,
  canStart = true,
  startLabel = 'В бой',
}: {
  chosen: AbilityId[]
  onChange: (ids: AbilityId[]) => void
  onStart: () => void
  canStart?: boolean
  startLabel?: string
}) {
  const cards = ALL_ABILITY_IDS.map((id) => defaultCatalog.get(id)).filter(
    (card): card is NonNullable<typeof card> => Boolean(card),
  )

  function toggle(id: AbilityId) {
    if (chosen.includes(id)) {
      onChange(chosen.filter((card) => card !== id))
      return
    }
    if (chosen.length >= DECK_MAX) return
    onChange([...chosen, id])
  }

  return (
    <section className="deck-screen">
      <div className="deck-head">
        <div>
          <p className="deck-count">
            Колода {chosen.length} / {DECK_MAX}
          </p>
          <p>Выберите до шести карт. В руке будут четыре, остальные придут по кругу.</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={onStart}
          disabled={!canStart}
        >
          {startLabel}
        </button>
      </div>
      <div className="deck-grid">
        {cards.map((card) => {
          const on = chosen.includes(card.id)
          const full = !on && chosen.length >= DECK_MAX
          return (
            <CardView
              key={card.id}
              plugin={card}
              selected={on}
              disabled={full}
              onClick={() => toggle(card.id)}
            />
          )
        })}
      </div>
    </section>
  )
}
