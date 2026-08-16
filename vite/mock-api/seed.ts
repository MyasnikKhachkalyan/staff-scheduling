import { addDays, startOfWeekKey, todayKey } from '../../shared/dates.ts'
import { deriveRoster } from '../../shared/shifts.ts'
import type {
  Assignment,
  Availability,
  ChecklistInstance,
  ChecklistTemplate,
  Database,
  DateKey,
  ID,
  Notification,
  Role,
  StaffingRule,
  TimeKey,
  User,
  Weekday,
} from '../../shared/types.ts'
import { emptyDatabase } from './db.ts'

const ORG_ID = 'org_kingscross'
const WEEK_STARTS_ON: Weekday = 1

const OPEN: [TimeKey, TimeKey] = ['08:30', '17:00'] // 8.5h
const MID: [TimeKey, TimeKey] = ['10:00', '18:30'] // 8.5h
const CLOSE: [TimeKey, TimeKey] = ['13:30', '22:00'] // 8.5h
const DAY: [TimeKey, TimeKey] = ['09:00', '17:00'] // 8h

const ROLE = {
  manager: 'role_manager',
  tech: 'role_tech',
  ba: 'role_ba',
  coord: 'role_coord',
} as const

/** `[dayOffsetFromWeekStart, userId, roleId, shift]` */
type Slot = [number, ID, ID, [TimeKey, TimeKey]]

/*
  One repeating week shape, instantiated for last week and this week. Every person stays
  inside their cap, Ben lands exactly on his, and Friday is deliberately one Tech Support
  short of its minimum so the shortfall states are visible without staging them by hand.
*/
const STANDARD_WEEK: Slot[] = [
  [0, 'usr_priya', ROLE.manager, OPEN],
  [0, 'usr_ana', ROLE.tech, OPEN],
  [0, 'usr_dan', ROLE.ba, MID],
  [0, 'usr_femi', ROLE.coord, CLOSE],

  [1, 'usr_ana', ROLE.tech, OPEN],
  [1, 'usr_ben', ROLE.tech, MID],
  [1, 'usr_eve', ROLE.ba, MID],
  [1, 'usr_grace', ROLE.coord, CLOSE],

  [2, 'usr_chloe', ROLE.tech, OPEN],
  [2, 'usr_dan', ROLE.ba, MID],
  [2, 'usr_marcus', ROLE.coord, CLOSE],

  [3, 'usr_ben', ROLE.tech, OPEN],
  [3, 'usr_marcus', ROLE.manager, OPEN],
  [3, 'usr_chloe', ROLE.ba, MID],
  [3, 'usr_grace', ROLE.coord, CLOSE],

  // Friday needs two Tech Support and has one — headcount is met, the role is not.
  [4, 'usr_priya', ROLE.manager, OPEN],
  [4, 'usr_marcus', ROLE.manager, MID],
  [4, 'usr_ana', ROLE.tech, MID],
  [4, 'usr_dan', ROLE.ba, MID],
  [4, 'usr_femi', ROLE.coord, CLOSE],

  [5, 'usr_priya', ROLE.manager, OPEN],
  [5, 'usr_ana', ROLE.tech, OPEN],
  [5, 'usr_chloe', ROLE.tech, MID],
  [5, 'usr_eve', ROLE.ba, MID],
  [5, 'usr_femi', ROLE.coord, CLOSE],

  [6, 'usr_ben', ROLE.tech, DAY],
  [6, 'usr_grace', ROLE.coord, MID],
]

