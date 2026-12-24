import type {
  SchedulerCategoryDefinition,
  SchedulerEvent,
  SchedulerResource,
  SchedulerStatusDefinition,
} from '@vishwjeet/vue-scheduler'

/** Demo data lives in the playground only — never in the library. */

const pad = (n: number) => String(n).padStart(2, '0')
function dayOffset(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** Monday-relative date of the current week. */
function weekday(index: number, weekShift = 0): string {
  const d = new Date()
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow + index + weekShift * 7)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const at = (day: string, time: string) => `${day}T${time}:00`

export const statuses: SchedulerStatusDefinition[] = [
  { value: 'confirmed', label: 'Confirmed', color: '#3554d1' },
  { value: 'pending', label: 'Pending', color: '#f08c3a' },
  { value: 'completed', label: 'Completed', color: '#12b76a' },
  { value: 'cancelled', label: 'Cancelled', color: '#98a2b3' },
]

export const categories: SchedulerCategoryDefinition[] = [
  { value: 'meeting', label: 'Meeting', color: '#6941c6' },
  { value: 'shift', label: 'Shift', color: '#0e9384' },
  { value: 'visit', label: 'Client visit', color: '#dd2590' },
  { value: 'training', label: 'Training', color: '#ca8504' },
]

export const workers: SchedulerResource[] = [
  {
    id: 'w1',
    title: 'Aarav Sharma',
    color: '#3554d1',
    group: 'Support workers',
    businessHours: { daysOfWeek: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '16:00' },
  },
  {
    id: 'w2',
    title: 'Mia Nguyen',
    color: '#0e9384',
    group: 'Support workers',
    businessHours: { daysOfWeek: [1, 2, 3, 4], startTime: '10:00', endTime: '18:00' },
  },
  { id: 'w3', title: 'Oliver Brown', color: '#dd2590', group: 'Support workers' },
  {
    id: 'w4',
    title: 'Priya Patel',
    color: '#6941c6',
    group: 'Nurses',
    businessHours: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '07:00', endTime: '19:00' },
  },
  { id: 'w5', title: 'Liam Wilson', color: '#ca8504', group: 'Nurses', available: false },
  { id: 'w6', title: 'Zara Khan', color: '#f04438', group: 'Coordinators' },
]

export const rooms: SchedulerResource[] = [
  { id: 'r1', title: 'Board room', group: 'Level 1', color: '#3554d1' },
  { id: 'r2', title: 'Focus room A', group: 'Level 1', color: '#0e9384' },
  { id: 'r3', title: 'Focus room B', group: 'Level 1', color: '#6941c6' },
  { id: 'r4', title: 'Training hall', group: 'Level 2', color: '#ca8504' },
  { id: 'r5', title: 'Studio', group: 'Level 2', color: '#dd2590' },
]

let seq = 0
const id = () => `e${++seq}`

/** A realistic week of events around today. */
export function makeEvents(): SchedulerEvent[] {
  seq = 0
  const list: SchedulerEvent[] = [
    {
      id: id(),
      title: 'Team stand-up',
      start: at(weekday(0), '09:00'),
      end: at(weekday(0), '09:30'),
      status: 'confirmed',
      category: 'meeting',
      resourceId: 'w6',
      location: 'Board room',
    },
    {
      id: id(),
      title: 'Client visit — Rose',
      start: at(weekday(0), '10:30'),
      end: at(weekday(0), '12:00'),
      status: 'pending',
      category: 'visit',
      resourceId: 'w1',
      location: '12 Park St',
      description: 'Weekly support session.',
      extendedProps: { clientId: 'c-101', priority: 'high' },
    },
    {
      id: id(),
      title: 'Medication review',
      start: at(weekday(0), '11:00'),
      end: at(weekday(0), '12:30'),
      status: 'confirmed',
      category: 'visit',
      resourceId: 'w4',
    },
    {
      id: id(),
      title: 'Morning shift',
      start: at(weekday(1), '07:00'),
      end: at(weekday(1), '15:00'),
      status: 'confirmed',
      category: 'shift',
      resourceId: 'w2',
      icon: '🩺',
    },
    {
      id: id(),
      title: 'Design review',
      start: at(weekday(1), '13:00'),
      end: at(weekday(1), '14:30'),
      status: 'completed',
      category: 'meeting',
      resourceId: 'w6',
    },
    {
      id: id(),
      title: 'First-aid training',
      start: at(weekday(2), '09:00'),
      end: at(weekday(2), '13:00'),
      status: 'confirmed',
      category: 'training',
      resourceId: 'w3',
      location: 'Training hall',
    },
    {
      id: id(),
      title: 'Client visit — Arjun',
      start: at(weekday(2), '14:00'),
      end: at(weekday(2), '15:30'),
      status: 'pending',
      category: 'visit',
      resourceId: 'w1',
    },
    {
      id: id(),
      title: 'Client visit — Lee',
      start: at(weekday(2), '14:30'),
      end: at(weekday(2), '16:00'),
      status: 'confirmed',
      category: 'visit',
      resourceId: 'w2',
    },
    {
      id: id(),
      title: 'Planning',
      start: at(weekday(2), '15:00'),
      end: at(weekday(2), '16:00'),
      status: 'cancelled',
      category: 'meeting',
      resourceId: 'w6',
    },
    {
      id: id(),
      title: 'Night shift',
      start: at(weekday(3), '22:00'),
      end: at(weekday(4), '06:00'),
      status: 'confirmed',
      category: 'shift',
      resourceId: 'w4',
      icon: '🌙',
    },
    {
      id: id(),
      title: 'Quarterly audit',
      start: weekday(3),
      end: weekday(5),
      allDay: true,
      status: 'pending',
      category: 'meeting',
    },
    {
      id: id(),
      title: 'Community outing',
      start: at(weekday(4), '10:00'),
      end: at(weekday(4), '14:00'),
      status: 'confirmed',
      category: 'visit',
      resourceId: 'w3',
      location: 'Botanic Gardens',
    },
    {
      id: id(),
      title: 'Public holiday',
      start: weekday(6),
      allDay: true,
      status: 'completed',
      backgroundColor: '#12b76a',
    },
    {
      id: id(),
      title: 'Team lunch',
      start: at(weekday(4), '12:30'),
      end: at(weekday(4), '13:30'),
      category: 'meeting',
      resourceId: 'w6',
    },
    {
      id: id(),
      title: '1:1 with manager',
      start: at(dayOffset(0), '16:00'),
      end: at(dayOffset(0), '16:30'),
      status: 'confirmed',
      category: 'meeting',
      resourceId: 'w2',
    },
    {
      id: 'recurring-gym',
      title: 'Gym session',
      start: weekday(0),
      status: 'completed',
      category: 'training',
      recurrence: { daysOfWeek: [1, 3, 5], startTime: '06:30', endTime: '07:30' },
    },
    {
      id: id(),
      title: 'Conference',
      start: weekday(1, 1),
      end: weekday(4, 1),
      allDay: true,
      status: 'confirmed',
      category: 'training',
    },
    {
      id: id(),
      title: 'Review submissions',
      start: at(weekday(2, 1), '10:00'),
      end: at(weekday(2, 1), '11:00'),
      status: 'pending',
      category: 'meeting',
      resourceId: 'w6',
    },
    {
      id: id(),
      title: 'Last week retro',
      start: at(weekday(3, -1), '15:00'),
      end: at(weekday(3, -1), '16:00'),
      status: 'completed',
      category: 'meeting',
    },
  ]
  return list
}

