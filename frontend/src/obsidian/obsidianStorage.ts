import type { ObsidianSession } from './types';

const PRIOR_VAULTS_KEY = 'docsgpt_rejg_obsidian_vaults';
const SESSION_KEY = 'docsgpt_rejg_obsidian_session';
const FILL_INPUT_EVENT = 'docsgpt-rejg:fill-input';

export function getPriorVaults(): string[] {
  try {
    const raw = localStorage.getItem(PRIOR_VAULTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v) => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

export function rememberVault(path: string) {
  const trimmed = path.trim();
  if (!trimmed) return;
  const prior = getPriorVaults().filter((p) => p !== trimmed);
  prior.unshift(trimmed);
  localStorage.setItem(
    PRIOR_VAULTS_KEY,
    JSON.stringify(prior.slice(0, 12)),
  );
}

export function getObsidianSession(): ObsidianSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ObsidianSession;
  } catch {
    return null;
  }
}

export function setObsidianSession(session: ObsidianSession | null) {
  if (!session) {
    sessionStorage.removeItem(SESSION_KEY);
    return;
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function fillChatInput(text: string) {
  window.dispatchEvent(
    new CustomEvent(FILL_INPUT_EVENT, { detail: { text } }),
  );
}

export function subscribeFillChatInput(
  handler: (text: string) => void,
): () => void {
  const listener = (event: Event) => {
    const ce = event as CustomEvent<{ text?: string }>;
    if (typeof ce.detail?.text === 'string') {
      handler(ce.detail.text);
    }
  };
  window.addEventListener(FILL_INPUT_EVENT, listener);
  return () => window.removeEventListener(FILL_INPUT_EVENT, listener);
}

export { FILL_INPUT_EVENT };