/*
  Next week is fully covered, and carries the two seeded requests: Ana's Tuesday and
  Chloe's Thursday are an exactly equivalent pair (same role, same length, neither works
  the other's day), and Eve's Wednesday is the shift she needs cover for.
*/
const NEXT_WEEK: Slot[] = [
  [0, 'usr_priya', ROLE.manager, OPEN],
  [0, 'usr_ana', ROLE.tech, OPEN],
  [0, 'usr_dan', ROLE.ba, MID],
  [0, 'usr_femi', ROLE.coord, CLOSE],

  [1, 'usr_ana', ROLE.tech, OPEN],
  [1, 'usr_ben', ROLE.tech, MID],
  [1, 'usr_eve', ROLE.ba, MID],
  [1, 'usr_grace', ROLE.coord, CLOSE],

  [2, 'usr_chloe', ROLE.tech, OPEN],
  [2, 'usr_eve', ROLE.ba, MID],
  [2, 'usr_marcus', ROLE.coord, CLOSE],

  [3, 'usr_chloe', ROLE.tech, OPEN],
  [3, 'usr_dan', ROLE.ba, MID],
  [3, 'usr_femi', ROLE.coord, CLOSE],

  [4, 'usr_priya', ROLE.manager, OPEN],
  [4, 'usr_ana', ROLE.tech, MID],
  [4, 'usr_ben', ROLE.tech, CLOSE],
  [4, 'usr_dan', ROLE.ba, MID],
  [4, 'usr_femi', ROLE.coord, CLOSE],

  [5, 'usr_priya', ROLE.manager, OPEN],
  [5, 'usr_chloe', ROLE.tech, OPEN],
  [5, 'usr_ana', ROLE.tech, MID],
  [5, 'usr_dan', ROLE.ba, MID],
  [5, 'usr_grace', ROLE.coord, CLOSE],

  [6, 'usr_ben', ROLE.tech, DAY],
  [6, 'usr_grace', ROLE.coord, MID],
]

interface SeedUser {
  id: ID
  name: string
  email: string
  roleIds: ID[]
  primaryRoleId: ID
  maxWeeklyHours: number
}

const SEED_USERS: SeedUser[] = [
  {
    id: 'usr_priya',
    name: 'Priya Raman',
    email: 'priya@kingscross.venue',
    roleIds: [ROLE.manager, ROLE.ba],
    primaryRoleId: ROLE.manager,
    maxWeeklyHours: 40,
  },
  {
    id: 'usr_marcus',
    name: 'Marcus Webb',
    email: 'marcus@kingscross.venue',
    roleIds: [ROLE.manager, ROLE.coord],
    primaryRoleId: ROLE.manager,
    maxWeeklyHours: 40,
  },
  {
    id: 'usr_ana',
    name: 'Ana Silva',
    email: 'ana@kingscross.venue',
    roleIds: [ROLE.tech],
    primaryRoleId: ROLE.tech,
    maxWeeklyHours: 40,
  },
  {
    id: 'usr_ben',
    name: 'Ben Hall',
    email: 'ben@kingscross.venue',
    roleIds: [ROLE.tech],
    primaryRoleId: ROLE.tech,
    maxWeeklyHours: 25,
  },
  {
    id: 'usr_chloe',
    name: 'Chloe Okafor',
    email: 'chloe@kingscross.venue',
    roleIds: [ROLE.tech, ROLE.ba],
    primaryRoleId: ROLE.tech,
    // Deliberate headroom: she is the one person who can legitimately fill the short
    // Friday, so the shortfall is fixable without first editing somebody's cap.
    maxWeeklyHours: 40,
  },
  {
    id: 'usr_dan',
    name: 'Dan Fischer',
    email: 'dan@kingscross.venue',
    roleIds: [ROLE.ba],
    primaryRoleId: ROLE.ba,
    maxWeeklyHours: 40,
  },
  {
    id: 'usr_eve',
    name: 'Eve Novak',
    email: 'eve@kingscross.venue',
    roleIds: [ROLE.ba],
    primaryRoleId: ROLE.ba,
    maxWeeklyHours: 20,
  },
  {
    id: 'usr_femi',
    name: 'Femi Adeyemi',
    email: 'femi@kingscross.venue',
    roleIds: [ROLE.coord],
    primaryRoleId: ROLE.coord,
    maxWeeklyHours: 30,
  },
  {
    id: 'usr_grace',
    name: 'Grace Lin',
    email: 'grace@kingscross.venue',
    roleIds: [ROLE.coord, ROLE.ba],
    primaryRoleId: ROLE.coord,
    maxWeeklyHours: 30,
  },
]

