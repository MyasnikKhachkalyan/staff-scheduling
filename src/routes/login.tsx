import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { useLogin } from '@/features/auth/api'
import { GraphQLError } from '@/lib/graphql'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Button, Field, Input } from '@/ui'

export const Route = createFileRoute('/login')({ component: LoginPage })

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const login = useLogin()

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    login.mutate({ email, password }, { onSuccess: () => void navigate({ to: '/app/dashboard' }) })
  }

  /*
    The service answers a bad sign-in with a typed member rather than a thrown string, and
    deliberately does not say *which* half was wrong — confirming an email exists would be a
    way to enumerate the team. So the message is shown as it arrives.
  */
  const error = login.error instanceof GraphQLError ? login.error.message : undefined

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
        <Field label="Work email">
          <Input
            type="email"
            required
            autoComplete="email"
            placeholder="you@venue.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label="Password" error={error}>
          <Input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={login.isPending}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
