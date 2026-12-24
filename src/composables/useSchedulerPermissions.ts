import type { SchedulerAction, SchedulerEvent, SchedulerPermissionMap } from '../types/events'
import type { SchedulerInteractionsConfig, SchedulerPermissionResolver } from '../types/scheduler'

export interface PermissionOptions {
  permissions: () => Partial<SchedulerPermissionMap>
  interactions: () => SchedulerInteractionsConfig
  resolver: () => SchedulerPermissionResolver | undefined
  /** Global `editable` / `selectable` props. */
  editable: () => boolean | undefined
  selectable: () => boolean | undefined
}

const EDIT_ACTIONS: ReadonlySet<SchedulerAction> = new Set(['update', 'drag', 'resize'])

/** Interaction switch that also gates each action. */
function interactionAllows(action: SchedulerAction, i: SchedulerInteractionsConfig): boolean {
  switch (action) {
    case 'create':
      return i.create
    case 'update':
      return i.edit
    case 'delete':
      return i.delete
    case 'duplicate':
      return i.duplicate && i.create
    case 'drag':
      return i.dragAndDrop
    case 'resize':
      return i.resize
    case 'select':
      return i.selectRange
    default:
      return true
  }
}

/**
 * Resolve whether an action is allowed, globally or for one event.
 *
 * Order: global denial (props/config/interactions) always wins → custom
 * resolver → per-event flags (`permissions`, `editable`, `extendedProps.canEdit`
 * / `canDelete` / `canDrag` / `canResize`) → allowed.
 *
 * This only controls the UI. The backend must still authorise every request.
 */
export function createPermissionChecker(o: PermissionOptions) {
  return function can(action: SchedulerAction, event?: SchedulerEvent): boolean {
    const global = o.permissions()
    if (global[action] === false) return false
    if (EDIT_ACTIONS.has(action) && (global.update === false || o.editable() === false))
      return false
    if (action === 'select' && o.selectable() === false) return false
    if (!interactionAllows(action, o.interactions())) return false

    const resolved = o.resolver()?.(action, event)
    if (resolved !== undefined) return resolved
    if (!event) return true

    if (event.permissions?.[action] === false) return false
    if (EDIT_ACTIONS.has(action) && event.permissions?.update === false) return false
    const meta = event.extendedProps ?? {}
    if (EDIT_ACTIONS.has(action) && (event.editable === false || meta.canEdit === false))
      return false
    if (action === 'drag' && (event.startEditable === false || meta.canDrag === false)) return false
    if (action === 'resize' && (event.durationEditable === false || meta.canResize === false))
      return false
    if (action === 'delete' && meta.canDelete === false) return false
    if (action === 'duplicate' && meta.canDuplicate === false) return false
    if (action === 'view' && meta.canView === false) return false
    return true
  }
}

export type SchedulerCan = ReturnType<typeof createPermissionChecker>

/** Composable form, for building custom UIs with the same rules. */
export function useSchedulerPermissions(o: PermissionOptions) {
  return { can: createPermissionChecker(o) }
}
