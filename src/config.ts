import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const CONFIG_DIR = path.join(os.homedir(), ".config", "orgmrnc");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

export interface OrgmrncConfig {
  databasePath?: string;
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
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    return JSON.parse(raw) as OrgmrncConfig;
  } catch {
    return null;
  }
}

export function saveConfig(config: OrgmrncConfig): void {
  ensureConfigDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8");
}

export function hasValidDatabase(): boolean {
  const cfg = loadConfig();
  const p = cfg?.databasePath;
  if (!p) return false;
  const resolved = path.isAbsolute(p) ? p : path.resolve(os.homedir(), p);
  return fs.existsSync(resolved);
}
