import type { ObsidianLoadResult } from './types';

const BRIDGE_URL =
  (import.meta.env.VITE_OBSIDIAN_BRIDGE as string | undefined) ||
  'http://localhost:7097';

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string') return data.error;
  } catch {
    // ignore
  }
  return `Obsidian bridge error (${res.status})`;
}

export async function checkObsidianBridge(): Promise<boolean> {
  try {
    const res = await fetch(`${BRIDGE_URL}/health`, { method: 'GET' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listKnownVaults(): Promise<
  Array<{ path: string; exists: boolean; label: string }>
> {
  const res = await fetch(`${BRIDGE_URL}/vaults`);
  if (!res.ok) throw new Error(await parseError(res));
  const data = await res.json();
  return data.vaults || [];
}

export async function loadObsidianRequest(
  vault: string,
  folder: string,
): Promise<ObsidianLoadResult> {
  const res = await fetch(`${BRIDGE_URL}/load-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vault, folder }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

/** Fetch a host file via the bridge as a browser File for /api/upload. */
export async function fetchHostFileAsFile(
  absoluteOrListedPath: string,
  filenameHint?: string,
): Promise<File> {
  const url = `${BRIDGE_URL}/file?path=${encodeURIComponent(absoluteOrListedPath)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(await parseError(res));
  const blob = await res.blob();
  const headerName = res.headers.get('X-Filename');
  const name = filenameHint || headerName || absoluteOrListedPath.split(/[/\\]/).pop() || 'upload.bin';
  return new File([blob], name, {
    type: blob.type || 'application/octet-stream',
  });
}

export async function writeObsidianNotes(
  vault: string,
  folder: string,
  notes: Record<string, string>,
  options: { mode?: 'append' | 'overwrite' } = {},
): Promise<{
  written: Array<{ title: string; path: string; mode?: string }>;
  mode?: string;
}> {
  const res = await fetch(`${BRIDGE_URL}/write-notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vault,
      folder,
      notes,
      mode: options.mode ?? 'append',
    }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export { BRIDGE_URL };
