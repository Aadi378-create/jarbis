export type RotationState = { yaw: number; pitch: number; drag: { id: number; x: number; y: number; anchorPending: boolean } | null }
export type DragInput = { kind: 'down' | 'move' | 'end' | 'reset'; id: number; x: number; y: number; latched?: boolean }
export const HOME_ROTATION: { yaw: number; pitch: number }
export function modelDrag(state: RotationState, event: DragInput): RotationState
