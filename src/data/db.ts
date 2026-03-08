import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RncResult } from '../cli/ui/types.js';
import { getConfiguredDatabasePath, loadConfig, resolveDatabasePath } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const RELATIVE_DB = path.join('csv2duck', 'apps', 'tui', 'data', 'rnc.duckdb');

const DUCKDB_HELP = `
El módulo nativo de DuckDB no está disponible (no se descargó/complió el .node).

Opciones:
  1. Usar Node 20 LTS (el paquete duckdb tiene binarios para Node 18–22):
     nvm use 20   # o nvm install 20
     npm install
  2. Recompilar con herramientas de build:
     npm rebuild duckdb
     (requiere: build-essential, python3, node-gyp)
`;

/** Ruta del archivo DuckDB: env > config.json > fallbacks locales */
export function getDbPath(): string {
  const envPath = process.env.RNC_DB_PATH;
  if (envPath) return path.resolve(envPath);
  const cfg = loadConfig();
  const configuredPath = getConfiguredDatabasePath(cfg);
  if (configuredPath) {
    return resolveDatabasePath(configuredPath);
  }
  const fromCwd = path.join(process.cwd(), RELATIVE_DB);
  if (fs.existsSync(fromCwd)) return fromCwd;
  const fromCwdParent = path.join(process.cwd(), '..', RELATIVE_DB);
  if (fs.existsSync(fromCwdParent)) return fromCwdParent;
  const fromDist2 = path.join(__dirname, '..', '..', RELATIVE_DB);
  const fromDist3 = path.join(__dirname, '..', '..', '..', RELATIVE_DB);
  if (fs.existsSync(fromDist2)) return fromDist2;
  if (fs.existsSync(fromDist3)) return fromDist3;
  return fromDist2;
}

function getDuckDbConstructor(): Promise<new (path: string, callback: (err: Error | null) => void) => DuckDbDatabase> {
  return new Promise((resolve, reject) => {
    try {
      // CJS: module.exports = { Database, Connection }; ESM import devuelve { default: { Database } }
      import('duckdb')
        .then((mod) => {
          const DuckDb =
            (mod as { default?: { Database: unknown }; Database?: unknown }).default?.Database ??
            (mod as { Database?: unknown }).Database;
          if (typeof DuckDb !== 'function') {
            reject(new Error('DuckDB: Database no es un constructor (comprueba importación ESM/CJS).'));
            return;
          }
          resolve(DuckDb as new (path: string, callback: (err: Error | null) => void) => DuckDbDatabase);
        })
        .catch((e) => {
          const msg = e instanceof Error ? e.message : String(e);
          if (msg.includes('duckdb.node') || msg.includes('MODULE_NOT_FOUND')) {
            reject(new Error(`DuckDB: binding nativo no encontrado.${DUCKDB_HELP}`));
          } else {
            reject(e);
          }
        });
    } catch (e) {
      reject(e);
    }
  });
}

interface DuckDbDatabase {
  all: (sql: string, ...args: unknown[]) => void;
  close: () => void;
}

function openDb(): Promise<DuckDbDatabase> {
  return getDuckDbConstructor().then((Database) => {
    return new Promise((resolve, reject) => {
      const dbPath = getDbPath();
      const db = new Database(dbPath, (err: Error | null) => {
        if (err) reject(err);
        else resolve(db);
      });
    });
  });
}

function runAll<T>(db: DuckDbDatabase, sql: string, params: unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, ...params, (err: Error | null, rows: T[]) => {
      if (err) reject(err);
      else resolve(rows ?? []);
    });
  });
}

/**
 * Palabras del término de búsqueda (sin orden).
 * Cada palabra debe aparecer en legal_name o en rnc (todas, en cualquier orden).
 */
function searchWords(term: string): string[] {
  return term
    .trim()
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
}

/** Busca en rnc_records: todas las palabras deben aparecer (en cualquier orden) en legal_name o rnc. */
export async function searchRnc(query: string, status: 'ACTIVO' | 'SUSPENDIDO'): Promise<RncResult[]> {
  const db = await openDb();
  try {
    const words = searchWords(query);
    const limit = 500;
    if (words.length === 0) {
      const sql = `SELECT rnc, legal_name, economic_activity, status
        FROM rnc_records WHERE status = ? LIMIT ?`;
      return runAll<RncResult>(db, sql, [status, limit]);
    }
    // Cada palabra debe estar en legal_name o en rnc (sin importar orden entre palabras)
    const conditions = words.map(() => '(legal_name ILIKE ? OR rnc LIKE ?)').join(' AND ');
    const sql = `SELECT rnc, legal_name, economic_activity, status
      FROM rnc_records
      WHERE ${conditions} AND status = ?
      LIMIT ?`;
    const patterns = words.flatMap((w) => {
      const p = `%${w}%`;
      return [p, p];
    });
    const params = [...patterns, status, limit];
    return runAll<RncResult>(db, sql, params);
  } finally {
    db.close();
  }
}