const CHECKLIST_TEMPLATES: Omit<ChecklistTemplate, 'orgId'>[] = [
  {
    id: 'clt_opening',
    name: 'Opening',
    slot: 'opening',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    active: true,
    order: 0,
    items: [
      { id: 'itm_open_1', label: 'Disarm alarm and unlock the front doors', order: 0 },
      {
        id: 'itm_open_2',
        label: 'Power up the gadget racks and confirm the network is healthy',
        description: 'Every rack LED green before the first booking.',
        requiredRoleId: ROLE.tech,
        order: 1,
      },
      { id: 'itm_open_3', label: 'Count the float and open the tills', order: 2 },
      { id: 'itm_open_4', label: 'Walk the floor — lights, screens, signage', order: 3 },
    ],
  },
  {
    id: 'clt_midday',
    name: 'Mid-day checks',
    slot: 'anytime',
    weekdays: [1, 2, 3, 4, 5],
    active: true,
    order: 1,
    items: [
      { id: 'itm_mid_1', label: 'Restock consumables in both briefing rooms', order: 0 },
      { id: 'itm_mid_2', label: 'Log any gadget faults from the morning sessions', order: 1 },
    ],
  },
  {
    id: 'clt_closing',
    name: 'Closing',
    slot: 'closing',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    active: true,
    order: 2,
    items: [
      { id: 'itm_close_1', label: 'Cash drawer count and drop', order: 0 },
      {
        id: 'itm_close_2',
        label: 'Power down and lock the server cabinet',
        requiredRoleId: ROLE.tech,
        order: 1,
      },
      { id: 'itm_close_3', label: 'Sweep the rooms for lost property', order: 2 },
      { id: 'itm_close_4', label: 'Set the alarm and lock up', order: 3 },
    ],
  },
]

