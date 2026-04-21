import type { SegmentDescriptor } from '../shared/segment.js';
import type {
  ExportBridgeEvent,
  PageEnterEvent,
} from '../types/export-events.js';

export type { SegmentDescriptor };

export type RecorderStatus =
  | 'idle'
  | 'session-started'
  | 'recording-page'
  | 'session-ending'
  | 'completed'
  | 'failed';

export type RecorderState = {
  status: RecorderStatus;
  activeSegment: SegmentDescriptor | null;
  segments: SegmentDescriptor[];
};

export function createRecorderState(): RecorderState {
  return {
    status: 'idle',
    activeSegment: null,
    segments: [],
  };
}

function toSegment(event: PageEnterEvent): SegmentDescriptor {
  return {
    pageId: event.pageId,
    index: event.index,
  };
}

export function applyRecorderEvent(
  state: RecorderState,
  event: ExportBridgeEvent,
): RecorderState {
  if (event.type === 'export:start') {
    if (state.status !== 'idle') {
      throw new Error('Export has already started');
    }

    return {
      ...state,
      status: 'session-started',
    };
  }

  if (event.type === 'page:enter') {
    if (state.status !== 'session-started') {
      throw new Error('Cannot enter a page before export starts');
    }

    if (state.activeSegment) {
      throw new Error('Cannot enter a new page while another page is active');
    }

    return {
      ...state,
      status: 'recording-page',
      activeSegment: toSegment(event),
    };
  }

  if (event.type === 'page:leave') {
    if (
      !state.activeSegment ||
      state.activeSegment.pageId !== event.pageId ||
      state.activeSegment.index !== event.index
    ) {
      throw new Error('Active segment does not match page:leave event');
    }

    return {
      ...state,
      status: 'session-started',
      activeSegment: null,
      segments: [...state.segments, state.activeSegment],
    };
  }

  if (event.type === 'export:end') {
    if (state.activeSegment) {
      throw new Error('Cannot end export while a page segment is active');
    }

    if (state.status !== 'session-started') {
      throw new Error('Cannot end export before it starts');
    }

    return {
      ...state,
      status: 'session-ending',
    };
  }

  return state;
}
