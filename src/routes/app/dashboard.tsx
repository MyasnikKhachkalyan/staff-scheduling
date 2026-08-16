import { createFileRoute } from '@tanstack/react-router'
import { useSession } from '@/features/auth/api'
import { ManagerDashboard } from '@/features/dashboard/components/ManagerDashboard'
import { StaffDashboard } from '@/features/dashboard/components/StaffDashboard'
import { Page } from '@/layouts/PageHeader'

export const Route = createFileRoute('/app/dashboard')({ component: DashboardPage })

function DashboardPage() {
  const { isManager } = useSession()

  return <Page>{isManager ? <ManagerDashboard /> : <StaffDashboard />}</Page>
}