export function buildSeed(today: DateKey = todayKey()): Database {
  const db = emptyDatabase()
  const now = new Date()
  const iso = (minutesAgo = 0) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()

  const thisWeek = startOfWeekKey(today, WEEK_STARTS_ON)
  const lastWeek = addDays(thisWeek, -7)
  const nextWeek = addDays(thisWeek, 7)

  db.orgs.push({
    id: ORG_ID,
    name: 'Kings Cross Venue',
    timezone: 'Europe/London',
    weekStartsOn: WEEK_STARTS_ON,
    defaultMaxWeeklyHours: 40,
    createdAt: iso(60 * 24 * 90),
  })

  const roles: Role[] = [
    { id: ROLE.manager, label: 'Manager', swatch: 'rose', isManagerial: true, order: 0 },
    { id: ROLE.tech, label: 'Tech Support', swatch: 'cyan', isManagerial: false, order: 1 },
    { id: ROLE.ba, label: 'BA', swatch: 'violet', isManagerial: false, order: 2 },
    { id: ROLE.coord, label: 'Event Coordinator', swatch: 'amber', isManagerial: false, order: 3 },
  ].map((role) => ({ ...role, orgId: ORG_ID }) as Role)
  db.roles.push(...roles)

  db.users.push(
    ...SEED_USERS.map(
      (seed): User => ({
        ...seed,
        orgId: ORG_ID,
        status: 'active',
        createdAt: iso(60 * 24 * 80),
      }),
    ),
  )

  db.shiftTemplates.push(
    { id: 'tpl_open', orgId: ORG_ID, label: 'Open', start: OPEN[0], end: OPEN[1], order: 0 },
    { id: 'tpl_mid', orgId: ORG_ID, label: 'Mid', start: MID[0], end: MID[1], order: 1 },
    { id: 'tpl_close', orgId: ORG_ID, label: 'Close', start: CLOSE[0], end: CLOSE[1], order: 2 },
    { id: 'tpl_day', orgId: ORG_ID, label: 'Day', start: DAY[0], end: DAY[1], order: 3 },
  )

  db.staffingRules.push(
    ...weekdayRules([
      [1, 3, { [ROLE.tech]: 1, [ROLE.ba]: 1, [ROLE.coord]: 1 }],
      [2, 3, { [ROLE.tech]: 1, [ROLE.ba]: 1, [ROLE.coord]: 1 }],
      [3, 3, { [ROLE.tech]: 1, [ROLE.ba]: 1, [ROLE.coord]: 1 }],
      [4, 3, { [ROLE.tech]: 1, [ROLE.ba]: 1, [ROLE.coord]: 1 }],
      [5, 5, { [ROLE.tech]: 2, [ROLE.ba]: 1, [ROLE.coord]: 1, [ROLE.manager]: 1 }],
      [6, 5, { [ROLE.tech]: 2, [ROLE.ba]: 1, [ROLE.coord]: 1, [ROLE.manager]: 1 }],
      [0, 2, { [ROLE.tech]: 1, [ROLE.coord]: 1 }],
    ]),
  )

  let sequence = 0
  const makeAssignments = (weekStart: DateKey, slots: Slot[]): Assignment[] =>
    slots.map(([offset, userId, roleId, [start, end]]) => ({
      id: `asg_${String(++sequence).padStart(3, '0')}`,
      orgId: ORG_ID,
      date: addDays(weekStart, offset),
      userId,
      roleId,
      start,
      end,
      createdByUserId: 'usr_priya',
      createdAt: iso(60 * 24 * 14),
    }))

  db.assignments.push(
    ...makeAssignments(lastWeek, STANDARD_WEEK),
    ...makeAssignments(thisWeek, STANDARD_WEEK),
    ...makeAssignments(nextWeek, NEXT_WEEK),
  )

  const nextWeekAssignment = (offset: number, userId: ID) => {
    const date = addDays(nextWeek, offset)
    const found = db.assignments.find((a) => a.date === date && a.userId === userId)
    if (!found) throw new Error(`Seed is inconsistent: no ${userId} assignment on ${date}`)
    return found
  }

  db.availability.push(
    ...([
      { id: 'avl_1', userId: 'usr_femi', scope: 'weekday', weekday: 0, allDay: true, reason: 'Sundays off' },
      { id: 'avl_2', userId: 'usr_ana', scope: 'date', date: addDays(nextWeek, 2), allDay: true, reason: 'Away' },
      { id: 'avl_3', userId: 'usr_dan', scope: 'date', date: addDays(nextWeek, 6), allDay: true },
      { id: 'avl_4', userId: 'usr_eve', scope: 'date', date: addDays(nextWeek, 3), allDay: true, reason: 'Studying' },
      {
        id: 'avl_5',
        userId: 'usr_chloe',
        scope: 'date',
        date: addDays(nextWeek, 4),
        allDay: false,
        start: '06:00',
        end: '12:00',
        reason: 'School run',
      },
    ] satisfies Omit<Availability, 'orgId' | 'createdAt'>[]).map((entry) => ({
      ...entry,
      orgId: ORG_ID,
      createdAt: iso(60 * 24 * 5),
    })),
  )

  const anaTuesday = nextWeekAssignment(1, 'usr_ana')
  const chloeThursday = nextWeekAssignment(3, 'usr_chloe')
  db.swaps.push({
    id: 'swp_seed',
    orgId: ORG_ID,
    fromUserId: 'usr_ana',
    fromAssignmentId: anaTuesday.id,
    toUserId: 'usr_chloe',
    toAssignmentId: chloeThursday.id,
    message: 'Got a family thing on the Tuesday — any chance you can take it?',
    status: 'pending',
    createdAt: iso(180),
  })

  const eveWednesday = nextWeekAssignment(2, 'usr_eve')
  db.coverRequests.push({
    id: 'cvr_seed',
    orgId: ORG_ID,
    assignmentId: eveWednesday.id,
    requestedByUserId: 'usr_eve',
    reason: 'Hospital appointment I can’t move, and nobody can swap it',
    status: 'open',
    createdAt: iso(95),
  })

  db.checklistTemplates.push(
    ...CHECKLIST_TEMPLATES.map((template) => ({ ...template, orgId: ORG_ID })),
  )
  db.checklists.push(...seedChecklistHistory(db, today, iso))

  db.invites.push({
    id: 'inv_seed',
    orgId: ORG_ID,
    email: 'harry.baptiste@kingscross.venue',
    name: 'Harry Baptiste',
    roleIds: [ROLE.tech],
    primaryRoleId: ROLE.tech,
    maxWeeklyHours: 30,
    token: 'welcome-harry-9f2ka',
    status: 'pending',
    invitedByUserId: 'usr_priya',
    createdAt: iso(60 * 26),
    expiresAt: new Date(now.getTime() + 12 * 86_400_000).toISOString(),
  })

  db.outbox.push({
    id: 'eml_seed',
    orgId: ORG_ID,
    to: 'harry.baptiste@kingscross.venue',
    subject: 'Priya Raman invited you to Kings Cross Venue',
    body: 'You have been invited to join Kings Cross Venue as Tech Support. Open the link to set up your account.',
    link: '/accept-invite/welcome-harry-9f2ka',
    createdAt: iso(60 * 26),
  })

  db.notifications.push(...seedNotifications(db, thisWeek, iso))

  return db
}

function weekdayRules(
  rows: [Weekday, number, Record<ID, number>][],
): StaffingRule[] {
  return rows.map(([weekday, minTotal, minByRole]) => ({
    id: `rule_wd_${weekday}`,
    orgId: ORG_ID,
    scope: 'weekday',
    weekday,
    minTotal,
    minByRole,
  }))
}

