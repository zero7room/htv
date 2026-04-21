export type SegmentDescriptor = {
  pageId: string;
  index: number;
};

function sanitizePageId(pageId: string): string {
  return pageId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildSegmentBaseName(segment: SegmentDescriptor): string {
  const index = String(segment.index).padStart(4, '0');
  const pageId = sanitizePageId(segment.pageId);

  return `page-${index}-${pageId}`;
}
