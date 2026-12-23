import { useStore, accentFor } from '../store'

export function LiteScene() {
  const phase = useStore((s) => s.phase)
  const ui = useStore((s) => s.ui)
  const color = ui.reactor.color ?? accentFor(phase, ui)
  return <div className="lite-scene" aria-hidden="true" style={{ color, opacity: ui.reactor.visible ? 1 : 0 }}>
    <div className={`lite-orb lite-${phase}`} style={{ scale: ui.reactor.scale }}>
      <span /><span /><span />
      <b>{phase === 'thinking' || phase === 'tooling' ? 'THINKING' : phase === 'speaking' ? 'JARVIS' : 'READY'}</b>
    </div>
  </div>
}
