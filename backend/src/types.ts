export type RoleKey =
  | 'super_admin'
  | 'executive'
  | 'project_lead'
  | 'project_manager'
  | 'site_engineer'
  | 'qc'
  | 'survey'
  | 'stores'
  | 'procurement'
  | 'commercial'
  | 'package_manager'
  | 'safety'
  | 'contractor'
  | 'consultant'

export interface WorkerEnv {
  DB: D1Database
  MEDIA?: R2Bucket
  KV: KVNamespace
  APP_ENV?: string
  ALLOWED_ORIGINS?: string
  JWT_SECRET?: string
  ALLOW_DEMO_OTP?: string
  DEMO_OTP_CODE?: string
  SMS_PROVIDER?: 'demo' | 'msg91' | 'twilio'
  MSG91_AUTH_KEY?: string
  MSG91_TEMPLATE_ID?: string
  TWILIO_ACCOUNT_SID?: string
  TWILIO_AUTH_TOKEN?: string
  TWILIO_FROM_NUMBER?: string
  PUBLIC_MEDIA_BASE_URL?: string
  TURNSTILE_SECRET_KEY?: string
  GEMINI_API_KEY?: string
  GEMINI_MODEL?: string
  AI_GATEWAY_URL?: string
  AI_GLOBAL_BUDGET_INR?: string
  AI_USER_DAILY_LIMIT?: string
  REDIS_URL?: string
  STORAGE_BACKEND?: string
}

export interface AuthUser {
  id: string
  companyId: string
  companyName?: string
  orgId: string | null
  name: string
  initials: string
  title: string
  role: RoleKey
  department: string
  phoneE164: string
  email: string | null
  unitsLabel: string | null
  avatarKey: string | null
  avatarUrl: string | null
  isDemoAccount: boolean
  projectIds: string[]
  companyProjectIds?: string[]
  towerIds: string[]
  canSeeFinance: boolean
}

export interface AppVariables {
  auth: AuthUser
  sessionId: string
  requestId: string
  ipHash: string
  sessionBookmark?: string
}

export interface HonoAppEnv {
  Bindings: WorkerEnv
  Variables: AppVariables
}
