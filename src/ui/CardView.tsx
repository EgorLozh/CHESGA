import { useRef, useState } from 'react'
import type { AbilityPlugin } from '@/core/rules/ability'
import { cardArt, cardFrame } from './cardArt'
import './CardView.css'

export function CardView({
  plugin,
  selected = false,
  disabled = false,
  angle = 0,
  onClick,
}: {
  plugin: AbilityPlugin
  selected?: boolean
  disabled?: boolean
  angle?: number
  onClick?: () => void
}) {
  const [tip, setTip] = useState(false)
  const timer = useRef<number | null>(null)
  const hover = useRef(0)

  function showLater() {
    const mine = ++hover.current
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (hover.current === mine) setTip(true)
    }, 700)
  }

  function hide() {
    hover.current += 1
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setTip(false)
  }

  return (
    <button
      type="button"
      className={[
        'card-view',
        selected ? 'is-selected' : '',
        disabled ? 'is-disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-ability-id={plugin.id}
      style={{ ['--rot' as string]: `${angle}deg` }}
      aria-disabled={disabled}
      aria-pressed={selected}
      onPointerEnter={showLater}
      onPointerLeave={hide}
      onFocus={showLater}
      onBlur={hide}
      onClick={() => {
        if (!disabled) onClick?.()
      }}
    >
      <span className="card-art-wrap">
        <img className="card-art" src={cardArt(plugin.id)} alt="" draggable={false} />
        <img className="card-frame" src={cardFrame} alt="" draggable={false} />
        <span className="card-cost">{plugin.cost}</span>
      </span>
      <span className="card-name">{plugin.view.title}</span>
      {tip && (
        <span className="card-tip" role="tooltip">
          <strong>
            {plugin.view.title} · {plugin.cost}
          </strong>
          <span>{plugin.view.description}</span>
        </span>
      )}
    </button>
  )
}
