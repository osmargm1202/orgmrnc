import fs from 'node:fs';
import path from 'node:path';
import { getConfigPath, loadConfig, saveConfig } from '../config.js';

function formatConfigValue(value?: string): string {
  return value && value.trim() ? value : '(sin configurar)';
}

function showConfig(): void {
  const config = loadConfig() ?? {};
  const lines = [
    'orgmrnc config',
    `Archivo: ${getConfigPath()}`,
    `DuckDB URL: ${formatConfigValue(config.duckdbUrl)}`,
    `ZIP URL: ${formatConfigValue(config.zipUrl)}`,
    `Ruta DuckDB: ${formatConfigValue(config.pathDuck ?? config.databasePath)}`,
    `Fuente update: ${
      config.updateSource ? `${config.updateSource.type} (${config.updateSource.url})` : '(sin configurar)'
    }`,
    `Ultima actualizacion: ${formatConfigValue(config.lastUpdatedAt)}`
  ];

  process.stdout.write(`${lines.join('\n')}\n`);
}

function parseHttpUrl(rawValue: string): string {
  let parsed: URL;

  try {
    parsed = new URL(rawValue);
  } catch {
    throw new Error(`URL invalida: ${rawValue}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`URL invalida: ${rawValue}`);
  }

  return parsed.toString();
}

function parseDatabasePath(rawValue: string): string {
  const resolvedPath = path.isAbsolute(rawValue) ? rawValue : path.resolve(process.cwd(), rawValue);
  const parentDir = path.dirname(resolvedPath);

  if (!fs.existsSync(parentDir)) {
    throw new Error(`No existe el directorio padre: ${parentDir}`);
  }

  return resolvedPath;
}

export async function runConfigCommand(args: string[]): Promise<void> {
  const [key, rawValue] = args;

  if (key === 'show') {
    showConfig();
    return;
  }

  if (!key || !rawValue) {
    throw new Error('Uso: orgmrnc config <show|url-duckdb|url-zip|path-duck> [valor]');
  }

  const current = loadConfig() ?? {};

  if (key === 'url-duckdb') {
    const duckdbUrl = parseHttpUrl(rawValue);
    saveConfig({
      ...current,
      duckdbUrl,
      updateSource:
        current.updateSource?.type === 'zip-url' && current.zipUrl
          ? current.updateSource
          : { type: 'duckdb-url', url: duckdbUrl }
    });
    process.stdout.write(`orgmrnc config\nDuckDB URL guardada: ${duckdbUrl}\n`);
    return;
  }

  if (key === 'url-zip') {
    const zipUrl = parseHttpUrl(rawValue);
    saveConfig({ ...current, zipUrl, updateSource: { type: 'zip-url', url: zipUrl } });
    process.stdout.write(`orgmrnc config\nZIP URL guardada: ${zipUrl}\n`);
    return;
  }

  if (key === 'path-duck') {
    const databasePath = parseDatabasePath(rawValue);
    saveConfig({ ...current, pathDuck: databasePath, databasePath });
    process.stdout.write(`orgmrnc config\nRuta DuckDB guardada: ${databasePath}\n`);
    return;
  }

  throw new Error(`Clave de config no soportada: ${key}`);
}
