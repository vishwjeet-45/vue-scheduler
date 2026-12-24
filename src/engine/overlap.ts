import { getEventResourceIds } from '../utils/event'
import type { EventInstance } from './normalize'

export interface OverlapOptions {
  /** `interactions.preventOverlap`: no two events may overlap. */
  preventAll: boolean
}

function sharesResource(a: EventInstance, b: EventInstance): boolean {
  const ra = getEventResourceIds(a.event)
  const rb = getEventResourceIds(b.event)
  // Events without a resource live on the shared calendar and collide with everything.
  if (!ra.length || !rb.length) return true
  return ra.some((id) => rb.includes(id))
}

/**
 * First instance that `candidate` may not overlap, or `null`.
 *
 * Two events conflict when their time ranges intersect, they share a resource
 * (or either has none), and overlapping is disallowed — globally, or by
 * `overlap: false` on either event. Background events only block when they
 * set `overlap: false` themselves. Occurrences of the candidate's own event
 * (same id) are ignored.
 */
export function findOverlap(
  candidate: EventInstance,
  others: readonly EventInstance[],
  o: OverlapOptions,
): EventInstance | null {
  const candidateForbids = candidate.event.overlap === false
  for (const other of others) {
    if (other.event.id === candidate.event.id) continue
    if (other.event.display === 'none') continue
    const background = other.event.display === 'background'
    const forbidden =
      other.event.overlap === false || (!background && (o.preventAll || candidateForbids))
    if (!forbidden) continue
    if (!(candidate.start < other.end && other.start < candidate.end)) continue
    if (!sharesResource(candidate, other)) continue
    return other
  }
  return null
}
