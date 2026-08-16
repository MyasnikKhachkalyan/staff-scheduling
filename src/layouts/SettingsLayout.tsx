import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { cn } from '@/lib/cn'
import { Page, PageHeader } from './PageHeader'

const TABS = [
  { to: '/app/settings/venue', label: 'Venue' },
  { to: '/app/settings/roles', label: 'Roles' },
  { to: '/app/settings/shifts', label: 'Shift templates' },
  { to: '/app/settings/staffing', label: 'Staffing minimums' },
  { to: '/app/settings/checklists', label: 'Checklists' },
] as const

export function SettingsLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <Page>
      <PageHeader
        title="Settings"
        description="Everything here shapes what the schedule will and won't allow."
      />

      <div className="flex items-center gap-1 overflow-x-auto border-b border-border">
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              pathname === tab.to
                ? 'border-primary text-fg'
                : 'border-transparent text-fg-muted hover:text-fg',
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <Outlet />
    </Page>
  )
}
