import type { ExportBridgeEvent } from '../types/export-events.js';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function normalizeBridgeEvent(input: unknown): ExportBridgeEvent {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid export event');
  }

  const event = input as Record<string, unknown>;

  if (event.type === 'export:start' || event.type === 'export:end') {
    return { type: event.type };
  }

  if (
    (event.type === 'page:enter' || event.type === 'page:leave') &&
    isNonEmptyString(event.pageId) &&
    isValidIndex(event.index)
  ) {
    return {
      type: event.type,
      pageId: event.pageId,
      index: event.index,
    };
  }

  throw new Error('Invalid page lifecycle event');
}
