import { asc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { students } from '@/lib/db/schema'
import { RollCall } from '@/components/roll-call'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const rows = await db
    .select({ name: students.name, weight: students.weight })
    .from(students)
    .orderBy(asc(students.sortOrder), asc(students.id))

  const names = rows.filter(({ weight }) => Number.isFinite(weight) && weight > 0).map(({ name }) => name)
  return <RollCall names={names} hasStudents={rows.length > 0} />
}
