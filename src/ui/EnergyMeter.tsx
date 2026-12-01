import { ENERGY_CAP } from '@/core/rules/ability'
import './EnergyMeter.css'

export function EnergyMeter({
  white,
  black,
  cap = ENERGY_CAP,
}: {
  white: number
  black: number
  cap?: number
}) {
  return (
    <div className="energy-meter">
      <p className="energy-label">Энергия</p>
      <div className="energy-row">
        <span>Вы</span>
        <div className="energy-bar" aria-label={`Ваша энергия ${white} из ${cap}`}>
          <div
            className="energy-fill is-white"
            style={{ width: `${(white / cap) * 100}%` }}
          />
        </div>
        <span className="energy-value">{white}</span>
      </div>
      <div className="energy-row">
        <span>Враг</span>
        <div className="energy-bar" aria-label={`Энергия противника ${black} из ${cap}`}>
          <div
            className="energy-fill is-black"
            style={{ width: `${(black / cap) * 100}%` }}
          />
        </div>
        <span className="energy-value">{black}</span>
      </div>
    </div>
  )
}