/** Many events for performance testing. */
export function makeManyEvents(count: number): SchedulerEvent[] {
  const out: SchedulerEvent[] = []
  for (let i = 0; i < count; i++) {
    const day = dayOffset(Math.floor(i / 12) - 20)
    const hour = 6 + (i % 12)
    out.push({
      id: `bulk-${i}`,
      title: `Booking #${i + 1}`,
      start: at(day, `${pad(hour)}:00`),
      end: at(day, `${pad(hour + 1)}:00`),
      status: statuses[i % 4]!.value,
      resourceId: workers[i % workers.length]!.id,
    })
  }
  return out
}

export const roomEvents = (): SchedulerEvent[] => [
  {
    id: 'b1',
    title: 'Board meeting',
    start: at(dayOffset(0), '09:00'),
    end: at(dayOffset(0), '11:00'),
    resourceId: 'r1',
    status: 'confirmed',
  },
  {
    id: 'b2',
    title: 'Interview',
    start: at(dayOffset(0), '10:00'),
    end: at(dayOffset(0), '11:00'),
    resourceId: 'r2',
    status: 'pending',
  },
  {
    id: 'b3',
    title: 'Deep work',
    start: at(dayOffset(0), '13:00'),
    end: at(dayOffset(0), '17:00'),
    resourceId: 'r3',
    status: 'confirmed',
  },
  {
    id: 'b4',
    title: 'Onboarding',
    start: at(dayOffset(0), '09:30'),
    end: at(dayOffset(0), '15:30'),
    resourceId: 'r4',
    status: 'confirmed',
  },
  {
    id: 'b5',
    title: 'Podcast',
    start: at(dayOffset(0), '14:00'),
    end: at(dayOffset(0), '15:00'),
    resourceId: 'r5',
    status: 'completed',
  },
  {
    id: 'b6',
    title: 'Workshop',
    start: at(dayOffset(1), '09:00'),
    end: at(dayOffset(2), '12:00'),
    resourceId: 'r4',
    status: 'pending',
  },
  {
    id: 'b7',
    title: 'Sync',
    start: at(dayOffset(0), '10:30'),
    end: at(dayOffset(0), '11:30'),
    resourceId: 'r1',
    status: 'pending',
  },
]

/** A deterministic week of shifts and visits for every worker (except the unavailable one). */
export function workerEvents(): SchedulerEvent[] {
  const titles = [
    'Client visit',
    'Community outing',
    'Personal care',
    'Team handover',
    'Transport',
    'Home help',
    'Shopping assist',
  ]
  const st = ['confirmed', 'pending', 'completed', 'confirmed']
  const cats = ['visit', 'shift', 'visit', 'meeting']
  const out: SchedulerEvent[] = []
  let n = 0
  for (let day = 0; day < 7; day++) {
    workers.forEach((w, wi) => {
      if (w.available === false) return
      const slots =
        (day + wi) % 3 === 0
          ? [
              [8, 2],
              [13, 3],
            ]
          : (day + wi) % 3 === 1
            ? [
                [9, 1.5],
                [11, 1],
                [15, 2],
              ]
            : [[10, 4]]
      for (const [h, len] of slots) {
        const startMin = h! * 60 + ((wi * 15) % 60)
        const endMin = startMin + len! * 60
        const t = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
        out.push({
          id: `wk${++n}`,
          title: `${titles[(n + wi) % titles.length]}`,
          start: at(weekday(day), t(startMin)),
          end: at(weekday(day), t(endMin)),
          resourceId: w.id,
          status: st[n % st.length],
          category: cats[n % cats.length],
          extendedProps: { shiftNo: n },
        })
      }
    })
  }
  return out
}
