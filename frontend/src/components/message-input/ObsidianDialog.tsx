import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import ObsidianIcon from '../../assets/obsidian.svg';
import {
  checkObsidianBridge,
  listKnownVaults,
  loadObsidianRequest,
} from '../../obsidian/obsidianApi';
import {
  ingestResolvedFiles,
  pickNewDocs,
} from '../../obsidian/ingestHostFiles';
import {
  fillChatInput,
  getObsidianSession,
  getPriorVaults,
  rememberVault,
  setObsidianSession,
} from '../../obsidian/obsidianStorage';
import { getDocs } from '../../preferences/preferenceApi';
import {
  selectSelectedDocs,
  selectSourceDocs,
  selectToken,
  setSelectedDocs,
  setSourceDocs,
} from '../../preferences/preferenceSlice';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

type ObsidianDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function ObsidianDialog({
  open,
  onOpenChange,
}: ObsidianDialogProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const token = useSelector(selectToken);
  const sourceDocs = useSelector(selectSourceDocs);
  const selectedDocs = useSelector(selectSelectedDocs);

  const [vaultPath, setVaultPath] = useState('');
  const [folderName, setFolderName] = useState('');
  const [priorVaults, setPriorVaults] = useState<string[]>([]);
  const [bridgeVaults, setBridgeVaults] = useState<
    Array<{ path: string; exists: boolean; label: string }>
  >([]);
  const [bridgeOk, setBridgeOk] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState(() => getObsidianSession());

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccess(null);
    setStatusLine(null);
    setPriorVaults(getPriorVaults());
    const session = getObsidianSession();
    setActiveSession(session);
    if (session?.vaultPath) setVaultPath(session.vaultPath);
    if (session?.folderName) setFolderName(session.folderName);
    void (async () => {
      const ok = await checkObsidianBridge();
      setBridgeOk(ok);
      if (!ok) return;
      try {
        const vaults = await listKnownVaults();
        setBridgeVaults(vaults);
        setVaultPath((current) => {
          if (current) return current;
          const fromPrior = getPriorVaults()[0];
          if (fromPrior) return fromPrior;
          const existing = vaults.find((v) => v.exists);
          return existing?.path || vaults[0]?.path || '';
        });
      } catch (e) {
        console.error(e);
      }
    })();
  }, [open]);

  const handleDisconnect = () => {
    setObsidianSession(null);
    setActiveSession(null);
    setSuccess(
      t('rej.obsidianDisconnected', {
        defaultValue:
          'Obsidian write-back disconnected. Chat works normally; nothing is written to the vault unless you load a Request again.',
      }),
    );
  };

  const vaultOptions = Array.from(
    new Set([
      ...priorVaults,
      ...bridgeVaults.map((v) => v.path),
      ...(vaultPath ? [vaultPath] : []),
    ]),
  );

  const handleLoad = async () => {
    setError(null);
    setSuccess(null);
    setStatusLine(null);
    if (!vaultPath.trim() || !folderName.trim()) {
      setError(
        t('rej.obsidianNeedBoth', {
          defaultValue: 'Please choose a vault and enter the chat folder name.',
        }),
      );
      return;
    }
    if (bridgeOk === false) {
      setError(
        t('rej.obsidianBridgeDown', {
          defaultValue:
            'Obsidian bridge is not running. Start it with: python3 ~/DocsGPT_ReJg/obsidian_bridge/server.py',
        }),
      );
      return;
    }

    setLoading(true);
    try {
      setStatusLine('Loading Obsidian folder…');
      const result = await loadObsidianRequest(
        vaultPath.trim(),
        folderName.trim(),
      );

      const ingest = result.ingest;
      let ingestSummary = '';

      // Optional Ingest note: upload/train files first (Sources → Upload → Train)
      if (ingest?.present && ingest.resolved?.length) {
        if (ingest.missing?.length || ingest.forbidden?.length) {
          const parts = [
            ingest.missing?.length
              ? `Missing files:\n${ingest.missing.join('\n')}`
              : '',
            ingest.forbidden?.length
              ? `Forbidden paths:\n${ingest.forbidden.join('\n')}`
              : '',
          ].filter(Boolean);
          // Soft warning — still ingest resolved ones
          console.warn('[Obsidian Ingest]', parts.join('\n'));
        }

        const apiHost =
          (import.meta.env.VITE_API_HOST as string | undefined) ||
          'http://localhost:7093'; // standalone ReJg backend port

        const docsBefore = (await getDocs(token)) || sourceDocs || [];

        const { docs: docsAfter } = await ingestResolvedFiles({
          files: ingest.resolved,
          sourceName: `Obsidian: ${result.folder || folderName.trim()}`,
          apiHost,
          token,
          onProgress: (p) => setStatusLine(p.message),
        });

        const refreshed = docsAfter || (await getDocs(token));
        if (refreshed) {
          dispatch(setSourceDocs(refreshed));
          const newDocs = pickNewDocs(docsBefore, refreshed);
          if (newDocs.length) {
            // Prefer newly trained docs as the active source(s)
            if (selectedDocs.length <= 1) {
              dispatch(setSelectedDocs(newDocs));
            } else {
              dispatch(setSelectedDocs([...selectedDocs, ...newDocs]));
            }
          }
        }

        ingestSummary = ` Ingested ${ingest.resolved.length} file(s) and trained a source.`;
      } else if (ingest?.present && !ingest.resolved?.length) {
        // Present but empty path list — ignore
        setStatusLine('Ingest note found but listed no files; skipping ingest.');
      }

      rememberVault(result.vault || vaultPath.trim());
      const session = {
        vaultPath: result.vault || vaultPath.trim(),
        folderName: result.folder || folderName.trim(),
        folderPath: result.folder_path,
        requestPath: result.request_path,
        writeOnComplete: true as const,
      };
      setObsidianSession(session);
      setActiveSession(session);
      fillChatInput(result.content || '');
      setSuccess(
        t('rej.obsidianLoaded', {
          defaultValue:
            'Request loaded into the chat box.{{ingest}} Each reply appends to Answer / Reasoning / Tool Calls / Follow-ups. Disconnect anytime to stop write-back.',
          ingest: ingestSummary,
        }) + ingestSummary,
      );
      setPriorVaults(getPriorVaults());
      setStatusLine(null);
      setTimeout(() => onOpenChange(false), 1200);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : t('rej.obsidianLoadFailed', {
              defaultValue: 'Failed to load Request note from Obsidian.',
            }),
      );
      setStatusLine(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <img src={ObsidianIcon} alt="" className="h-6 w-6" />
            {t('rej.obsidianTitle', { defaultValue: 'Obsidian link' })}
          </DialogTitle>
          <DialogDescription>
            {t('rej.obsidianHelp', {
              defaultValue:
                'Optional: if the folder has an Ingest note (file paths), those files are uploaded and trained first (like Sources → Upload → Train). Then Request is loaded into the chat box. Replies write back to Obsidian notes.',
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-1">
          {activeSession?.writeOnComplete && (
            <div className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-900 dark:text-violet-100">
              {t('rej.obsidianActiveDetail', {
                defaultValue:
                  'Write-back active for folder “{{folder}}”. Chat still works as usual.',
                folder: activeSession.folderName,
              })}
            </div>
          )}

          {bridgeOk === false && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
              {t('rej.obsidianBridgeDown', {
                defaultValue:
                  'Obsidian bridge is not running (only needed for vault load/save). Normal chat still works. To use Obsidian: python3 ~/DocsGPT_ReJg/obsidian_bridge/server.py',
              })}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="obsidian-vault">
              {t('rej.obsidianVault', { defaultValue: 'Vault location' })}
            </Label>
            <select
              id="obsidian-vault-select"
              className="border-border bg-background text-foreground h-9 w-full rounded-md border px-3 text-sm"
              value={vaultOptions.includes(vaultPath) ? vaultPath : ''}
              onChange={(e) => setVaultPath(e.target.value)}
            >
              <option value="">
                {t('rej.obsidianVaultPick', {
                  defaultValue: '— prior / known vaults —',
                })}
              </option>
              {vaultOptions.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))}
            </select>
            <Input
              id="obsidian-vault"
              value={vaultPath}
              onChange={(e) => setVaultPath(e.target.value)}
              placeholder="/home/you/Obsidian"
              className="text-sm"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="obsidian-folder">
              {t('rej.obsidianFolder', {
                defaultValue: 'Chat folder name',
              })}
            </Label>
            <Input
              id="obsidian-folder"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="MyChatTopic"
              className="text-sm"
            />
            <p className="text-muted-foreground text-xs">
              {t('rej.obsidianFolderHint', {
                defaultValue:
                  'Requires Request.md. Optional Ingest.md lists host file paths (one per line) to train before loading Request.',
              })}
            </p>
          </div>

          {statusLine && (
            <div className="text-muted-foreground text-sm">{statusLine}</div>
          )}

          {error && (
            <div
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm whitespace-pre-wrap text-red-800 dark:text-red-200"
              role="alert"
            >
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg border border-green-500/40 bg-green-500/10 px-3 py-2 text-sm text-green-900 dark:text-green-100">
              {success}
            </div>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {activeSession?.writeOnComplete && (
              <Button
                type="button"
                variant="outline"
                onClick={handleDisconnect}
              >
                {t('rej.obsidianDisconnect', {
                  defaultValue: 'Disconnect Obsidian',
                })}
              </Button>
            )}
          </div>
          <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t('cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              type="button"
              onClick={() => void handleLoad()}
              disabled={loading}
            >
              {loading
                ? t('rej.obsidianLoading', { defaultValue: 'Loading…' })
                : t('rej.obsidianLoad', {
                    defaultValue: 'Load Request into chat',
                  })}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
