import type { AbilityPlugin } from '@/core/rules/ability'

export function ActivationBanner({
  plugin,
  who,
  canSkip,
  onSkip,
}: {
  plugin: AbilityPlugin
  who: string
  canSkip: boolean
  onSkip: () => void
}) {
  return (
    <div className="activation-banner" role="dialog" aria-label={`${who}: ${plugin.view.title}`}>
      <p className="activation-who">
        {who}
        <br />
        {plugin.view.title}
      </p>
      {canSkip && (
        <div className="activation-actions">
          <button type="button" className="btn-primary" onClick={onSkip}>
            Пропустить
          </button>
        </div>
      )}
    </div>
  )
}
