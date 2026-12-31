import type { PresetRecord, RhythmState, SyncQueueItem } from '../types/rhythm';
import { DEFAULT_GAS_WEBAPP_URL } from '../config/cloudConfig';
import { normalizeState } from '../utils/rhythmUtils';

const STORAGE_KEYS = {
  deviceId: 'rhythmforge_device_id_v1',
  presets: 'rhythmforge_presets_cache_v1',
  syncQueue: 'rhythmforge_sync_queue_v1',
  lastSync: 'rhythmforge_last_sync_v1',
  workingState: 'rhythmforge_working_state_v1',
  gasUrl: 'rhythmforge_gas_url_v1',
};

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const ENV_GAS_URL = (import.meta.env.VITE_GAS_WEBAPP_URL || '').trim();

const GAS_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

export type StorageMode = 'gas' | 'rest' | 'local';
export type GasUrlSource = 'local' | 'env' | 'config' | 'none';
export type PresetScope = 'all' | 'device';

export function isValidGasUrl(raw: string): boolean {
  const cleaned = raw.trim().split('?')[0];
  return GAS_URL_PATTERN.test(cleaned);
}

export function normalizeGasUrl(raw: string): string {
  return raw.trim().split('?')[0];
}

export function getGasUrlSource(): GasUrlSource {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.gasUrl);
    if (stored && isValidGasUrl(stored)) return 'local';
  } catch {
    // Ignore storage errors
  }
  if (ENV_GAS_URL && isValidGasUrl(ENV_GAS_URL)) return 'env';
  if (DEFAULT_GAS_WEBAPP_URL && isValidGasUrl(DEFAULT_GAS_WEBAPP_URL)) return 'config';
  return 'none';
}

export function getGasUrl(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.gasUrl);
    if (stored && isValidGasUrl(stored)) {
      return normalizeGasUrl(stored);
    }
  } catch {
    // Ignore storage errors
  }
  if (ENV_GAS_URL && isValidGasUrl(ENV_GAS_URL)) {
    return normalizeGasUrl(ENV_GAS_URL);
  }
  if (DEFAULT_GAS_WEBAPP_URL && isValidGasUrl(DEFAULT_GAS_WEBAPP_URL)) {
    return normalizeGasUrl(DEFAULT_GAS_WEBAPP_URL);
  }
  return '';
}

export function setGasUrl(raw: string): void {
  try {
    const cleaned = raw.trim();
    if (!cleaned) {
      localStorage.removeItem(STORAGE_KEYS.gasUrl);
    } else if (isValidGasUrl(cleaned)) {
      localStorage.setItem(STORAGE_KEYS.gasUrl, normalizeGasUrl(cleaned));
    }
    // Reset incremental sync watermark when switching backends
    localStorage.removeItem(STORAGE_KEYS.lastSync);
  } catch {
    // Ignore storage errors
  }
}

export function captureGasUrlFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const gasParam = params.get('gas');
  if (!gasParam || !isValidGasUrl(gasParam)) return null;
  const normalized = normalizeGasUrl(gasParam);
  setGasUrl(normalized);
  // Keep URL clean (preserve ?id= or hash if present)
  params.delete('gas');
  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
  return normalized;
}

export function buildGasShareUrl(gasUrl: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?gas=${encodeURIComponent(normalizeGasUrl(gasUrl))}`;
}

export function isGasConfigured(): boolean {
  return Boolean(getGasUrl());
}

export function getStorageMode(): StorageMode {
  if (isGasConfigured()) return 'gas';
  if (API_BASE_URL) return 'rest';
  if (typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.github.io')) {
    return 'local';
  }
  return 'rest';
}

export function isStaticOnlyMode(): boolean {
  return getStorageMode() === 'local';
}

function buildApiUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.deviceId);
    if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) {
      return existing;
    }
    const created = generateUUID();
    localStorage.setItem(STORAGE_KEYS.deviceId, created);
    return created;
  } catch {
    return generateUUID();
  }
}

export function loadWorkingState(): RhythmState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.workingState);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveWorkingState(state: RhythmState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.workingState, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedPresets(): PresetRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.presets);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p.id === 'string' && !p.deletedAt);
  } catch {
    return [];
  }
}

export function saveCachedPresets(presets: PresetRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalCache(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.presets);
    localStorage.removeItem(STORAGE_KEYS.syncQueue);
    localStorage.removeItem(STORAGE_KEYS.lastSync);
  } catch {
    // Ignore
  }
}

export function loadSyncQueue(): SyncQueueItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.syncQueue);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(queue: SyncQueueItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.syncQueue, JSON.stringify(queue));
  } catch {
    // Ignore
  }
}

export function enqueueSyncOp(item: Omit<SyncQueueItem, 'opId' | 'createdAt'>): void {
  const queue = loadSyncQueue();
  const filtered = queue.filter((existing) => {
    if (existing.presetId !== item.presetId) return true;
    if (item.type === 'delete') return false;
    if (item.type === 'update' && existing.type === 'update') return false;
    return true;
  });
  filtered.push({
    ...item,
    opId: generateUUID(),
    createdAt: new Date().toISOString(),
  });
  saveSyncQueue(filtered);
}

export function getLastSyncTime(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.lastSync);
  } catch {
    return null;
  }
}

function setLastSyncTime(iso: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastSync, iso);
  } catch {
    // Ignore
  }
}

// =============================================================================
// Google Apps Script (GAS) Transport Helpers
// Note: POST uses text/plain to stay a CORS simple request (no preflight OPTIONS).
// =============================================================================
async function gasGet(url: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${url}?${qs.toString()}`, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`GAS 接続エラー (HTTP ${res.status})`);
  }
  const data = await res.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'スプレッドシート読み取りに失敗しました。');
  }
  return data;
}

