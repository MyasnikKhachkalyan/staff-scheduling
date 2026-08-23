import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { MailPlus, MoreHorizontal, Pencil, RotateCw, Trash2, UserPlus, UserMinus } from 'lucide-react'
import { useState } from 'react'
import { startOfWeekKey, todayKey, weekDateKeys } from '@shared/dates'
import type { ID, Role, User } from '@shared/types'
import { formatRelativeTime } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { scheduleQuery } from '@/features/schedule/api'
import { invitesQuery, membersQuery, useResendInvite, useRevokeInvite } from '@/features/team/api'
import { EditMemberDialog } from '@/features/team/components/EditMemberDialog'
import { InviteDialog } from '@/features/team/components/InviteDialog'
import { ReactivateMemberDialog } from '@/features/team/components/ReactivateMemberDialog'
import { RemoveMemberDialog } from '@/features/team/components/RemoveMemberDialog'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Avatar,
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  HoursMeter,
  IconButton,
  LoadingBlock,
  RoleChip,
  Table,
  Td,
  Th,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/team/')({ component: TeamPage })

function TeamPage() {
  const { org, roles, isManager } = useSession()
  const week = startOfWeekKey(todayKey(), org.weekStartsOn)
  const weekDates = weekDateKeys(week)

  const members = useQuery(membersQuery())
  const invites = useQuery({ ...invitesQuery(), enabled: isManager })
  const schedule = useQuery(scheduleQuery(week, weekDates.at(-1)!))

  const roleById = new Map(roles.map((role) => [role.id, role]))
  const hours = new Map(
    (schedule.data?.schedule.find((day) => day.date === week)?.weeklyHours ?? []).map(
      (entry) => [entry.userId, entry.hours],
    ),
  )

  if (members.isLoading) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const active = members.data?.filter((member) => member.status === 'active') ?? []
  const inactive = members.data?.filter((member) => member.status !== 'active') ?? []
  const pendingInvites = invites.data?.filter((invite) => invite.status === 'pending') ?? []

  return (
    <Page>
      <PageHeader
        title="Team"
        description="Roles decide what someone can be scheduled as. The cap decides how much."
        actions={
          isManager && (
            <InviteDialog
              roles={roles}
              trigger={
                <Button variant="primary" icon={<MailPlus />}>
                  Invite someone
                </Button>
              }
            />
          )
        }
        meta={
          <>
            <Badge tone="neutral">{active.length} active</Badge>
            {pendingInvites.length > 0 && (
              <Badge tone="warning">{pendingInvites.length} invite pending</Badge>
            )}
          </>
        }
      />

      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Person</Th>
              <Th>Roles</Th>
              <Th className="w-48">This week</Th>
              {isManager && <Th className="w-20" />}
            </tr>
          </thead>
          <tbody>
            {active.map((member) => (
              <tr key={member.id} className="group">
                <Td>
                  <Link
                    to="/app/team/$userId"
                    params={{ userId: member.id }}
                    className="flex items-center gap-2.5"
                  >
                    <Avatar name={member.name} id={member.id} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-fg group-hover:underline">
                        {member.name}
                      </span>
                      <span className="block truncate text-xs text-fg-muted">{member.email}</span>
                    </span>
                  </Link>
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {member.roles.map((role) => (
                      <RoleChip
                        key={role.id}
                        label={role.label}
                        swatch={role.swatch}
                        size="sm"
                        className={role.id === member.primaryRoleId ? '' : 'opacity-70'}
                      />
                    ))}
                  </div>
                </Td>
                <Td>
                  <HoursMeter hours={hours.get(member.id) ?? 0} max={member.maxWeeklyHours} />
                </Td>
                {isManager && (
                  <Td>
                    <MemberActions
                      member={member}
                      roles={roles}
                      currentWeekHours={hours.get(member.id) ?? 0}
                    />
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {isManager && (
        <Section
          title="Pending invites"
          description="No mail is actually sent — copy the link, or find it in Dev tools."
        >
          {pendingInvites.length === 0 ? (
            <EmptyState
              icon={<UserPlus />}
              title="No invites waiting"
              description="Invite someone and their link appears here until they accept."
            />
          ) : (
            <Card>
              <Table>
                <thead>
                  <tr>
                    <Th>Email</Th>
                    <Th>Joining as</Th>
                    <Th>Sent</Th>
                    <Th className="w-40" />
                  </tr>
                </thead>
                <tbody>
                  {pendingInvites.map((invite) => (
                    <tr key={invite.id}>
                      <Td>
                        <span className="text-sm font-medium text-fg">{invite.email}</span>
                        {invite.name && (
                          <span className="block text-xs text-fg-muted">{invite.name}</span>
                        )}
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {[invite.primaryRoleId].map((roleId) => {
                            const role = roleById.get(roleId)
                            return role ? (
                              <RoleChip
                                key={roleId}
                                label={role.label}
                                swatch={role.swatch}
                                size="sm"
                              />
                            ) : null
                          })}
                        </div>
                      </Td>
                      <Td className="text-xs text-fg-muted">
                        {formatRelativeTime(invite.createdAt)}
                      </Td>
                      <Td>
                        <InviteActions inviteId={invite.id} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </Section>
      )}

      {inactive.length > 0 && (
        <Section title="No longer on the team">
          <Card className="divide-y divide-border">
            {inactive.map((member) => (
              <div key={member.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={member.name} id={member.id} size="sm" className="opacity-60" />
                <span className="flex-1 text-sm text-fg-muted">{member.name}</span>
                {isManager && (
                  <ReactivateMemberDialog
                    member={member}
                    trigger={
                      <Button variant="ghost" size="sm" icon={<RotateCw />}>
                        Bring back
                      </Button>
                    }
                  />
                )}
              </div>
            ))}
          </Card>
        </Section>
      )}
    </Page>
  )
}

/*
  Two buttons rather than a "more" menu: there are only ever two things to do to somebody,
  and a menu would also mean nesting a dialog inside one — Radix unmounts menu content on
  select, which takes the dialog with it.
*/
function MemberActions({
  member,
  roles,
  currentWeekHours,
}: {
  member: User
  roles: Role[]
  currentWeekHours: number
}) {
  const { user } = useSession()

  return (
    <div className="flex justify-end gap-0.5">
      <EditMemberDialog
        member={member}
        roles={roles}
        currentWeekHours={currentWeekHours}
        trigger={
          <IconButton label={`Edit ${member.name}`} variant="ghost" size="icon-sm">
            <Pencil />
          </IconButton>
        }
      />
      {/* Not offered for yourself: removal revokes their sessions, so it would sign you out. */}
      {member.id !== user.id && (
        <RemoveMemberDialog
          member={member}
          trigger={
            <IconButton
              label={`Remove ${member.name} from the team`}
              variant="danger-ghost"
              size="icon-sm"
            >
              <UserMinus />
            </IconButton>
          }
        />
      )}
    </div>
  )
}

/*
  There is deliberately no "copy the existing link" button: only the token's hash is stored,
  exactly as for a session token, so nobody — including this screen — can recover a link
  after it was issued. Resending mints a fresh one and hands it back once.
*/
function InviteActions({ inviteId }: { inviteId: ID }) {
  const { toast } = useToast()
  const resend = useResendInvite()
  const revoke = useRevokeInvite()
  const [copied, setCopied] = useState(false)

  return (
    <div className="flex items-center justify-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton label="More" variant="ghost" size="icon-sm">
            <MoreHorizontal />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            onSelect={() =>
              resend.mutate(inviteId, {
                // A resend mints a new token, so any previously shared link stops working.
                onSuccess: async (sent) => {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}${sent.link}`,
                  )
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1500)
                  toast({
                    title: 'New link copied',
                    description: 'The old link no longer works.',
                  })
                },
              })
            }
          >
            <RotateCw />
            {copied ? 'Copied' : 'Resend and copy a new link'}
          </DropdownMenuItem>
          <DropdownMenuItem
            destructive
            onSelect={() =>
              revoke.mutate(inviteId, { onSuccess: () => toast({ title: 'Invite withdrawn' }) })
            }
          >
            <Trash2 />
            Withdraw invite
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
