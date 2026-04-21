import { describe, expect, it } from 'vitest';

import {
  applyRecorderEvent,
  createRecorderState,
} from '../../../src/recorder/recorder-state.js';

describe('recorder state', () => {
  it('walks a complete happy-path session', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, {
      type: 'page:enter',
      pageId: 'intro',
      index: 0,
    });
    state = applyRecorderEvent(state, {
      type: 'page:leave',
      pageId: 'intro',
      index: 0,
    });
    state = applyRecorderEvent(state, { type: 'export:end' });

    expect(state.status).toBe('session-ending');
    expect(state.segments).toEqual([{ pageId: 'intro', index: 0 }]);
  });

  it('rejects a mismatched page leave event', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, {
      type: 'page:enter',
      pageId: 'intro',
      index: 0,
    });

    expect(() =>
      applyRecorderEvent(state, {
        type: 'page:leave',
        pageId: 'outro',
        index: 1,
      }),
    ).toThrow('Active segment does not match page:leave event');
  });

  it('rejects export:end while a page segment is still active', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, {
      type: 'page:enter',
      pageId: 'intro',
      index: 0,
    });

    expect(() => applyRecorderEvent(state, { type: 'export:end' })).toThrow(
      'Cannot end export while a page segment is active',
    );
  });
});
