import type { DeliveryStatus } from '@/types'

/** Canonical Keri delivery steps (after payment confirm). Happy path only. */
export const DELIVERY_FLOW: DeliveryStatus[] = [
  'packing',
  'ready_for_keri',
  'out_for_delivery',
  'delivered',
]

const TERMINAL_STATUSES: DeliveryStatus[] = ['cancelled', 'returned']

const ADVANCE_LABELS: Partial<Record<DeliveryStatus, string>> = {
  packing: 'Mark ready for Keri',
  ready_for_keri: 'Mark out for delivery (Keri)',
  out_for_delivery: 'Mark delivered',
}

/**
 * Normalize persisted / legacy delivery status.
 * Older versions used `awaiting_pickup` (= packing).
 */
export function normalizeDeliveryStatus(
  status: string | undefined | null,
): DeliveryStatus {
  if (!status || status === 'awaiting_pickup') return 'packing'
  if (
    status === 'packing' ||
    status === 'ready_for_keri' ||
    status === 'out_for_delivery' ||
    status === 'delivered' ||
    status === 'cancelled' ||
    status === 'returned'
  ) {
    return status
  }
  return 'packing'
}

export function isTerminalDeliveryStatus(status: DeliveryStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

export function nextDeliveryActionLabel(status: DeliveryStatus): string | null {
  if (isTerminalDeliveryStatus(status) || status === 'delivered') return null
  return ADVANCE_LABELS[status] ?? null
}

/** Random 5-digit PIN (10000–99999) for vendor ↔ rider pickup verification. */
export function generatePickupCode(): string {
  return String(Math.floor(10000 + Math.random() * 90000))
}

/** Text for the Keri rider remarks field. */
export function formatKeriRiderRemarks(pickupCode: string): string {
  return `Pickup PIN ${pickupCode} — verify with vendor before taking the order.`
}
