/**
 * Upload host files (from Obsidian Ingest note) via the same path as
 * Sources → Upload New → Upload File → Train (/api/upload).
 */
import { getDocs } from '../preferences/preferenceApi';
import type { Doc } from '../models/misc';
import {
  DEFAULT_RETRIEVAL_OPTIONS,
  optionsToConfig,
} from '../settings/components/RetrievalOptions';
import type { IngestResolvedFile } from './types';
import { fetchHostFileAsFile } from './obsidianApi';

export type IngestProgress = {
  phase: 'fetching' | 'uploading' | 'training' | 'done' | 'error';
  message: string;
  fileIndex?: number;
  fileCount?: number;
};

const DEFAULT_CONFIG = JSON.stringify(
  optionsToConfig(DEFAULT_RETRIEVAL_OPTIONS),
);

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function pollTaskUntilDone(
  apiHost: string,
  taskId: string,
  token: string | null,
  onProgress?: (msg: string) => void,
  timeoutMs = 5 * 60_000,
): Promise<{ status: string; result?: unknown }> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(
      `${apiHost}/api/task_status?task_id=${encodeURIComponent(taskId)}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );
    if (!res.ok) {
      throw new Error(`Task status failed (${res.status})`);
    }
    const data = (await res.json()) as { status?: string; result?: unknown };
    const status = (data.status || '').toUpperCase();
    onProgress?.(`Training… (${status || 'running'})`);
    if (status === 'SUCCESS' || status === 'COMPLETED') {
      return { status, result: data.result };
    }
    if (status === 'FAILURE' || status === 'REVOKED') {
      throw new Error(
        `Ingest/train failed: ${JSON.stringify(data.result ?? status)}`,
      );
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('Timed out waiting for ingest/train to finish');
}

/**
 * Fetch each listed host path via the bridge, then POST multipart to /api/upload
 * (same as the Sources Upload File → Train flow). Waits for training to complete.
 */
export async function ingestResolvedFiles(options: {
  files: IngestResolvedFile[];
  /** Source / job name shown in Sources list */
  sourceName: string;
  apiHost: string;
  token: string | null;
  onProgress?: (p: IngestProgress) => void;
}): Promise<{ sourceId?: string; taskId?: string; docs: Doc[] | null }> {
  const { files, sourceName, apiHost, token, onProgress } = options;
  if (!files.length) {
    return { docs: null };
  }

  onProgress?.({
    phase: 'fetching',
    message: `Reading ${files.length} file(s) from disk…`,
    fileCount: files.length,
  });

  const browserFiles: File[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const item = files[i];
    onProgress?.({
      phase: 'fetching',
      message: `Reading ${item.filename}…`,
      fileIndex: i + 1,
      fileCount: files.length,
    });
    // Prefer absolute path for bridge resolve
    const file = await fetchHostFileAsFile(item.absolute || item.path, item.filename);
    browserFiles.push(file);
  }

  onProgress?.({
    phase: 'uploading',
    message: 'Uploading to DocsGPT (train)…',
    fileCount: files.length,
  });

  const formData = new FormData();
  browserFiles.forEach((f) => formData.append('file', f));
  formData.append('name', sourceName);
  formData.append('user', 'local');
  formData.append('config', DEFAULT_CONFIG);

  const idempotencyKey = newIdempotencyKey();
  const res = await fetch(`${apiHost}/api/upload`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Idempotency-Key': idempotencyKey,
    },
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Upload/train request failed (${res.status}): ${text.slice(0, 400)}`,
    );
  }

  const parsed = (await res.json()) as {
    task_id?: string;
    source_id?: string;
    success?: boolean;
    message?: string;
  };

  if (!parsed.task_id) {
    // Some paths may complete inline
    onProgress?.({ phase: 'done', message: 'Upload finished (no async task).' });
    const docs = await getDocs(token);
    return { sourceId: parsed.source_id, docs };
  }

  onProgress?.({
    phase: 'training',
    message: 'Training / indexing documents…',
  });

  await pollTaskUntilDone(apiHost, parsed.task_id, token, (msg) =>
    onProgress?.({ phase: 'training', message: msg }),
  );

  onProgress?.({ phase: 'done', message: 'Ingest complete.' });
  const docs = await getDocs(token);
  return {
    sourceId: parsed.source_id,
    taskId: parsed.task_id,
    docs,
  };
}

/** Pick newly created docs (by id not in previous set) for selection. */
export function pickNewDocs(
  before: Doc[] | null | undefined,
  after: Doc[] | null | undefined,
): Doc[] {
  const prev = new Set(
    (before || []).map((d) => d.id).filter((id): id is string => Boolean(id)),
  );
  return (after || []).filter((d) => d.id && !prev.has(d.id));
}
