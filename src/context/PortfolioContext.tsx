import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { AboutInfo, ContactInfo, PortfolioData, PortfolioMutation, PortfolioSnapshot, Project, Service, Skill } from '../types/portfolio';
import { emptyPortfolio, normalizePortfolio, publicPortfolio } from '../data/portfolioData';

type Scope = 'public' | 'admin';
interface LoadedSnapshot extends PortfolioSnapshot { scope: Scope }
interface PortfolioContextType extends PortfolioData {
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isDataLoading: boolean;
  hasData: boolean;
  isSaving: boolean;
  dataError: string;
  saveError: string;
  login: (username?: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateAbout: (value: Partial<AboutInfo>) => Promise<boolean>;
  updateContact: (value: Partial<ContactInfo>) => Promise<boolean>;
  addSkill: (value: Omit<Skill, 'id'>) => Promise<boolean>;
  updateSkill: (id: string, value: Partial<Skill>) => Promise<boolean>;
  deleteSkill: (id: string) => Promise<boolean>;
  addService: (value: Omit<Service, 'id'>) => Promise<boolean>;
  updateService: (id: string, value: Partial<Service>) => Promise<boolean>;
  deleteService: (id: string) => Promise<boolean>;
  toggleServiceStatus: (id: string) => Promise<boolean>;
  moveServiceOrder: (id: string, direction: 'up' | 'down') => Promise<boolean>;
  addProject: (value: Omit<Project, 'id' | 'createdAt'>) => Promise<boolean>;
  updateProject: (id: string, value: Partial<Project>) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  toggleProjectStatus: (id: string) => Promise<boolean>;
  toggleProjectFeatured: (id: string) => Promise<boolean>;
  refreshPortfolioData: () => Promise<void>;
  clearSaveError: () => void;
}
const PortfolioContext = createContext<PortfolioContextType | undefined>(undefined);
const SIGNAL_KEY = 'harsha_portfolio_revision';
const CHANNEL_NAME = 'harsha_portfolio_updates';
const POLL_INTERVAL = 10000;

async function responseJson(response: Response) {
  try { return await response.json(); }
  catch { throw new Error('The server did not return valid portfolio data. Please try again.'); }
}
function snapshotFrom(body: unknown): PortfolioSnapshot {
  if (!body || typeof body !== 'object') throw new Error('The server returned an invalid portfolio response.');
  const value = body as Record<string, unknown>;
  if (value.success !== true || !value.data || typeof value.revision !== 'number') throw new Error(typeof value.error === 'string' ? value.error : 'The server could not confirm the portfolio data.');
  return { data: normalizePortfolio(value.data), revision: value.revision, updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null };
}

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const adminRoute = location.pathname.startsWith('/admin');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [loaded, setLoaded] = useState<LoadedSnapshot | null>(null);
  const loadedRef = useRef<LoadedSnapshot | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [dataError, setDataError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const requestId = useRef(0);
  const readController = useRef<AbortController | null>(null);
  const etags = useRef<Partial<Record<Scope, string>>>({});
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [sourceId] = useState(() => crypto.randomUUID());
  const scope: Scope = adminRoute && isAuthenticated ? 'admin' : 'public';
  const scopeRef = useRef(scope);
  useLayoutEffect(() => { scopeRef.current = scope; }, [scope]);
  const readyForData = !adminRoute || !isAuthLoading;

  const acceptSnapshot = useCallback((snapshot: PortfolioSnapshot, targetScope: Scope) => {
    const next = { ...snapshot, data: targetScope === 'public' ? publicPortfolio(snapshot.data) : snapshot.data, scope: targetScope };
    loadedRef.current = next;
    setLoaded(next);
    setDataError('');
  }, []);

  const load = useCallback(async (conditional = false) => {
    const targetScope = scopeRef.current;
    const current = loadedRef.current;
    const id = ++requestId.current;
    readController.current?.abort();
    const controller = new AbortController(); readController.current = controller;
    const timeout = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), 15000);
    if (!current || current.scope !== targetScope) setIsDataLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (conditional && current?.scope === targetScope && etags.current[targetScope]) headers['If-None-Match'] = etags.current[targetScope]!;
      const response = await fetch(targetScope === 'admin' ? '/api/admin/data' : '/api/portfolio', {
        cache: 'no-store', credentials: 'same-origin', headers, signal: controller.signal,
      });
      if (id !== requestId.current || targetScope !== scopeRef.current) return;
      if (response.status === 304 && current?.scope === targetScope) { setDataError(''); return; }
      const body = await responseJson(response);
      if (!response.ok) {
        if (response.status === 401 && targetScope === 'admin') setIsAuthenticated(false);
        throw new Error(body.error || 'Portfolio data could not be loaded.');
      }
      const snapshot = snapshotFrom(body);
      if (id !== requestId.current || targetScope !== scopeRef.current) return;
      const latest = loadedRef.current;
      if (latest?.scope === targetScope && latest.revision > snapshot.revision) return;
      const etag = response.headers.get('ETag');
      if (etag) etags.current[targetScope] = etag;
      acceptSnapshot(snapshot, targetScope);
    } catch (error) {
      if (id !== requestId.current || (controller.signal.aborted && controller.signal.reason?.name !== 'TimeoutError')) return;
      setDataError(error instanceof Error ? error.message : 'Portfolio data could not be loaded.');
    } finally {
      clearTimeout(timeout);
      if (id === requestId.current) setIsDataLoading(false);
    }
  }, [acceptSnapshot]);
  const refreshPortfolioData = useCallback(() => load(false), [load]);
  const cancelRead = useCallback(() => { ++requestId.current; readController.current?.abort(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/admin/session', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then(response => responseJson(response))
      .then(body => { if (!controller.signal.aborted) setIsAuthenticated(body.authenticated === true); })
      .catch(() => { if (!controller.signal.aborted) setIsAuthenticated(false); })
      .finally(() => { if (!controller.signal.aborted) setIsAuthLoading(false); });
    // Legacy cached portfolio values are intentionally never read or rewritten.
    try { localStorage.removeItem('harsha_portfolio_auth'); } catch { /* Storage can be disabled. */ }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!readyForData) return;
    // oxlint-disable-next-line react/set-state-in-effect -- Fetch the new route's server data and expose its loading state.
    void load(false);
    return cancelRead;
  }, [scope, readyForData, load, cancelRead]);

  useEffect(() => {
    const refreshVisiblePublic = () => {
      if (scopeRef.current === 'public' && document.visibilityState === 'visible' && loadedRef.current && !savingRef.current) void load(true);
    };
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME); channelRef.current = channel;
      channel.onmessage = event => { if (event.data?.source !== sourceId) refreshVisiblePublic(); };
    }
    const onStorage = (event: StorageEvent) => { if (event.key === SIGNAL_KEY) refreshVisiblePublic(); };
    const timer = setInterval(refreshVisiblePublic, POLL_INTERVAL);
    window.addEventListener('focus', refreshVisiblePublic);
    window.addEventListener('pageshow', refreshVisiblePublic);
    document.addEventListener('visibilitychange', refreshVisiblePublic);
    window.addEventListener('storage', onStorage);
    return () => {
      channel?.close(); channelRef.current = null; clearInterval(timer);
      window.removeEventListener('focus', refreshVisiblePublic); window.removeEventListener('pageshow', refreshVisiblePublic);
      document.removeEventListener('visibilitychange', refreshVisiblePublic); window.removeEventListener('storage', onStorage);
    };
  }, [sourceId, load]);

  const mutate = useCallback(async (mutation: PortfolioMutation): Promise<boolean> => {
    if (!isAuthenticated) { setSaveError('Sign in before saving portfolio changes.'); return false; }
    if (savingRef.current) return false;
    savingRef.current = true; setIsSaving(true); setSaveError('');
    ++requestId.current; readController.current?.abort();
    try {
      const response = await fetch('/api/admin/data', {
        method: mutation.action === 'delete' ? 'DELETE' : mutation.action === 'create' ? 'POST' : 'PATCH',
        credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mutation),
      });
      const body = await responseJson(response);
      if (!response.ok) {
        if (response.status === 401) setIsAuthenticated(false);
        throw new Error(body.error || 'The changes could not be saved.');
      }
      const saved = snapshotFrom(body);
      etags.current = {};
      acceptSnapshot(saved, scopeRef.current);
      const signal = { revision: saved.revision, source: sourceId, time: Date.now() };
      try { channelRef.current?.postMessage(signal); } catch { /* Polling also recovers missed signals. */ }
      try { localStorage.setItem(SIGNAL_KEY, JSON.stringify(signal)); } catch { /* Never cache large data or fail a confirmed save because of browser storage. */ }
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The changes could not be saved.');
      return false;
    } finally { savingRef.current = false; setIsSaving(false); setIsDataLoading(false); }
  }, [isAuthenticated, acceptSnapshot, sourceId]);

  const login = async (username?: string, password?: string) => {
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const body = await responseJson(response);
      if (!response.ok || !body.success) return { success: false, error: body.error || 'Sign in failed.' };
      setIsAuthenticated(true); setSaveError(''); return { success: true };
    } catch { return { success: false, error: 'The server could not complete sign in. Please try again.' }; }
  };
  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
    ++requestId.current; readController.current?.abort(); etags.current = {}; loadedRef.current = null; setLoaded(null); setIsAuthenticated(false);
  };

  const data = loaded?.scope === scope ? loaded.data : emptyPortfolio();
  return <PortfolioContext.Provider value={{
    ...data, isAuthenticated, isAuthLoading, isDataLoading, hasData: loaded?.scope === scope,
    isSaving, dataError, saveError, login, logout, refreshPortfolioData, clearSaveError: () => setSaveError(''),
    updateAbout: value => mutate({ section: 'about', action: 'update', data: value }),
    updateContact: value => mutate({ section: 'contact', action: 'update', data: value }),
    addSkill: value => mutate({ section: 'skills', action: 'create', data: value }),
    updateSkill: (id, value) => mutate({ section: 'skills', action: 'update', id, data: value }),
    deleteSkill: id => mutate({ section: 'skills', action: 'delete', id }),
    addService: value => mutate({ section: 'services', action: 'create', data: value }),
    updateService: (id, value) => mutate({ section: 'services', action: 'update', id, data: value }),
    deleteService: id => mutate({ section: 'services', action: 'delete', id }),
    toggleServiceStatus: id => mutate({ section: 'services', action: 'toggleStatus', id }),
    moveServiceOrder: (id, direction) => mutate({ section: 'services', action: 'move', id, direction }),
    addProject: value => mutate({ section: 'projects', action: 'create', data: value }),
    updateProject: (id, value) => mutate({ section: 'projects', action: 'update', id, data: value }),
    deleteProject: id => mutate({ section: 'projects', action: 'delete', id }),
    toggleProjectStatus: id => mutate({ section: 'projects', action: 'toggleStatus', id }),
    toggleProjectFeatured: id => mutate({ section: 'projects', action: 'toggleFeatured', id }),
  }}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const context = useContext(PortfolioContext);
  if (!context) throw new Error('usePortfolio must be used within a PortfolioProvider');
  return context;
}
