export type DataMode = 'local' | 'api'

export interface AppEnv {
  appName: string
  version: string
  dataMode: DataMode
  apiBaseUrl: string
  enablePush: boolean
}

const DEFAULT_PROD_API = 'https://orbit-api.orbit-hallmark-prod.workers.dev'

export const env: AppEnv = {
  appName: 'Orbit',
  version: import.meta.env.VITE_APP_VERSION || '1.0.0',
  dataMode: (import.meta.env.VITE_DATA_MODE as DataMode) || 'api',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || DEFAULT_PROD_API).replace(/\/$/, ''),
  enablePush: import.meta.env.VITE_ENABLE_PUSH === 'true',
}