/**
 * History for the two days before today, built from whoever the generated roster actually
 * put on shift, so the attribution always names someone who was really there. The most
 * recent closing list is left part-done on purpose.
 */
function seedChecklistHistory(
  db: Database,
  today: DateKey,
  iso: (minutesAgo?: number) => string,
): ChecklistInstance[] {
  const instances: ChecklistInstance[] = []

  for (const [index, date] of [addDays(today, -2), addDays(today, -1)].entries()) {
    const roster = deriveRoster(db.assignments.filter((a) => a.date === date))
    if (!roster.opener || !roster.closer) continue

    const weekday = new Date(`${date}T00:00:00`).getDay() as Weekday
    const isMostRecent = index === 1

    for (const template of db.checklistTemplates) {
      if (!template.weekdays.includes(weekday)) continue

      const owner = template.slot === 'closing' ? roster.closer : roster.opener
      instances.push({
        id: `cli_${date}_${template.id}`,
        orgId: ORG_ID,
        templateId: template.id,
        date,
        slot: template.slot,
        name: template.name,
        createdAt: iso(60 * 24 * (2 - index)),
        items: template.items.map((item, itemIndex) => {
          const leaveOpen = isMostRecent && template.slot === 'closing' && itemIndex === 3
          if (leaveOpen) {
            return { itemId: item.id, label: item.label, requiredRoleId: item.requiredRoleId, order: item.order, status: 'todo' as const }
          }
          return {
            itemId: item.id,
            label: item.label,
            requiredRoleId: item.requiredRoleId,
            order: item.order,
            status: 'done' as const,
            completedByUserId: owner.userId,
            completedAt: iso(60 * 24 * (2 - index) - itemIndex * 7),
            updatedByUserId: owner.userId,
            note:
              isMostRecent && template.slot === 'closing' && itemIndex === 0
                ? '£40 float short — flagged to Priya, CCTV pulled'
                : undefined,
          }
        }),
      })
    }
  }

  return instances
}

function seedNotifications(
  db: Database,
  thisWeek: DateKey,
  iso: (minutesAgo?: number) => string,
): Notification[] {
  const managers = db.users
    .filter((user) => user.roleIds.includes(ROLE.manager))
    .map((user) => user.id)
  const friday = addDays(thisWeek, 4)

  const notifications: Notification[] = [
    {
      id: 'ntf_swap',
      orgId: ORG_ID,
      userId: 'usr_chloe',
      type: 'swap_requested',
      title: 'Ana Silva wants to swap shifts',
      body: 'Her Tuesday 08:30–17:00 for your Thursday 08:30–17:00.',
      data: { swapId: 'swp_seed' },
      ctas: [
        { label: 'Accept', action: 'swap:accept', variant: 'primary' },
        { label: 'Decline', action: 'swap:decline' },
      ],
      priority: 'normal',
      createdAt: iso(180),
    },
    {
      id: 'ntf_invite',
      orgId: ORG_ID,
      userId: 'usr_priya',
      type: 'invite_accepted',
      title: 'Grace Lin joined the team',
      data: { memberId: 'usr_grace' },
      ctas: [{ label: 'View profile', href: '/app/team/usr_grace' }],
      priority: 'normal',
      readAt: iso(60 * 24 * 6),
      createdAt: iso(60 * 24 * 7),
    },
  ]

  for (const [index, managerId] of managers.entries()) {
    notifications.push({
      id: `ntf_cover_${index}`,
      orgId: ORG_ID,
      userId: managerId,
      type: 'cover_requested',
      title: 'Eve Novak needs cover',
      body: 'Next Wednesday 10:00–18:30 — “Hospital appointment I can’t move, and nobody can swap it”',
      data: { coverId: 'cvr_seed' },
      ctas: [{ label: 'Resolve', action: 'cover:resolve', variant: 'primary' }],
      priority: 'high',
      createdAt: iso(95),
    })
    notifications.push({
      id: `ntf_short_${index}`,
      orgId: ORG_ID,
      userId: managerId,
      type: 'coverage_shortfall',
      title: 'Friday is understaffed',
      body: '1 short of 2 Tech Support',
      data: { date: friday },
      ctas: [{ label: 'Fix the day', href: `/app/schedule/${friday}`, variant: 'primary' }],
      priority: 'high',
      createdAt: iso(240),
    })
  }

  return notifications
}
