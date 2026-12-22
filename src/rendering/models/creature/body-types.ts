import type { Anatomy, BodyType } from '@systems/creatures/types'

export interface BodyScale {
  width: number
  height: number
  length: number
}

export function getBodyTypeScale(bodyType: BodyType): BodyScale {
  switch (bodyType) {
    case 'chubby':
      return { width: 1.3, height: 1.1, length: 0.9 } // Wide, short
    case 'sleek':
      return { width: 0.8, height: 0.9, length: 1.3 } // Narrow, long
    case 'muscular':
      return { width: 1.2, height: 1.1, length: 1.1 } // Broad, powerful
    case 'lanky':
      return { width: 0.7, height: 1.3, length: 1.0 } // Thin, tall
    case 'compact':
      return { width: 0.9, height: 0.8, length: 0.9 } // Small, dense
    case 'bulky':
      return { width: 1.4, height: 1.2, length: 1.0 } // Very wide and tall
  }
}

export function getSizeMultiplier(size: Anatomy['size']): number {
  switch (size) {
    case 'tiny':
      return 0.5
    case 'small':
      return 0.75
    case 'medium':
      return 1.0
    case 'large':
      return 1.5
    case 'huge':
      return 2.0
  }
}
