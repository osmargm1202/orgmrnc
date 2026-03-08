import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'orgmrnc');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

export const DEFAULT_ZIP_URL = 'https://dgii.gov.do/app/WebApps/Consultas/RNC/RNC_CONTRIBUYENTES.zip';

export interface OrgmrncConfig {
  databasePath?: string;
  pathDuck?: string;
  duckdbUrl?: string;
  zipUrl?: string;
  updateSource?: {
    type: 'duckdb-url' | 'zip-url';
    url: string;
  };
  lastUpdatedAt?: string;
}

function normalizeConfig(config: OrgmrncConfig): OrgmrncConfig {
  const pathDuck = config.pathDuck ?? config.databasePath;
  const duckdbUrl =
    config.duckdbUrl ?? (config.updateSource?.type === 'duckdb-url' ? config.updateSource.url : undefined);
  const zipUrl =
    config.zipUrl ?? (config.updateSource?.type === 'zip-url' ? config.updateSource.url : undefined) ?? DEFAULT_ZIP_URL;
  const updateSource = zipUrl
    ? { type: 'zip-url' as const, url: zipUrl }
    : duckdbUrl
    ? { type: 'duckdb-url' as const, url: duckdbUrl }
    : undefined;

  return {
    ...config,
    databasePath: pathDuck,
    pathDuck,
    duckdbUrl,
    zipUrl,
    updateSource
  };
}

function readConfigFile(): OrgmrncConfig | null {
  if (!fs.existsSync(CONFIG_FILE)) return null;

  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    return JSON.parse(raw) as OrgmrncConfig;
  } catch {
    return null;
  }
}

export function getConfigPath(): string {
  return CONFIG_FILE;
}

export function getConfigDir(): string {
  return CONFIG_DIR;
}

export function ensureConfigDir(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

export function loadConfig(): OrgmrncConfig | null {
  ensureConfigDir();
  const raw = readConfigFile();
  return raw ? normalizeConfig(raw) : null;
}

export function initializeConfig(): OrgmrncConfig {
  ensureConfigDir();

  const current = readConfigFile();
  const normalized = normalizeConfig(current ?? {});

  if (
    !current ||
    current.zipUrl !== normalized.zipUrl ||
    current.updateSource?.type !== normalized.updateSource?.type ||
    current.updateSource?.url !== normalized.updateSource?.url
  ) {
    saveConfig(normalized);
  }

  return normalized;
}

export function saveConfig(config: OrgmrncConfig): void {
  ensureConfigDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(normalizeConfig(config), null, 2), 'utf-8');
}

export function getConfiguredDatabasePath(config: OrgmrncConfig | null): string | undefined {
  return config?.pathDuck ?? config?.databasePath;
}

export function getSavedDuckDbUrl(config: OrgmrncConfig | null): string | undefined {
  return config?.duckdbUrl ?? (config?.updateSource?.type === 'duckdb-url' ? config.updateSource.url : undefined);
}

export function getSavedZipUrl(config: OrgmrncConfig | null): string | undefined {
  return config?.zipUrl ?? (config?.updateSource?.type === 'zip-url' ? config.updateSource.url : undefined);
}

export function getPreferredUpdateSource(config: OrgmrncConfig | null): OrgmrncConfig['updateSource'] | undefined {
  const zipUrl = getSavedZipUrl(config);
  if (zipUrl) {
    return { type: 'zip-url', url: zipUrl };
  }

  const duckdbUrl = getSavedDuckDbUrl(config);
  if (duckdbUrl) {
    return { type: 'duckdb-url', url: duckdbUrl };
  }

  return undefined;
}

export function resolveDatabasePath(databasePath: string): string {
  return path.isAbsolute(databasePath) ? databasePath : path.resolve(os.homedir(), databasePath);
}

export function hasValidDatabase(): boolean {
  const cfg = loadConfig();
  const p = getConfiguredDatabasePath(cfg);
  if (!p) return false;
  const resolved = resolveDatabasePath(p);
  return fs.existsSync(resolved);
}
