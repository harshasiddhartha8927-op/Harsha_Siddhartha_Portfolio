import sharp from 'sharp';
import type { PortfolioMutation } from '../../src/types/portfolio.js';
import { IMAGE_DATA, IMAGE_FIELDS, MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from '../../src/data/mediaPolicy.js';
import { PortfolioError } from './_portfolioMutations.js';

export async function sanitizeImage(value: string): Promise<string> {
  if (!value.startsWith('data:')) return value;
  const match = IMAGE_DATA.exec(value);
  if (!match) throw new PortfolioError(400, 'INVALID_IMAGE', 'Use a PNG, JPEG or WebP image.');
  const input = Buffer.from(match[2], 'base64');
  if (input.length > MAX_IMAGE_BYTES) throw new PortfolioError(413, 'IMAGE_TOO_LARGE', 'Images must be 2 MiB or smaller.');
  if (input.toString('base64') !== match[2]) throw new PortfolioError(400, 'INVALID_IMAGE', 'The image encoding is invalid.');
  try {
    const image = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: 'warning', animated: false });
    const metadata = await image.metadata();
    const expected = match[1] === 'jpeg' ? 'jpeg' : match[1];
    if (metadata.format !== expected || !metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192 || (metadata.pages || 1) > 1) throw new Error();
    // Decode pixels and emit a new static WebP, stripping metadata and trailing
    // payloads. The result stays non-executable data in MongoDB, never a file.
    const output = await image.rotate().webp({ quality: 85 }).toBuffer();
    if (output.length > MAX_IMAGE_BYTES) throw new Error();
    return `data:image/webp;base64,${output.toString('base64')}`;
  } catch { throw new PortfolioError(400, 'INVALID_IMAGE', 'The image is invalid, animated, or exceeds the supported dimensions.'); }
}

export async function sanitizeMutationMedia(mutation: PortfolioMutation): Promise<PortfolioMutation> {
  if (!mutation.data) return mutation;
  const data = { ...mutation.data as Record<string, unknown> };
  for (const key of IMAGE_FIELDS) if (typeof data[key] === 'string') data[key] = await sanitizeImage(data[key]);
  if (Array.isArray(data.extraImages)) {
    const images: string[] = [];
    for (const value of data.extraImages as string[]) images.push(await sanitizeImage(value));
    data.extraImages = images;
  }
  return { ...mutation, data };
}
