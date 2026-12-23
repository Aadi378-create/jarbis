export const HOME_ROTATION = { yaw: -0.42, pitch: 0.28 }
const LIMIT = Math.PI * 0.45
const RATE = 0.012
export function modelDrag(state, event) {
  const { kind, id, x, y } = event
  if (kind === 'reset') return { ...HOME_ROTATION, drag: null }
  if (kind === 'down' && !state.drag) {
    return { ...state, drag: { id, x, y, anchorPending: !!event.latched } }
  }
  if (state.drag?.id !== id) return state
  if (kind === 'end') return { ...state, drag: null }
  if (kind !== 'move') return state
  const next = { id, x, y, anchorPending: false }
  if (state.drag.anchorPending) return { ...state, drag: next }
  const clamp = value => Math.min(LIMIT, Math.max(-LIMIT, value))
  // Large landmark jumps are reacquisitions, not intentional movement.
  const dx = x - state.drag.x, dy = y - state.drag.y
  if (event.latched && Math.hypot(dx,dy) > 170) return { ...state, drag: next }
  const yaw = state.yaw + dx * RATE
  return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: clamp(state.pitch + dy * RATE), drag: next }
}
