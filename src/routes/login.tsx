import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError } from '@/lib/api-client'
import { accountsQuery, useLogin, useSwitchAccount } from '@/features/auth/api'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Avatar, Badge, Button, Field, Input, Spinner } from '@/ui'

export const Route = createFileRoute('/login')({ component: LoginPage })

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const login = useLogin()
  const switchAccount = useSwitchAccount()
  const { data: accounts, isLoading } = useQuery(accountsQuery())

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    login.mutate(email, { onSuccess: () => void navigate({ to: '/app/dashboard' }) })
  }

  const error = login.error instanceof ApiError ? login.error.message : undefined

  return (
    <AuthLayout
      title="Sign in"
      description="Your venue schedule, availability and daily checklists."
      footer={
        <>
          New venue?{' '}
          <Link to="/onboarding" className="font-medium text-primary hover:underline">
            Set one up
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Work email" error={error}>
          <Input
            type="email"
            required
            autoComplete="email"
            placeholder="you@venue.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={login.isPending}>
          Continue
        </Button>
      </form>

      {/*
        There are no passwords behind a JSON-file backend, so the seeded team is offered
        directly — it doubles as the fastest way to see the app from each role's side.
      */}
      <div className="mt-6">
        <div className="mb-3 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
            Or continue as
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-4">
            <Spinner />
          </div>
        ) : (
          <ul className="scrollbar-thin max-h-64 space-y-1 overflow-y-auto">
            {accounts?.map((account) => (
              <li key={account.id}>
                <button
                  type="button"
                  disabled={switchAccount.isPending}
                  onClick={() =>
                    switchAccount.mutate(account.id, {
                      onSuccess: () => void navigate({ to: '/app/dashboard' }),
                    })
                  }
                  className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
                >
                  <Avatar name={account.name} id={account.id} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">
                      {account.name}
                    </span>
                    <span className="block truncate text-[11px] text-fg-subtle">
                      {account.email}
                    </span>
                  </span>
                  <Badge size="sm" tone={account.isManager ? 'primary' : 'neutral'}>
                    {account.primaryRoleLabel}
                  </Badge>
                  <ArrowRight className="size-3.5 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AuthLayout>
  )
}