async function gasPost(url: string, payload: Record<string, unknown>) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`GAS 通信エラー (HTTP ${res.status})`);
  }
  const data = await res.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'スプレッドシート保存に失敗しました。');
  }
  return data;
}

export async function testGasConnection(rawUrl: string): Promise<{
  sheetName: string;
  count: number;
}> {
  if (!isValidGasUrl(rawUrl)) {
    throw new Error('URLは https://script.google.com/macros/s/.../exec の形式で入力してください。');
  }
  const url = normalizeGasUrl(rawUrl);
  const data = await gasGet(url, { action: 'ping' });
  return {
    sheetName: String(data.sheetName || 'Presets'),
    count: Number(data.count) || 0,
  };
}

// =============================================================================
// Unified Cloud CRUD API (routes automatically to GAS -> REST -> Local)
// =============================================================================
export async function apiFetchPresets(
  deviceId: string,
  updatedSince?: string | null,
  scope: PresetScope = 'all'
): Promise<{
  presets: PresetRecord[];
  serverTime: string;
  listAll?: boolean;
}> {
  const gasUrl = getGasUrl();
  if (gasUrl) {
    const params: Record<string, string> = {
      action: 'list',
      scope,
      deviceId,
    };
    if (updatedSince) params.updated_since = updatedSince;
    const data = await gasGet(gasUrl, params);
    return {
      presets: Array.isArray(data.presets) ? data.presets : [],
      serverTime: String(data.serverTime || new Date().toISOString()),
      listAll: data.listAll === true,
    };
  }

  const params = new URLSearchParams({ scope, deviceId });
  if (updatedSince) {
    params.set('updated_since', updatedSince);
  }
  const res = await fetch(buildApiUrl(`/api/presets?${params.toString()}`));
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'クラウド同期に失敗しました。' }));
    throw new Error(err.error || 'クラウド同期に失敗しました。');
  }
  return res.json();
}

export async function apiFetchPresetById(id: string): Promise<PresetRecord> {
  const gasUrl = getGasUrl();
  if (gasUrl) {
    const data = await gasGet(gasUrl, { action: 'get', id });
    if (!data.preset) {
      throw new Error('指定されたIDのプリセットが見つかりません。');
    }
    return {
      ...data.preset,
      state: normalizeState(data.preset.state),
      source: 'cloud',
    };
  }

  if (isStaticOnlyMode()) {
    throw new Error('共有IDで復元するには「GAS連携設定」でスプレッドシートを接続するか、URLハッシュ（#set=）共有をご利用ください。');
  }

  const res = await fetch(buildApiUrl(`/api/presets/${encodeURIComponent(id)}`));
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'プリセットの取得に失敗しました。' }));
    throw new Error(err.error || 'プリセットが見つかりません。');
  }
  const data = await res.json();
  return {
    ...data.preset,
    state: normalizeState(data.preset.state),
    source: 'cloud',
  };
}

export async function apiCreatePreset(preset: {
  id?: string;
  deviceId: string;
  name: string;
  note: string;
  tags: string[];
  state: RhythmState;
}): Promise<PresetRecord> {
  const gasUrl = getGasUrl();
  if (gasUrl) {
    const data = await gasPost(gasUrl, { action: 'create', ...preset });
    return {
      ...data.preset,
      state: normalizeState(data.preset.state),
      source: 'cloud',
      isPendingSync: false,
    };
  }

  const res = await fetch(buildApiUrl('/api/presets'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(preset),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '保存に失敗しました。' }));
    throw new Error(err.error || '保存に失敗しました。');
  }
  const data = await res.json();
  return {
    ...data.preset,
    state: normalizeState(data.preset.state),
    source: 'cloud',
    isPendingSync: false,
  };
}

