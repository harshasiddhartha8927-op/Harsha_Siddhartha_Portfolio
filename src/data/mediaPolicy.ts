export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 16_000_000;
export const IMAGE_DATA = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
export const IMAGE_FIELDS = ['avatarUrl', 'thumbnailUrl', 'col1Img1', 'col1Img2', 'col2Img'] as const;

export function safeLink(value: unknown, anchor = false): string {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(value)) return '';
  if (anchor && /^#[\w-]*$/.test(value)) return value;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? value : '';
  } catch { return ''; }
}

export function safeMedia(value: unknown, image = true): string {
  if (typeof value !== 'string' || !value) return '';
  if (image && value.length <= Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64 && IMAGE_DATA.test(value)) return value;
  if (/^\/(?!\/)[\w./%-]+$/.test(value) && !/%(?:2f|5c|00)/i.test(value)) return value;
  const link = safeLink(value);
  return link.startsWith('https://') ? link : '';
}
