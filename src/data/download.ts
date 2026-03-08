import fs from 'node:fs';
import path from 'node:path';
import { getConfigDir } from '../config.js';

export async function downloadToPath(url: string, outputPath: string): Promise<string> {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Error al descargar: ${res.status} ${res.statusText} — ${url}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, buffer);
  return outputPath;
}

/**
 * Descarga un archivo desde URL y lo guarda en ~/.config/orgmrnc/.
 * Devuelve la ruta absoluta del archivo guardado.
 */
export async function downloadToConfig(url: string, filename?: string): Promise<string> {
  const dir = getConfigDir();
  const name = filename ?? (path.basename(new URL(url).pathname) || 'rnc.duckdb');
  const dest = path.join(dir, name);
  return downloadToPath(url, dest);
}
