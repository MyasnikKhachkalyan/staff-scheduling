import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import {
  Bell,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Settings,
  Sun,
  TerminalSquare,
  UserCircle2,
  Users,
  Wrench,
} from 'lucide-react'
import { useState, type ComponentType, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/hooks'
import { useLogout, useSession, useSwitchAccount, accountsQuery } from '@/features/auth/api'
import { useNotifications, useNotificationToasts, useMarkAllNotificationsRead } from '@/features/notifications/api'
import { NotificationList } from '@/features/notifications/components/NotificationList'
import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
} from '@/ui'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  managerOnly?: boolean
}

const NAV_GROUPS: { heading?: string; items: NavItem[] }[] = [
  {
    items: [
      { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/app/schedule', label: 'Schedule', icon: CalendarRange },
      { to: '/app/checklists', label: 'Checklists', icon: ClipboardCheck },
      { to: '/app/requests', label: 'Requests', icon: Repeat },
    ],
  },
  {
    heading: 'You',
    items: [
      { to: '/app/my/shifts', label: 'My shifts', icon: UserCircle2 },
      { to: '/app/my/availability', label: 'My availability', icon: CalendarDays },
    ],
  },
  {
    heading: 'Manage',
    items: [
      { to: '/app/team', label: 'Team', icon: Users, managerOnly: true },
      { to: '/app/settings', label: 'Settings', icon: Settings, managerOnly: true },
    ],
  },
  {
    heading: 'Mock backend',
    items: [{ to: '/app/dev', label: 'Dev tools', icon: TerminalSquare }],
  },
]

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { isManager } = useSession()
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <nav className="space-y-5">
      {NAV_GROUPS.map((group, index) => {
        const items = group.items.filter((item) => !item.managerOnly || isManager)
        if (items.length === 0) return null

        return (
          <div key={group.heading ?? index} className="space-y-0.5">
            {group.heading && (
              <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                {group.heading}
              </p>
            )}
            {items.map((item) => {
              const active = pathname === item.to || pathname.startsWith(`${item.to}/`)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-primary-soft text-primary-soft-fg'
                      : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                  )}
                >
                  <item.icon className="size-4 shrink-0" />
                  {item.label}
                </Link>
              )
            })}
          </div>
        )
      })}
    </nav>
  )
}

function Brand() {
  const { org } = useSession()
  return (
    <Link to="/app/dashboard" className="flex items-center gap-2 px-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-fg">
        <CalendarDays className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-tight text-fg">
          {org.name}
        </span>
        <span className="block text-[11px] text-fg-subtle">Rota</span>
      </span>
    </Link>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const { data } = useNotifications()
  const markAll = useMarkAllNotificationsRead()
  useNotificationToasts()

  const unread = data?.unreadCount ?? 0

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications (${unread} unread)`} className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-danger-fg">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-1rem)] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold text-fg">Notifications</p>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markAll.mutate()}
              className="text-xs font-medium text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>
        <div className="scrollbar-thin max-h-96 overflow-y-auto p-1">
          <NotificationList
            notifications={data?.notifications.slice(0, 8) ?? []}
            onNavigate={() => setOpen(false)}
          />
        </div>
        <div className="border-t border-border px-3 py-2 text-center">
          <Link
            to="/app/notifications"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-primary hover:underline"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function UserMenu() {
  const { user, org, roles, isManager } = useSession()
  const { theme, toggle } = useTheme()
  const logout = useLogout()
  const switchAccount = useSwitchAccount()
  const { data: accounts } = useQuery(accountsQuery())

  const roleLabel = roles.find((role) => role.id === user.primaryRoleId)?.label

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 transition-colors hover:bg-surface-2"
        >
          <Avatar name={user.name} id={user.id} size="sm" />
          <span className="hidden text-left sm:block">
            <span className="block text-xs font-medium text-fg">{user.name}</span>
            <span className="block text-[11px] text-fg-subtle">{roleLabel}</span>
          </span>
          <ChevronDown className="size-3.5 text-fg-subtle" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel>
          {user.email}
          <span className="mt-0.5 block text-[11px]">{org.name}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link to="/app/my/shifts">
            <UserCircle2 />
            My shifts
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={(event) => { event.preventDefault(); toggle() }}>
          {theme === 'dark' ? <Sun /> : <Moon />}
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </DropdownMenuItem>
        {isManager && (
          <DropdownMenuItem asChild>
            <Link to="/app/settings/venue">
              <Wrench />
              Venue settings
            </Link>
          </DropdownMenuItem>
        )}

        {/* Mock-backend convenience: jump between seeded people without signing out. */}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Switch account (dev)</DropdownMenuLabel>
        <div className="scrollbar-thin max-h-56 overflow-y-auto">
          {accounts?.map((account) => (
            <DropdownMenuItem
              key={account.id}
              disabled={account.id === user.id}
              onSelect={() => switchAccount.mutate(account.id)}
            >
              <Avatar name={account.name} id={account.id} size="xs" />
              <span className="min-w-0 flex-1 truncate">{account.name}</span>
              <Badge size="sm" tone={account.isManager ? 'primary' : 'neutral'}>
                {account.primaryRoleLabel}
              </Badge>
            </DropdownMenuItem>
          ))}
        </div>

        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => logout.mutate()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AppShell({ children }: { children?: ReactNode }) {
  const [mobileNav, setMobileNav] = useState(false)

  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-border bg-surface px-3 py-4 lg:flex">
        <Brand />
        <div className="scrollbar-thin flex-1 overflow-y-auto">
          <NavLinks />
        </div>
      </aside>

      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="right" className="max-w-64 p-4">
          <div className="mb-6">
            <Brand />
          </div>
          <NavLinks onNavigate={() => setMobileNav(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-surface/85 px-3 backdrop-blur sm:px-4">
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-1">
            <NotificationBell />
            <UserMenu />
            <div className="lg:hidden">
              <IconButton label="Open menu" variant="ghost" onClick={() => setMobileNav(true)}>
                <Menu />
              </IconButton>
            </div>
          </div>
        </header>

        <main className="flex-1">{children ?? <Outlet />}</main>
      </div>
    </div>
  )
}
