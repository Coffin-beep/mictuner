export interface RoomReverbParameters {
  roomSize: number
  delayScale: number
  feedbackGain: number
  dampingHz: number
}

export function getRoomReverbParameters(roomSize: number, fallback?: number): RoomReverbParameters
