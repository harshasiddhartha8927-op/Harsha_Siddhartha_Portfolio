import { randomUUID } from 'node:crypto';
import type { PortfolioData, PortfolioMutation, PortfolioSection, Project, Service, Skill } from '../../src/types/portfolio.js';
import { IMAGE_FIELDS, safeLink, safeMedia } from '../../src/data/mediaPolicy.js';

export class PortfolioError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const FIELDS = {
  about: ['name', 'title', 'subtitle', 'bio', 'education', 'specialization', 'careerGoal', 'avatarUrl'],
  contact: ['email', 'github', 'linkedin', 'twitter'],
  skills: ['name', 'category', 'level', 'featured'],
  services: ['name', 'description', 'detailedDescription', 'icon', 'tags', 'order', 'status'],
  projects: ['name', 'category', 'shortDescription', 'detailedDescription', 'status', 'featured', 'technologies', 'story', 'links', 'thumbnailUrl', 'col1Img1', 'col1Img2', 'col2Img', 'extraImages', 'videoUrl'],
} as const;

function invalid(message: string): never { throw new PortfolioError(400, 'INVALID_DATA', message); }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Expected a JSON object.');
  return value as Record<string, unknown>;
}
function string(value: unknown, key: string, required = false): string {
  if (typeof value !== 'string' || (required && !value.trim())) invalid(`${key} must be ${required ? 'a nonempty' : 'a'} string.`);
  const max = (IMAGE_FIELDS as readonly string[]).includes(key) || key === 'extraImages' ? 2_800_000 : 20_000;
  if (value.length > max) invalid(`${key} exceeds its maximum length.`);
  return value.trim();
}
function stringList(value: unknown, key: string): string[] {
  if (!Array.isArray(value) || value.length > (key === 'extraImages' ? 8 : 100) || value.some(item => typeof item !== 'string')) invalid(`${key} must be a bounded list of strings.`);
  return value.map(item => string(item, key));
}
function nestedStrings(value: unknown, allowed: readonly string[], label: string, arrays = false) {
  const source = object(value), result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(source)) {
    if (!allowed.includes(key)) invalid(`Unsupported ${label} field: ${key}.`);
    result[key] = arrays || key === 'features' ? stringList(entry, `${label}.${key}`) : string(entry, `${label}.${key}`);
  }
  return result;
}

