import type { MediaConverterApi } from '../shared/types'

declare global {
  interface Window {
    api: MediaConverterApi
  }
}
