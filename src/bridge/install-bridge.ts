import type { Page } from 'playwright';

import type { ExportBridgeEvent } from '../types/export-events.js';
import { normalizeBridgeEvent } from './normalize-event.js';

type EventCallback = (event: ExportBridgeEvent) => void | Promise<void>;

export async function installBridge(
  page: Page,
  onEvent: EventCallback,
): Promise<void> {
  await page.exposeFunction('__codexOnExportEvent', async (input: unknown) => {
    await onEvent(normalizeBridgeEvent(input));
  });

  await page.addInitScript(() => {
    const scope = window as typeof window & {
      __codexOnExportEvent?: (event: unknown) => Promise<void>;
      __EXPORT_RECORDER__?: { emit: (event: unknown) => Promise<void> };
    };

    scope.__EXPORT_RECORDER__ = {
      async emit(event: unknown) {
        await scope.__codexOnExportEvent?.(event);
      },
    };
  });
}
