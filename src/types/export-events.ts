export type ExportStartEvent = {
  type: 'export:start';
};

export type ExportEndEvent = {
  type: 'export:end';
};

export type PageEnterEvent = {
  type: 'page:enter';
  pageId: string;
  index: number;
};

export type PageLeaveEvent = {
  type: 'page:leave';
  pageId: string;
  index: number;
};

export type ExportBridgeEvent =
  | ExportStartEvent
  | ExportEndEvent
  | PageEnterEvent
  | PageLeaveEvent;
