import type { ReelApi } from '../shared/types'

declare global {
  interface Window {
    api: ReelApi
  }
}
