import { createFileRoute, redirect } from '@tanstack/react-router'
import { sessionQuery } from '@/features/auth/api'
import { SettingsLayout } from '@/layouts/SettingsLayout'

export const Route = createFileRoute('/app/settings')({
  // The nav already hides these, but a pasted URL shouldn't show a manager a screen full of
  // controls that will only ever 403.
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery())
    if (!session?.isManager) throw redirect({ to: '/app/dashboard' })
  },
  component: SettingsLayout,
})
