export type DataMode = 'local' | 'api'

export interface AppEnv {
  appName: string
  version: string
  dataMode: DataMode
  apiBaseUrl: string
  enablePush: boolean
}

const DEFAULT_PROD_API = 'https://orbit-api.orbit-hallmark-prod.workers.dev'
const metaEnv = (import.meta.env ?? {}) as Record<string, string | undefined>

export const env: AppEnv = {
  appName: 'Orbit',
  version: metaEnv.VITE_APP_VERSION || '1.0.0',
  dataMode: (metaEnv.VITE_DATA_MODE as DataMode) || 'api',
  apiBaseUrl: (metaEnv.VITE_API_BASE_URL || DEFAULT_PROD_API).replace(/\/$/, ''),
  enablePush: metaEnv.VITE_ENABLE_PUSH === 'true',
}