export function parseMutation(value: unknown): PortfolioMutation {
  const source = object(value);
  if (typeof source.section !== 'string' || !Object.hasOwn(FIELDS, source.section)) invalid('Unknown portfolio section.');
  const section = source.section as PortfolioSection;
  const action = source.action;
  const allowed = section === 'about' || section === 'contact' ? ['update']
    : section === 'skills' ? ['create', 'update', 'delete']
      : section === 'services' ? ['create', 'update', 'delete', 'toggleStatus', 'move']
        : ['create', 'update', 'delete', 'toggleStatus', 'toggleFeatured'];
  if (typeof action !== 'string' || !allowed.includes(action)) invalid('Unsupported operation for this section.');
  const mutation: PortfolioMutation = { section, action: action as PortfolioMutation['action'] };
  if (section !== 'about' && section !== 'contact' && action !== 'create') mutation.id = string(source.id, 'id', true);
  if (action === 'move') {
    if (source.direction !== 'up' && source.direction !== 'down') invalid('Invalid move direction.');
    mutation.direction = source.direction;
  }
  if (action === 'create' || action === 'update') {
    const data = object(source.data), result: Record<string, unknown> = {};
    if (!Object.keys(data).length) invalid('No changes were provided.');
    for (const [key, entry] of Object.entries(data)) {
      if (!(FIELDS[section] as readonly string[]).includes(key)) invalid(`Unsupported ${section} field: ${key}.`);
      if (key === 'featured') {
        if (typeof entry !== 'boolean') invalid('featured must be a boolean.'); result[key] = entry;
      } else if (key === 'order') {
        if (typeof entry !== 'number' || !Number.isSafeInteger(entry) || entry < 0 || entry > 10000) invalid('order must be an integer between 0 and 10000.'); result[key] = entry;
      } else if (key === 'tags' || key === 'extraImages') result[key] = stringList(entry, key);
      else if (key === 'technologies') result[key] = nestedStrings(entry, ['all', 'frontend', 'backend', 'ai'], key, true);
      else if (key === 'story') result[key] = nestedStrings(entry, ['problem', 'solution', 'features', 'role', 'challenges', 'learned', 'futureImprovements'], key);
      else if (key === 'links') result[key] = nestedStrings(entry, ['github', 'live', 'demo'], key);
      else result[key] = string(entry, key, key === 'name' && section !== 'about');
    }
    if (result.status !== undefined && result.status !== 'published' && result.status !== 'draft') invalid('Invalid publication status.');
    if (section === 'skills' && result.category !== undefined && !['Frontend', 'Backend', 'AI', 'Development'].includes(String(result.category))) invalid('Invalid skill category.');
    if (action === 'create') {
      string(result.name, 'name', true);
      if (section === 'skills') string(result.category, 'category', true);
      if (section === 'projects') { string(result.category, 'category', true); string(result.shortDescription, 'shortDescription', true); }
      if (section === 'services') string(result.description, 'description', true);
    }
    for (const key of [...IMAGE_FIELDS, 'videoUrl']) {
      if (result[key] && !safeMedia(result[key], key !== 'videoUrl')) invalid(`${key} must be an HTTPS URL, local path, or approved image upload.`);
    }
    if (Array.isArray(result.extraImages) && result.extraImages.some(value => value && !safeMedia(value))) invalid('extraImages contains an unsupported image.');
    for (const key of section === 'contact' ? ['github', 'linkedin', 'twitter'] : []) {
      if (result[key] && !safeLink(result[key])) invalid(`${key} must be an HTTP(S) URL.`);
    }
    if (section === 'projects' && result.links) {
      for (const [key, link] of Object.entries(result.links)) {
        if (link && !safeLink(link, true)) invalid(`links.${key} must be an HTTP(S) URL or a page anchor.`);
      }
    }
    if (section === 'contact' && result.email && (String(result.email).length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(result.email)))) invalid('Invalid contact email address.');
    mutation.data = result;
  }
  return mutation;
}

// Applies each command to the latest database state, never a stale browser copy.
export function applyMutation(current: PortfolioData, mutation: PortfolioMutation): PortfolioData {
  const { section, action, id } = mutation;
  const data = mutation.data as Record<string, unknown> | undefined;
  if (section === 'about') return { ...current, about: { ...current.about, ...data } };
  if (section === 'contact') return { ...current, contact: { ...current.contact, ...data } };
  const list: (Project | Service | Skill)[] = [...current[section]];
  if (action === 'create') {
    const prefix = section === 'projects' ? 'proj' : section === 'skills' ? 'sk' : 'srv';
    const entry = { ...data, id: `${prefix}-${randomUUID()}` };
    if (section === 'projects') list.unshift({ status: 'draft', featured: false, technologies: {}, thumbnailUrl: '', col1Img1: '', col1Img2: '', col2Img: '', ...entry, createdAt: new Date().toISOString().slice(0, 10) } as Project);
    else if (section === 'services') list.push({ status: 'published', ...entry, order: list.length + 1 } as Service);
    else list.push(entry as unknown as Skill);
  } else {
    const index = list.findIndex(entry => entry.id === id);
    if (index < 0) throw new PortfolioError(404, 'NOT_FOUND', 'This item no longer exists. Refresh and try again.');
    if (action === 'delete') list.splice(index, 1);
    else if (action === 'update') {
      const item = list[index];
      list[index] = { ...item, ...data, id: item.id,
        ...(section === 'projects' ? { createdAt: (item as Project).createdAt } : {}),
      } as typeof item;
    } else if (action === 'toggleStatus') {
      const item = list[index] as Project | Service;
      list[index] = { ...item, status: item.status === 'draft' ? 'published' : 'draft' };
    } else if (action === 'toggleFeatured') {
      const item = list[index] as Project; list[index] = { ...item, featured: !item.featured };
    } else if (action === 'move') {
      const target = index + (mutation.direction === 'up' ? -1 : 1);
      if (target >= 0 && target < list.length) [list[index], list[target]] = [list[target], list[index]];
      return { ...current, services: (list as Service[]).map((item, position) => ({ ...item, order: position + 1 })) };
    }
  }
  return { ...current, [section]: list } as PortfolioData;
}
