import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Database, ExternalLink, Inbox, RotateCcw } from 'lucide-react'
import type { OutboxEmail } from '@shared/types'
import { get, post } from '@/lib/api-client'
import { formatRelativeTime } from '@/lib/format'
import { accountsQuery, useSession, useSwitchAccount } from '@/features/auth/api'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  LoadingBlock,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/dev')({ component: DevPage })

function DevPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const switchAccount = useSwitchAccount()

  const outbox = useQuery({
    queryKey: ['outbox'],
    queryFn: () => get<OutboxEmail[]>('/dev/outbox'),
  })
  const accounts = useQuery(accountsQuery())

  return (
    <Page>
      <PageHeader
        title="Dev tools"
        description="The backend is a folder of JSON files served by the Vite dev server. This page is the seam."
      />

      <Alert tone="info" title="Nothing here exists in a real deployment">
        Mail, impersonation and database resets stand in for services this app doesn't have
        yet. Swapping in a real backend means changing the API base URL and deleting this page.
      </Alert>

      <Section
        title="Outbox"
        description="Every invite the app 'sends' lands here instead of an inbox."
      >
        {outbox.isLoading ? (
          <LoadingBlock />
        ) : outbox.data?.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title="No mail yet"
            description="Invite someone from the Team page and it will show up here."
            action={
              <Button asChild variant="primary">
                <Link to="/app/team">Go to Team</Link>
              </Button>
            }
          />
        ) : (
          <Card className="divide-y divide-border">
            {outbox.data?.map((email) => (
              <div key={email.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg">{email.subject}</p>
                  <p className="text-xs text-fg-muted">
                    To {email.to} · {formatRelativeTime(email.createdAt)}
                  </p>
                  <p className="mt-1 text-xs text-fg-subtle">{email.body}</p>
                </div>
                {email.link && (
                  <Button asChild size="sm" icon={<ExternalLink />}>
                    <a href={email.link}>Open invite</a>
                  </Button>
                )}
              </div>
            ))}
          </Card>
        )}
      </Section>

      <Section
        title="Sign in as"
        description="See the same data from a manager's and a staff member's side."
      >
        <Card className="divide-y divide-border">
          {accounts.data?.map((account) => (
            <button
              key={account.id}
              type="button"
              disabled={account.id === user.id || switchAccount.isPending}
              onClick={() =>
                switchAccount.mutate(account.id, {
                  onSuccess: () => void navigate({ to: '/app/dashboard' }),
                })
              }
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2 disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <Avatar name={account.name} id={account.id} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{account.name}</span>
                <span className="block truncate text-xs text-fg-muted">{account.email}</span>
              </span>
              <Badge tone={account.isManager ? 'primary' : 'neutral'} size="sm">
                {account.primaryRoleLabel}
              </Badge>
              {account.id === user.id && <Badge tone="success">You</Badge>}
            </button>
          ))}
        </Card>
      </Section>

      <Section title="Database" description="mock-db/*.json — hand-editable while the app runs.">
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Database className="size-5 text-fg-subtle" />
          <p className="flex-1 text-sm text-fg-muted">
            Reset drops every change back to the seeded venue and signs you out.
          </p>
          <ConfirmDialog
            destructive
            title="Reset the database?"
            description="Every shift, swap, cover request and checklist tick you've made will be replaced by the original seed."
            confirmLabel="Reset everything"
            onConfirm={async () => {
              await post('/dev/reset')
              queryClient.clear()
              toast({ title: 'Database reset', description: 'Signed out — pick an account to continue.' })
              await navigate({ to: '/login' })
            }}
            trigger={
              <Button variant="danger" icon={<RotateCcw />}>
                Reset database
              </Button>
            }
          />
        </Card>
      </Section>
    </Page>
  )
}
