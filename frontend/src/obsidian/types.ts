export type ObsidianSession = {
  vaultPath: string;
  folderName: string;
  folderPath?: string;
  requestPath?: string;
  /** When true, completed chat turns are written/appended to Obsidian notes. */
  writeOnComplete: boolean;
  /** How many turns have been written this session (for Turn N headers). */
  turnsWritten?: number;
};

export type IngestResolvedFile = {
  path: string;
  absolute: string;
  filename: string;
  size: number;
};

export type IngestInfo = {
  present: boolean;
  ingest_path?: string | null;
  paths: string[];
  resolved: IngestResolvedFile[];
  missing: string[];
  forbidden: string[];
};

export type ObsidianLoadResult = {
  content: string;
  request_path: string;
  folder_path: string;
  vault: string;
  folder: string;
  ingest?: IngestInfo;
};
