import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { sessionQuery } from '@/features/auth/api'
import { AppShell } from '@/layouts/AppShell'

export const Route = createFileRoute('/app')({
  /*
    The single auth gate. Every screen below here can therefore read the session straight
    from cache without its own loading or empty state.
  */
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery()).catch(() => null)
    if (!session) throw redirect({ to: '/login' })
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
})
