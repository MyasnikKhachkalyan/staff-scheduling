import { formatDateKeyShort, formatTimeRange } from './dates.ts'
import type { Assignment, DateKey, ID, Notification, TimeKey } from './types.ts'

export type NotificationDraft = Omit<Notification, 'id' | 'createdAt' | 'readAt'>

interface Base {
  orgId: ID
  userId: ID
}

function shiftLabel(shift: Pick<Assignment, 'date' | 'start' | 'end'>): string {
  return `${formatDateKeyShort(shift.date)} · ${formatTimeRange(shift.start, shift.end)}`
}

function draft(base: Base, rest: Omit<NotificationDraft, 'orgId' | 'userId'>): NotificationDraft {
  return { ...base, ...rest }
}

/*
  Every notification's wording and call-to-action lives here rather than at the call site,
  so the same event always reads the same way wherever it is raised from.
*/

export function swapRequested(
  base: Base,
  p: { swapId: ID; requesterName: string; offered: Assignment; wanted: Assignment },
): NotificationDraft {
  return draft(base, {
    type: 'swap_requested',
    title: `${p.requesterName} wants to swap shifts`,
    body: `Their ${shiftLabel(p.offered)} for your ${shiftLabel(p.wanted)}.`,
    data: { swapId: p.swapId },
    ctas: [
      { label: 'Accept', action: 'swap:accept', variant: 'primary' },
      { label: 'Decline', action: 'swap:decline' },
    ],
    priority: 'normal',
  })
}

export function swapAccepted(
  base: Base,
  p: { swapId: ID; partnerName: string; nowWorking: Assignment; noLongerWorking: Assignment },
): NotificationDraft {
  return draft(base, {
    type: 'swap_accepted',
    title: `${p.partnerName} accepted your swap`,
    body: `You now work ${shiftLabel(p.nowWorking)} and are off ${formatDateKeyShort(p.noLongerWorking.date)}.`,
    data: { swapId: p.swapId, date: p.nowWorking.date },
    ctas: [{ label: 'View shift', href: `/app/schedule/${p.nowWorking.date}` }],
    priority: 'normal',
  })
}

export function swapDeclined(
  base: Base,
  p: { swapId: ID; partnerName: string; wanted: Assignment },
): NotificationDraft {
  return draft(base, {
    type: 'swap_declined',
    title: `${p.partnerName} declined your swap`,
    body: `Their ${shiftLabel(p.wanted)} stays as it was.`,
    data: { swapId: p.swapId },
    ctas: [{ label: 'Find another swap', href: '/app/requests' }],
    priority: 'normal',
  })
}

export function swapCancelled(
  base: Base,
  p: { swapId: ID; requesterName: string },
): NotificationDraft {
  return draft(base, {
    type: 'swap_cancelled',
    title: `${p.requesterName} withdrew a swap request`,
    data: { swapId: p.swapId },
    ctas: [],
    priority: 'normal',
  })
}

export function swapExpired(base: Base, p: { swapId: ID; reason: string }): NotificationDraft {
  return draft(base, {
    type: 'swap_expired',
    title: 'A swap request lapsed',
    body: p.reason,
    data: { swapId: p.swapId },
    ctas: [],
    priority: 'normal',
  })
}

export function coverRequested(
  base: Base,
  p: { coverId: ID; requesterName: string; shift: Assignment; reason: string },
): NotificationDraft {
  return draft(base, {
    type: 'cover_requested',
    title: `${p.requesterName} needs cover`,
    body: `${shiftLabel(p.shift)} — “${p.reason}”`,
    data: { coverId: p.coverId, date: p.shift.date },
    ctas: [{ label: 'Resolve', action: 'cover:resolve', variant: 'primary' }],
    priority: 'high',
  })
}

export function coverReassigned(
  base: Base,
  p: { coverId: ID; shift: Assignment; coveredByName: string },
): NotificationDraft {
  return draft(base, {
    type: 'cover_reassigned',
    title: `${p.coveredByName} is covering your shift`,
    body: shiftLabel(p.shift),
    data: { coverId: p.coverId, date: p.shift.date },
    ctas: [{ label: 'View day', href: `/app/schedule/${p.shift.date}` }],
    priority: 'normal',
  })
}

export function coverReleased(
  base: Base,
  p: { coverId: ID; shift: Pick<Assignment, 'date' | 'start' | 'end'> },
): NotificationDraft {
  return draft(base, {
    type: 'cover_released',
    title: 'Your shift was released',
    body: `${shiftLabel(p.shift)} is now unfilled — the day may be short until someone is assigned.`,
    data: { coverId: p.coverId, date: p.shift.date },
    ctas: [{ label: 'View day', href: `/app/schedule/${p.shift.date}` }],
    priority: 'normal',
  })
}

export function coverDeclined(
  base: Base,
  p: { coverId: ID; shift: Assignment; note?: string },
): NotificationDraft {
  return draft(base, {
    type: 'cover_declined',
    title: 'Your cover request was declined',
    body: p.note ? `${shiftLabel(p.shift)} — “${p.note}”` : shiftLabel(p.shift),
    data: { coverId: p.coverId, date: p.shift.date },
    ctas: [{ label: 'View shift', href: `/app/schedule/${p.shift.date}` }],
    priority: 'normal',
  })
}

export function shiftAssigned(base: Base, p: { shift: Assignment }): NotificationDraft {
  return draft(base, {
    type: 'shift_assigned',
    title: 'You have a new shift',
    body: shiftLabel(p.shift),
    data: { assignmentId: p.shift.id, date: p.shift.date },
    ctas: [{ label: 'View day', href: `/app/schedule/${p.shift.date}` }],
    priority: 'normal',
  })
}

export function shiftUpdated(base: Base, p: { shift: Assignment }): NotificationDraft {
  return draft(base, {
    type: 'shift_updated',
    title: 'One of your shifts changed',
    body: shiftLabel(p.shift),
    data: { assignmentId: p.shift.id, date: p.shift.date },
    ctas: [{ label: 'View day', href: `/app/schedule/${p.shift.date}` }],
    priority: 'normal',
  })
}

export function shiftRemoved(
  base: Base,
  p: { date: DateKey; start: TimeKey; end: TimeKey },
): NotificationDraft {
  return draft(base, {
    type: 'shift_removed',
    title: 'A shift was taken off your schedule',
    body: shiftLabel(p),
    data: { date: p.date },
    ctas: [{ label: 'View week', href: '/app/schedule' }],
    priority: 'normal',
  })
}

export function coverageShortfall(
  base: Base,
  p: { date: DateKey; reasons: string[] },
): NotificationDraft {
  return draft(base, {
    type: 'coverage_shortfall',
    title: `${formatDateKeyShort(p.date)} is understaffed`,
    body: p.reasons.join(' · '),
    data: { date: p.date },
    ctas: [{ label: 'Fix the day', href: `/app/schedule/${p.date}`, variant: 'primary' }],
    priority: 'high',
  })
}

export function inviteAccepted(
  base: Base,
  p: { memberName: string; memberId: ID },
): NotificationDraft {
  return draft(base, {
    type: 'invite_accepted',
    title: `${p.memberName} joined the team`,
    data: { memberId: p.memberId },
    ctas: [{ label: 'View profile', href: `/app/team/${p.memberId}` }],
    priority: 'normal',
  })
}
