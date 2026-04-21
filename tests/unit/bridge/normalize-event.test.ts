import { describe, expect, it } from 'vitest';

import { normalizeBridgeEvent } from '../../../src/bridge/normalize-event.js';

describe('normalizeBridgeEvent', () => {
  it('accepts page lifecycle events with pageId and index', () => {
    expect(
      normalizeBridgeEvent({
        type: 'page:enter',
        pageId: 'intro',
        index: 0,
      }),
    ).toEqual({
      type: 'page:enter',
      pageId: 'intro',
      index: 0,
    });
  });

  it('accepts top-level export lifecycle events', () => {
    expect(normalizeBridgeEvent({ type: 'export:start' })).toEqual({
      type: 'export:start',
    });
  });

  it('rejects malformed page lifecycle events', () => {
    expect(() =>
      normalizeBridgeEvent({
        type: 'page:leave',
        pageId: '',
        index: -1,
      }),
    ).toThrow('Invalid page lifecycle event');
  });
});