export async function apiUpdatePreset(
  id: string,
  payload: { deviceId: string; name?: string; note?: string; tags?: string[]; state?: RhythmState }
): Promise<PresetRecord> {
  const gasUrl = getGasUrl();
  if (gasUrl) {
    const data = await gasPost(gasUrl, { action: 'update', id, ...payload });
    return {
      ...data.preset,
      state: normalizeState(data.preset.state),
      source: 'cloud',
      isPendingSync: false,
    };
  }

  const res = await fetch(buildApiUrl(`/api/presets/${encodeURIComponent(id)}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '更新に失敗しました。' }));
    throw new Error(err.error || '更新に失敗しました。');
  }
  const data = await res.json();
  return {
    ...data.preset,
    state: normalizeState(data.preset.state),
    source: 'cloud',
    isPendingSync: false,
  };
}

export async function apiDeletePreset(id: string, deviceId: string): Promise<void> {
  const gasUrl = getGasUrl();
  if (gasUrl) {
    await gasPost(gasUrl, { action: 'delete', id, deviceId });
    return;
  }

  const res = await fetch(buildApiUrl(`/api/presets/${encodeURIComponent(id)}?deviceId=${encodeURIComponent(deviceId)}`), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '削除に失敗しました。' }));
    throw new Error(err.error || '削除に失敗しました。');
  }
}

export async function flushSyncQueue(deviceId: string): Promise<{ processed: number; remaining: number }> {
  if (isStaticOnlyMode()) return { processed: 0, remaining: 0 };
  const queue = loadSyncQueue();
  if (queue.length === 0) return { processed: 0, remaining: 0 };

  const remaining: SyncQueueItem[] = [];
  let processed = 0;

  for (const item of queue) {
    try {
      if (item.type === 'create' && item.payload) {
        await apiCreatePreset({
          id: item.presetId,
          deviceId,
          name: item.payload.name,
          note: item.payload.note,
          tags: item.payload.tags,
          state: item.payload.state,
        });
        processed++;
      } else if (item.type === 'update' && item.payload) {
        await apiUpdatePreset(item.presetId, {
          deviceId,
          name: item.payload.name,
          note: item.payload.note,
          tags: item.payload.tags,
          state: item.payload.state,
        });
        processed++;
      } else if (item.type === 'delete') {
        await apiDeletePreset(item.presetId, deviceId);
        processed++;
      }
    } catch {
      remaining.push(item);
    }
  }

  saveSyncQueue(remaining);
  return { processed, remaining: remaining.length };
}

export async function syncWithCloud(deviceId: string): Promise<{
  presets: PresetRecord[];
  pendingCount: number;
  offline: boolean;
  staticOnly?: boolean;
  mode: StorageMode;
  gasNeedsUpgrade?: boolean;
}> {
  const mode = getStorageMode();
  const cached = loadCachedPresets();
  if (mode === 'local') {
    return { presets: cached, pendingCount: 0, offline: false, staticOnly: true, mode };
  }
  try {
    await flushSyncQueue(deviceId);
    const pendingIds = new Set(loadSyncQueue().map((q) => q.presetId));

    // Fetch full active preset list across all devices so presets created on other
    // devices (or before a backend update) always appear directly without Share IDs.
    const { presets: remoteList, serverTime, listAll } = await apiFetchPresets(
      deviceId,
      null,
      'all'
    );
    const gasNeedsUpgrade = mode === 'gas' && listAll !== true;

    const mergedMap = new Map<string, PresetRecord>();

    for (const remote of remoteList) {
      if (remote.deletedAt !== null) continue;
      mergedMap.set(remote.id, {
        ...remote,
        state: normalizeState(remote.state),
        source: 'cloud',
        isPendingSync: pendingIds.has(remote.id),
      });
    }

    // Preserve local offline changes that haven't finished syncing yet
    for (const item of cached) {
      if (pendingIds.has(item.id) && !mergedMap.has(item.id)) {
        mergedMap.set(item.id, { ...item, isPendingSync: true });
      }
    }

    const merged = Array.from(mergedMap.values())
      .filter((p) => p.deletedAt === null)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    saveCachedPresets(merged);
    setLastSyncTime(serverTime);
    return {
      presets: merged,
      pendingCount: pendingIds.size,
      offline: false,
      staticOnly: false,
      mode,
      gasNeedsUpgrade,
    };
  } catch {
    return { presets: cached, pendingCount: loadSyncQueue().length, offline: true, staticOnly: false, mode };
  }
}
