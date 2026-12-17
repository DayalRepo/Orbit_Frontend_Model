export type DataMode = 'local' | 'api'

export interface AppEnv {
  appName: string
  version: string
  dataMode: DataMode
  apiBaseUrl: string
  enablePush: boolean
}

export const env: AppEnv = {
  appName: 'Orbit',
  version: import.meta.env.VITE_APP_VERSION || '0.1.0',
  dataMode: (import.meta.env.VITE_DATA_MODE as DataMode) || 'local',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '',
  enablePush: import.meta.env.VITE_ENABLE_PUSH === 'true',
}
