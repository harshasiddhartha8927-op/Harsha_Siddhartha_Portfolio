import type { AboutInfo, ContactInfo, PortfolioData, Project, Service, Skill } from '../types/portfolio.js';
import { safeLink, safeMedia } from './mediaPolicy.js';

export const EMPTY_ABOUT: AboutInfo = {
  name: '', title: '', subtitle: '', bio: '', education: '', specialization: '', careerGoal: '', avatarUrl: '',
};
export const EMPTY_CONTACT: ContactInfo = { email: '', github: '', linkedin: '', twitter: '' };

export function emptyPortfolio(): PortfolioData {
  return { about: { ...EMPTY_ABOUT }, contact: { ...EMPTY_CONTACT }, skills: [], services: [], projects: [] };
}

function strings<T extends object>(defaults: T, value: unknown): T {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(defaults).map(key => [key, typeof source[key] === 'string' ? source[key] : ''])) as T;
}

// Missing fields stay empty; neither browser caches nor sample content seed data.
export function normalizePortfolio(value: unknown): PortfolioData {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const records = <T>(key: string): T[] => Array.isArray(source[key])
    ? source[key].filter(item => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string') as T[]
    : [];
  const data: PortfolioData = {
    about: strings(EMPTY_ABOUT, source.about), contact: strings(EMPTY_CONTACT, source.contact),
    skills: records<Skill>('skills'), services: records<Service>('services'), projects: records<Project>('projects'),
  };
  // Old records are untrusted too; remove unsafe URLs on every read, including
  // admin previews, without rewriting the stored document.
  data.about.avatarUrl = safeMedia(data.about.avatarUrl);
  for (const key of ['github', 'linkedin', 'twitter'] as const) data.contact[key] = safeLink(data.contact[key]);
  data.contact.email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact.email) && data.contact.email.length <= 254 ? data.contact.email : '';
  // Services predate publication controls. Preserve their historical public
  // status when absent; unknown explicit states are never public.
  data.services = data.services.map(service => ({ ...service, status: service.status === undefined ? 'published' : service.status }));
  data.projects = data.projects.map(project => ({ ...project,
    thumbnailUrl: safeMedia(project.thumbnailUrl), col1Img1: safeMedia(project.col1Img1),
    col1Img2: safeMedia(project.col1Img2), col2Img: safeMedia(project.col2Img), videoUrl: safeMedia(project.videoUrl, false),
    extraImages: Array.isArray(project.extraImages) ? project.extraImages.map(value => safeMedia(value)).filter(Boolean) : [],
    links: Object.fromEntries(['github', 'live', 'demo'].map(key => [key, safeLink(project.links?.[key as keyof typeof project.links], true)])),
  }));
  return data;
}

export function publicPortfolio(data: PortfolioData): PortfolioData {
  const arrays = new Set(['tags', 'extraImages', 'all', 'frontend', 'backend', 'ai', 'features']);
  const pick = <T extends object>(value: T, keys: readonly string[]): T => Object.fromEntries(keys.flatMap<[string, unknown]>(key => {
    if (!Object.hasOwn(value, key)) return [];
    const entry = value[key as keyof T];
    if (arrays.has(key)) return Array.isArray(entry) ? [[key, entry.filter(item => typeof item === 'string').slice(0, key === 'extraImages' ? 8 : 100)]] : [];
    if (key === 'featured') return typeof entry === 'boolean' ? [[key, entry]] : [];
    if (key === 'order') return typeof entry === 'number' && Number.isSafeInteger(entry) && entry >= 0 ? [[key, entry]] : [];
    return typeof entry === 'string' ? [[key, entry]] : [];
  })) as T;
  return {
    about: strings(EMPTY_ABOUT, data.about), contact: strings(EMPTY_CONTACT, data.contact),
    skills: data.skills.map(skill => pick(skill, ['id', 'name', 'category', 'level', 'featured'])),
    services: data.services.filter(service => service.status === 'published').map(service => pick(service, ['id', 'name', 'description', 'detailedDescription', 'icon', 'tags', 'order', 'status'])),
    projects: data.projects.filter(project => project.status === 'published').map(project => ({
      ...pick(project, ['id', 'name', 'category', 'shortDescription', 'detailedDescription', 'status', 'featured', 'thumbnailUrl', 'col1Img1', 'col1Img2', 'col2Img', 'extraImages', 'videoUrl', 'createdAt']),
      technologies: pick(project.technologies || {}, ['all', 'frontend', 'backend', 'ai']),
      ...(project.story ? { story: pick(project.story, ['problem', 'solution', 'features', 'role', 'challenges', 'learned', 'futureImprovements']) } : {}),
      ...(project.links ? { links: pick(project.links, ['github', 'live', 'demo']) } : {}),
    })),
  };
}
