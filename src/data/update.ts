import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  type OrgmrncConfig,
  ensureConfigDir,
  getConfigDir,
  getConfiguredDatabasePath,
  getPreferredUpdateSource,
  getSavedDuckDbUrl,
  initializeConfig,
  loadConfig,
  resolveDatabasePath,
  saveConfig
} from '../config.js';
import { downloadToPath } from './download.js';

const DEFAULT_DB_NAME = 'rnc.duckdb';
const STALE_AFTER_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface DatabaseAgeInfo {
  ageMs: number;
  label: string;
  isStale: boolean;
  checkedAt: Date;
}

export interface DatabaseSetupResult {
  databasePath: string;
  message: string;
}

export type UpdateProgressHandler = (step: string) => void;

function isUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://');
}

function isZipUrl(value: string): boolean {
  try {
    const pathname = new URL(value).pathname.toLowerCase();
    return pathname.endsWith('.zip');
  } catch {
    return false;
  }
}

function getManagedDatabasePath(existingPath?: string): string {
  if (existingPath) {
    return resolveDatabasePath(existingPath);
  }
  return path.join(getConfigDir(), DEFAULT_DB_NAME);
}

function saveManagedConfig(next: OrgmrncConfig): void {
  const current = loadConfig() ?? {};
  saveConfig({ ...current, ...next });
}

function assertReplaceableDatabaseTarget(databasePath: string): void {
  if (!fs.existsSync(databasePath)) {
    return;
  }

  const stat = fs.lstatSync(databasePath);
  if (!stat.isFile() && !stat.isSymbolicLink()) {
    throw new Error(`La ruta configurada no es un archivo DuckDB removible: ${databasePath}`);
  }
}

function getTemporaryDatabasePath(databasePath: string): string {
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return path.join(path.dirname(databasePath), `.${path.basename(databasePath)}.${suffix}.tmp`);
}

function cleanupTemporaryFile(filePath: string): void {
  try {
    fs.rmSync(filePath, { force: true });
  } catch {
    // Ignora errores de limpieza; el fallo original es mas importante.
  }
}

async function replaceDatabaseFromTemporaryFile(
  databasePath: string,
  buildTempFile: (tempPath: string) => Promise<void>
): Promise<void> {
  const directory = path.dirname(databasePath);
  fs.mkdirSync(directory, { recursive: true });
  assertReplaceableDatabaseTarget(databasePath);

  const tempPath = getTemporaryDatabasePath(databasePath);
  let replaced = false;

  try {
    await buildTempFile(tempPath);
    assertReplaceableDatabaseTarget(databasePath);
    fs.renameSync(tempPath, databasePath);
    replaced = true;
  } finally {
    if (!replaced) {
      cleanupTemporaryFile(tempPath);
    }
  }
}

function runCsv2DuckIngest(source: string, output: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('csv2duck', ['ingest', '--source', source, '--output', output], {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });

    child.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('No se encontro `csv2duck`. Instala la herramienta con `cargo install csv2duck`.'));
        return;
      }
      reject(error);
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      const detail = stderr.trim();
      reject(new Error(detail ? `csv2duck fallo: ${detail}` : `csv2duck termino con codigo ${code ?? 'desconocido'}.`));
    });
  });
}

