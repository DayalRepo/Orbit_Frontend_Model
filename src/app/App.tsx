import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { RouteErrorBoundary } from '@/components/ui/ErrorBoundary'
import { AuthGate } from '@/features/auth/AuthGate'
import { HomePage } from '@/features/home/HomePage'

const AskPage = lazy(() => import('@/features/ask-orbit/AskPage').then((m) => ({ default: m.AskPage })))
const AdminPage = lazy(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })))
const SuperAdminPage = lazy(() => import('@/features/admin/SuperAdminPage').then((m) => ({ default: m.SuperAdminPage })))
const ChatPage = lazy(() => import('@/features/chat/ChatPage').then((m) => ({ default: m.ChatPage })))
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage })))
const ProjectWorkspace = lazy(() => import('@/features/projects/ProjectWorkspace').then((m) => ({ default: m.ProjectWorkspace })))
const WorkPage = lazy(() => import('@/features/work/WorkPage').then((m) => ({ default: m.WorkPage })))
const InsightsPage = lazy(() => import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })))
const UnitPage = lazy(() => import('@/features/build/UnitPage').then((m) => ({ default: m.UnitPage })))

function opening(page: ReactNode) {
  return <Suspense fallback={<div role="status" className="mx-auto max-w-[820px] px-4 py-10 text-label text-ink-2 md:px-8">Opening…</div>}>{page}</Suspense>
}

const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <AuthGate>
        <AppShell />
      </AuthGate>
    ),
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { path: 'home', element: <HomePage /> },
      { path: 'admin', element: opening(<AdminPage />) },
      { path: 'super-admin', element: opening(<SuperAdminPage />) },
      { path: 'projects', element: opening(<ProjectsPage />) },
      { path: 'projects/:projectId', element: opening(<ProjectWorkspace />) },
      { path: 'projects/:projectId/units/:unitId', element: opening(<UnitPage />) },
      { path: 'projects/:projectId/:section', element: opening(<ProjectWorkspace />) },
      { path: 'work', element: opening(<WorkPage />) },
      { path: 'insights', element: opening(<InsightsPage />) },
      { path: 'chat', element: opening(<ChatPage />) },
      { path: 'chat/:conversationId', element: opening(<ChatPage />) },
      { path: 'ask', element: opening(<AskPage />) },
      { path: '*', element: <Navigate to="/home" replace /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
