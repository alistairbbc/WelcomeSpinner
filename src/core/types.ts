export interface Prize {
  id: string
  name: string
  color?: string
  multiplier: number
}

export interface Segment {
  prizeId: string
  index: number
}

export type Phase = 'Idle' | 'SpinUp' | 'Coast' | 'Reveal' | 'ZoomOut' | 'Cooldown'

export interface WinRecord {
  prizeId: string
  prizeName: string
  timeISO: string
}