function getDatabaseTimestamp(config: OrgmrncConfig | null): Date | null {
  if (!config?.databasePath) return null;
  if (config.lastUpdatedAt) {
    const parsed = new Date(config.lastUpdatedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  const databasePath = resolveDatabasePath(config.databasePath);
  if (!fs.existsSync(databasePath)) return null;
  return fs.statSync(databasePath).mtime;
}

export function getDatabaseAgeInfo(config: OrgmrncConfig | null = loadConfig()): DatabaseAgeInfo | null {
  const timestamp = getDatabaseTimestamp(config);
  if (!timestamp) return null;

  const checkedAt = new Date();
  const ageMs = Math.max(0, checkedAt.getTime() - timestamp.getTime());
  const days = Math.floor(ageMs / DAY_MS);
  const hours = Math.floor(ageMs / HOUR_MS);
  const label =
    days >= 1 ? `${days} dia${days === 1 ? '' : 's'}` : `${Math.max(1, hours)} hora${hours === 1 ? '' : 's'}`;

  return {
    ageMs,
    label,
    isStale: ageMs >= STALE_AFTER_DAYS * DAY_MS,
    checkedAt
  };
}

export async function configureDatabaseSource(rawSource: string): Promise<DatabaseSetupResult> {
  const source = rawSource.trim();
  if (!source) {
    throw new Error('Debes indicar una URL o ruta valida.');
  }

  ensureConfigDir();

  if (!isUrl(source)) {
    const databasePath = path.isAbsolute(source) ? source : path.resolve(process.cwd(), source);
    if (!fs.existsSync(databasePath)) {
      throw new Error(`No existe el archivo: ${databasePath}`);
    }

    saveManagedConfig({
      pathDuck: databasePath,
      databasePath,
      lastUpdatedAt: new Date(fs.statSync(databasePath).mtime).toISOString()
    });

    return {
      databasePath,
      message: `Config guardada. Base de datos: ${databasePath}`
    };
  }

  const current = loadConfig();
  const databasePath = getManagedDatabasePath(getConfiguredDatabasePath(current));

  if (isZipUrl(source)) {
    await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
      await runCsv2DuckIngest(source, tempPath);
    });
    saveManagedConfig({
      pathDuck: databasePath,
      databasePath,
      zipUrl: source,
      updateSource: { type: 'zip-url', url: source },
      lastUpdatedAt: new Date().toISOString()
    });

    return {
      databasePath,
      message: `Base procesada con csv2duck y guardada en ${databasePath}`
    };
  }

  await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
    await downloadToPath(source, tempPath);
  });
  saveManagedConfig({
    pathDuck: databasePath,
    databasePath,
    duckdbUrl: source,
    updateSource: { type: 'duckdb-url', url: source },
    lastUpdatedAt: new Date().toISOString()
  });

  return {
    databasePath,
    message: `Descargado en ${databasePath}`
  };
}

export async function updateDatabaseFromSavedSource(onProgress?: UpdateProgressHandler): Promise<DatabaseSetupResult> {
  onProgress?.('Cargando configuracion');
  const config = initializeConfig();
  const source = getPreferredUpdateSource(config);

  if (!source?.url) {
    throw new Error(
      'No hay URL guardada para actualizar la base. Vuelve a configurar `orgmrnc` usando una URL remota.'
    );
  }

  onProgress?.('Preparando base de datos destino');
  const databasePath = getManagedDatabasePath(getConfiguredDatabasePath(config));

  if (source.type === 'zip-url') {
    onProgress?.('Procesando ZIP con csv2duck');
    await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
      await runCsv2DuckIngest(source.url, tempPath);
    });
    onProgress?.('Guardando configuracion');
    saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: new Date().toISOString() });
    return {
      databasePath,
      message: `Base regenerada desde ZIP y guardada en ${databasePath}`
    };
  }

  onProgress?.('Descargando DuckDB');
  await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
    await downloadToPath(source.url, tempPath);
  });
  onProgress?.('Guardando configuracion');
  saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: new Date().toISOString() });
  return {
    databasePath,
    message: `Base descargada nuevamente en ${databasePath}`
  };
}

export async function downloadDatabaseFromSavedDuckDbUrl(): Promise<DatabaseSetupResult> {
  const config = loadConfig();
  const duckdbUrl = getSavedDuckDbUrl(config);

  if (!duckdbUrl) {
    throw new Error('No hay URL DuckDB guardada. Usa `orgmrnc config url-duckdb <URL>` primero.');
  }

  const databasePath = getManagedDatabasePath(getConfiguredDatabasePath(config));
  await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
    await downloadToPath(duckdbUrl, tempPath);
  });
  saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: new Date().toISOString() });

  return {
    databasePath,
    message: `Base descargada desde la URL DuckDB guardada en ${databasePath}`
  };
}
