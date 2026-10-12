export const DELIVERY_STATUSES = [
  'pending',
  'processing',
  'queued',
  'provider_accepted',
  'failed',
  'exhausted',
  'cancelled',
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const TERMINAL_DELIVERY_STATUSES: readonly DeliveryStatus[] = [
  'provider_accepted',
  'exhausted',
  'cancelled',
];

export function isTerminalDeliveryStatus(status: DeliveryStatus): boolean {
  return TERMINAL_DELIVERY_STATUSES.includes(status);
}
