#!/usr/bin/env node

// src/index.tsx
import { render } from "ink";

// src/cli/config.ts
import fs2 from "fs";
import path2 from "path";

// src/config.ts
import fs from "fs";
import os from "os";
import path from "path";
var CONFIG_DIR = path.join(os.homedir(), ".config", "orgmrnc");
var CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
var DEFAULT_ZIP_URL = "https://dgii.gov.do/app/WebApps/Consultas/RNC/RNC_CONTRIBUYENTES.zip";
function normalizeConfig(config) {
  const pathDuck = config.pathDuck ?? config.databasePath;
  const duckdbUrl = config.duckdbUrl ?? (config.updateSource?.type === "duckdb-url" ? config.updateSource.url : void 0);
  const zipUrl = config.zipUrl ?? (config.updateSource?.type === "zip-url" ? config.updateSource.url : void 0) ?? DEFAULT_ZIP_URL;
  const updateSource = zipUrl ? { type: "zip-url", url: zipUrl } : duckdbUrl ? { type: "duckdb-url", url: duckdbUrl } : void 0;
  return {
    ...config,
    databasePath: pathDuck,
    pathDuck,
    duckdbUrl,
    zipUrl,
    updateSource
  };
}
function readConfigFile() {
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function getConfigPath() {
  return CONFIG_FILE;
}
function getConfigDir() {
  return CONFIG_DIR;
}
function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}
function loadConfig() {
  ensureConfigDir();
  const raw = readConfigFile();
  return raw ? normalizeConfig(raw) : null;
}
function initializeConfig() {
  ensureConfigDir();
  const current = readConfigFile();
  const normalized = normalizeConfig(current ?? {});
  if (!current || current.zipUrl !== normalized.zipUrl || current.updateSource?.type !== normalized.updateSource?.type || current.updateSource?.url !== normalized.updateSource?.url) {
    saveConfig(normalized);
  }
  return normalized;
}
function saveConfig(config) {
  ensureConfigDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(normalizeConfig(config), null, 2), "utf-8");
}
function getConfiguredDatabasePath(config) {
  return config?.pathDuck ?? config?.databasePath;
}
function getSavedDuckDbUrl(config) {
  return config?.duckdbUrl ?? (config?.updateSource?.type === "duckdb-url" ? config.updateSource.url : void 0);
}
function getSavedZipUrl(config) {
  return config?.zipUrl ?? (config?.updateSource?.type === "zip-url" ? config.updateSource.url : void 0);
}
function getPreferredUpdateSource(config) {
  const zipUrl = getSavedZipUrl(config);
  if (zipUrl) {
    return { type: "zip-url", url: zipUrl };
  }
  const duckdbUrl = getSavedDuckDbUrl(config);
  if (duckdbUrl) {
    return { type: "duckdb-url", url: duckdbUrl };
  }
  return void 0;
}
function resolveDatabasePath(databasePath) {
  return path.isAbsolute(databasePath) ? databasePath : path.resolve(os.homedir(), databasePath);
}
function hasValidDatabase() {
  const cfg = loadConfig();
  const p = getConfiguredDatabasePath(cfg);
  if (!p) return false;
  const resolved = resolveDatabasePath(p);
  return fs.existsSync(resolved);
}

// src/cli/config.ts
function formatConfigValue(value) {
  return value && value.trim() ? value : "(sin configurar)";
}
function showConfig() {
  const config = loadConfig() ?? {};
  const lines = [
    "orgmrnc config",
    `Archivo: ${getConfigPath()}`,
    `DuckDB URL: ${formatConfigValue(config.duckdbUrl)}`,
    `ZIP URL: ${formatConfigValue(config.zipUrl)}`,
    `Ruta DuckDB: ${formatConfigValue(config.pathDuck ?? config.databasePath)}`,
    `Fuente update: ${config.updateSource ? `${config.updateSource.type} (${config.updateSource.url})` : "(sin configurar)"}`,
    `Ultima actualizacion: ${formatConfigValue(config.lastUpdatedAt)}`
  ];
  process.stdout.write(`${lines.join("\n")}
`);
}
function parseHttpUrl(rawValue) {
  let parsed;
  try {
    parsed = new URL(rawValue);
  } catch {
    throw new Error(`URL invalida: ${rawValue}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`URL invalida: ${rawValue}`);
  }
  return parsed.toString();
}
function parseDatabasePath(rawValue) {
  const resolvedPath = path2.isAbsolute(rawValue) ? rawValue : path2.resolve(process.cwd(), rawValue);
  const parentDir = path2.dirname(resolvedPath);
  if (!fs2.existsSync(parentDir)) {
    throw new Error(`No existe el directorio padre: ${parentDir}`);
  }
  return resolvedPath;
}
async function runConfigCommand(args) {
  const [key, rawValue] = args;
  if (key === "show") {
    showConfig();
    return;
  }
  if (!key || !rawValue) {
    throw new Error("Uso: orgmrnc config <show|url-duckdb|url-zip|path-duck> [valor]");
  }
  const current = loadConfig() ?? {};
  if (key === "url-duckdb") {
    const duckdbUrl = parseHttpUrl(rawValue);
    saveConfig({
      ...current,
      duckdbUrl,
      updateSource: current.updateSource?.type === "zip-url" && current.zipUrl ? current.updateSource : { type: "duckdb-url", url: duckdbUrl }
    });
    process.stdout.write(`orgmrnc config
DuckDB URL guardada: ${duckdbUrl}
`);
    return;
  }
  if (key === "url-zip") {
    const zipUrl = parseHttpUrl(rawValue);
    saveConfig({ ...current, zipUrl, updateSource: { type: "zip-url", url: zipUrl } });
    process.stdout.write(`orgmrnc config
ZIP URL guardada: ${zipUrl}
`);
    return;
  }
  if (key === "path-duck") {
    const databasePath = parseDatabasePath(rawValue);
    saveConfig({ ...current, pathDuck: databasePath, databasePath });
    process.stdout.write(`orgmrnc config
Ruta DuckDB guardada: ${databasePath}
`);
    return;
  }
  throw new Error(`Clave de config no soportada: ${key}`);
}

// src/data/update.ts
import { spawn } from "child_process";
import fs4 from "fs";
import path4 from "path";

// src/data/download.ts
import fs3 from "fs";
import path3 from "path";
async function downloadToPath(url, outputPath) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`Error al descargar: ${res.status} ${res.statusText} \u2014 ${url}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  fs3.mkdirSync(path3.dirname(outputPath), { recursive: true });
  fs3.writeFileSync(outputPath, buffer);
  return outputPath;
}

// src/data/update.ts
var DEFAULT_DB_NAME = "rnc.duckdb";
var STALE_AFTER_DAYS = 30;
var DAY_MS = 24 * 60 * 60 * 1e3;
var HOUR_MS = 60 * 60 * 1e3;
function isUrl(value) {
  return value.startsWith("http://") || value.startsWith("https://");
}
function isZipUrl(value) {
  try {
    const pathname = new URL(value).pathname.toLowerCase();
    return pathname.endsWith(".zip");
  } catch {
    return false;
  }
}
function getManagedDatabasePath(existingPath) {
  if (existingPath) {
    return resolveDatabasePath(existingPath);
  }
  return path4.join(getConfigDir(), DEFAULT_DB_NAME);
}
function saveManagedConfig(next) {
  const current = loadConfig() ?? {};
  saveConfig({ ...current, ...next });
}
function assertReplaceableDatabaseTarget(databasePath) {
  if (!fs4.existsSync(databasePath)) {
    return;
  }
  const stat = fs4.lstatSync(databasePath);
  if (!stat.isFile() && !stat.isSymbolicLink()) {
    throw new Error(`La ruta configurada no es un archivo DuckDB removible: ${databasePath}`);
  }
}
function getTemporaryDatabasePath(databasePath) {
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return path4.join(path4.dirname(databasePath), `.${path4.basename(databasePath)}.${suffix}.tmp`);
}
function cleanupTemporaryFile(filePath) {
  try {
    fs4.rmSync(filePath, { force: true });
  } catch {
  }
}
async function replaceDatabaseFromTemporaryFile(databasePath, buildTempFile) {
  const directory = path4.dirname(databasePath);
  fs4.mkdirSync(directory, { recursive: true });
  assertReplaceableDatabaseTarget(databasePath);
  const tempPath = getTemporaryDatabasePath(databasePath);
  let replaced = false;
  try {
    await buildTempFile(tempPath);
    assertReplaceableDatabaseTarget(databasePath);
    fs4.renameSync(tempPath, databasePath);
    replaced = true;
  } finally {
    if (!replaced) {
      cleanupTemporaryFile(tempPath);
    }
  }
}
function runCsv2DuckIngest(source, output) {
  return new Promise((resolve, reject) => {
    const child = spawn("csv2duck", ["ingest", "--source", source, "--output", output], {
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      if (error.code === "ENOENT") {
        reject(new Error("No se encontro `csv2duck`. Instala la herramienta con `cargo install csv2duck`."));
        return;
      }
      reject(error);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      const detail = stderr.trim();
      reject(new Error(detail ? `csv2duck fallo: ${detail}` : `csv2duck termino con codigo ${code ?? "desconocido"}.`));
    });
  });
}
function getDatabaseTimestamp(config) {
  if (!config?.databasePath) return null;
  if (config.lastUpdatedAt) {
    const parsed = new Date(config.lastUpdatedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  const databasePath = resolveDatabasePath(config.databasePath);
  if (!fs4.existsSync(databasePath)) return null;
  return fs4.statSync(databasePath).mtime;
}
function getDatabaseAgeInfo(config = loadConfig()) {
  const timestamp = getDatabaseTimestamp(config);
  if (!timestamp) return null;
  const checkedAt = /* @__PURE__ */ new Date();
  const ageMs = Math.max(0, checkedAt.getTime() - timestamp.getTime());
  const days = Math.floor(ageMs / DAY_MS);
  const hours = Math.floor(ageMs / HOUR_MS);
  const label = days >= 1 ? `${days} dia${days === 1 ? "" : "s"}` : `${Math.max(1, hours)} hora${hours === 1 ? "" : "s"}`;
  return {
    ageMs,
    label,
    isStale: ageMs >= STALE_AFTER_DAYS * DAY_MS,
    checkedAt
  };
}
async function configureDatabaseSource(rawSource) {
  const source = rawSource.trim();
  if (!source) {
    throw new Error("Debes indicar una URL o ruta valida.");
  }
  ensureConfigDir();
  if (!isUrl(source)) {
    const databasePath2 = path4.isAbsolute(source) ? source : path4.resolve(process.cwd(), source);
    if (!fs4.existsSync(databasePath2)) {
      throw new Error(`No existe el archivo: ${databasePath2}`);
    }
    saveManagedConfig({
      pathDuck: databasePath2,
      databasePath: databasePath2,
      lastUpdatedAt: new Date(fs4.statSync(databasePath2).mtime).toISOString()
    });
    return {
      databasePath: databasePath2,
      message: `Config guardada. Base de datos: ${databasePath2}`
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
      updateSource: { type: "zip-url", url: source },
      lastUpdatedAt: (/* @__PURE__ */ new Date()).toISOString()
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
    updateSource: { type: "duckdb-url", url: source },
    lastUpdatedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  return {
    databasePath,
    message: `Descargado en ${databasePath}`
  };
}
async function updateDatabaseFromSavedSource(onProgress) {
  onProgress?.("Cargando configuracion");
  const config = initializeConfig();
  const source = getPreferredUpdateSource(config);
  if (!source?.url) {
    throw new Error(
      "No hay URL guardada para actualizar la base. Vuelve a configurar `orgmrnc` usando una URL remota."
    );
  }
  onProgress?.("Preparando base de datos destino");
  const databasePath = getManagedDatabasePath(getConfiguredDatabasePath(config));
  if (source.type === "zip-url") {
    onProgress?.("Procesando ZIP con csv2duck");
    await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
      await runCsv2DuckIngest(source.url, tempPath);
    });
    onProgress?.("Guardando configuracion");
    saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: (/* @__PURE__ */ new Date()).toISOString() });
    return {
      databasePath,
      message: `Base regenerada desde ZIP y guardada en ${databasePath}`
    };
  }
  onProgress?.("Descargando DuckDB");
  await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
    await downloadToPath(source.url, tempPath);
  });
  onProgress?.("Guardando configuracion");
  saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  return {
    databasePath,
    message: `Base descargada nuevamente en ${databasePath}`
  };
}
async function downloadDatabaseFromSavedDuckDbUrl() {
  const config = loadConfig();
  const duckdbUrl = getSavedDuckDbUrl(config);
  if (!duckdbUrl) {
    throw new Error("No hay URL DuckDB guardada. Usa `orgmrnc config url-duckdb <URL>` primero.");
  }
  const databasePath = getManagedDatabasePath(getConfiguredDatabasePath(config));
  await replaceDatabaseFromTemporaryFile(databasePath, async (tempPath) => {
    await downloadToPath(duckdbUrl, tempPath);
  });
  saveManagedConfig({ pathDuck: databasePath, databasePath, lastUpdatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  return {
    databasePath,
    message: `Base descargada desde la URL DuckDB guardada en ${databasePath}`
  };
}

// src/cli/download.ts
async function runDownloadCommand() {
  const result = await downloadDatabaseFromSavedDuckDbUrl();
  process.stdout.write(`orgmrnc download
${result.message}
`);
}

// src/cli/help.ts
var HELP_TEXT = [
  "orgmrnc",
  "Uso: orgmrnc <comando> [opciones]",
  "",
  "Comandos:",
  "  help                 Muestra esta ayuda.",
  "  find                 Abre la TUI de busqueda RNC.",
  "  config show          Muestra la configuracion persistente.",
  "  config <clave> <valor>  Guarda configuracion persistente.",
  "  download             Descarga la base DuckDB guardada.",
  "  update               Actualiza la base desde la fuente guardada.",
  "",
  "Claves de config:",
  "  url-duckdb           URL de descarga directa del .duckdb",
  "  url-zip              URL del ZIP fuente para reconstruccion",
  "  path-duck            Ruta local del archivo DuckDB",
  "",
  "Opciones:",
  "  -h, --help           Muestra esta ayuda."
].join("\n");
function getHelpText() {
  return HELP_TEXT;
}
function showHelp() {
  process.stdout.write(`${HELP_TEXT}
`);
}

// src/cli/ui/components/App.tsx
import { useState as useState4 } from "react";
import { Box as Box6 } from "ink";

// src/cli/ui/components/screens/MainScreen.tsx
import clipboard from "clipboardy";
import { useCallback, useEffect, useMemo as useMemo3, useState } from "react";
import { Box as Box4, Text as Text3, useApp, useInput } from "ink";

// src/data/db.ts
import fs5 from "fs";
import path5 from "path";
import { fileURLToPath } from "url";
var __dirname = path5.dirname(fileURLToPath(import.meta.url));
var RELATIVE_DB = path5.join("csv2duck", "apps", "tui", "data", "rnc.duckdb");
var DUCKDB_HELP = `
El m\xF3dulo nativo de DuckDB no est\xE1 disponible (no se descarg\xF3/compli\xF3 el .node).

Opciones:
  1. Usar Node 20 LTS (el paquete duckdb tiene binarios para Node 18\u201322):
     nvm use 20   # o nvm install 20
     npm install
  2. Recompilar con herramientas de build:
     npm rebuild duckdb
     (requiere: build-essential, python3, node-gyp)
`;
function getDbPath() {
  const envPath = process.env.RNC_DB_PATH;
  if (envPath) return path5.resolve(envPath);
  const cfg = loadConfig();
  const configuredPath = getConfiguredDatabasePath(cfg);
  if (configuredPath) {
    return resolveDatabasePath(configuredPath);
  }
  const fromCwd = path5.join(process.cwd(), RELATIVE_DB);
  if (fs5.existsSync(fromCwd)) return fromCwd;
  const fromCwdParent = path5.join(process.cwd(), "..", RELATIVE_DB);
  if (fs5.existsSync(fromCwdParent)) return fromCwdParent;
  const fromDist2 = path5.join(__dirname, "..", "..", RELATIVE_DB);
  const fromDist3 = path5.join(__dirname, "..", "..", "..", RELATIVE_DB);
  if (fs5.existsSync(fromDist2)) return fromDist2;
  if (fs5.existsSync(fromDist3)) return fromDist3;
  return fromDist2;
}
function getDuckDbConstructor() {
  return new Promise((resolve, reject) => {
    try {
      import("duckdb").then((mod) => {
        const DuckDb = mod.default?.Database ?? mod.Database;
        if (typeof DuckDb !== "function") {
          reject(new Error("DuckDB: Database no es un constructor (comprueba importaci\xF3n ESM/CJS)."));
          return;
        }
        resolve(DuckDb);
      }).catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("duckdb.node") || msg.includes("MODULE_NOT_FOUND")) {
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
function openDb() {
  return getDuckDbConstructor().then((Database) => {
    return new Promise((resolve, reject) => {
      const dbPath = getDbPath();
      const db = new Database(dbPath, (err) => {
        if (err) reject(err);
        else resolve(db);
      });
    });
  });
}
function runAll(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, ...params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows ?? []);
    });
  });
}
function searchWords(term) {
  return term.trim().split(/\s+/).map((w) => w.trim()).filter((w) => w.length > 0);
}
async function searchRnc(query, status) {
  const db = await openDb();
  try {
    const words = searchWords(query);
    const limit = 500;
    if (words.length === 0) {
      const sql2 = `SELECT rnc, legal_name, economic_activity, status
        FROM rnc_records WHERE status = ? LIMIT ?`;
      return runAll(db, sql2, [status, limit]);
    }
    const conditions = words.map(() => "(legal_name ILIKE ? OR rnc LIKE ?)").join(" AND ");
    const sql = `SELECT rnc, legal_name, economic_activity, status
      FROM rnc_records
      WHERE ${conditions} AND status = ?
      LIMIT ?`;
    const patterns = words.flatMap((w) => {
      const p = `%${w}%`;
      return [p, p];
    });
    const params = [...patterns, status, limit];
    return runAll(db, sql, params);
  } finally {
    db.close();
  }
}

// src/cli/ui/components/common/EstadoSelect.tsx
import { useMemo } from "react";
import { Box, Text } from "ink";
import { jsx, jsxs } from "react/jsx-runtime";
var ESTADOS = [
  { label: "ACTIVO", value: "ACTIVO" },
  { label: "SUSPENDIDO", value: "SUSPENDIDO" }
];
var EstadoSelect = ({ value }) => {
  const selectedIndex = useMemo(() => ESTADOS.findIndex((e) => e.value === value), [value]);
  return /* @__PURE__ */ jsxs(Box, { flexDirection: "row", gap: 1, children: [
    /* @__PURE__ */ jsx(Text, { dimColor: true, children: "Estado:" }),
    ESTADOS.map((item, index) => /* @__PURE__ */ jsx(Box, { children: /* @__PURE__ */ jsxs(Text, { color: index === selectedIndex ? "green" : void 0, inverse: index === selectedIndex, children: [
      index === selectedIndex ? " \u276F " : " ",
      item.label,
      index === selectedIndex ? " " : " "
    ] }) }, item.value))
  ] });
};

// src/cli/ui/components/common/SearchBar.tsx
import { Box as Box2 } from "ink";
import TextInput from "ink-text-input";
import { jsx as jsx2 } from "react/jsx-runtime";
var SearchBar = ({
  value,
  onChange,
  onSubmit,
  placeholder = "Buscar por RNC o raz\xF3n social...",
  focused = true
}) => /* @__PURE__ */ jsx2(Box2, { borderStyle: "single", borderColor: "cyan", paddingX: 1, paddingY: 0, children: /* @__PURE__ */ jsx2(
  TextInput,
  {
    value,
    onChange,
    onSubmit,
    placeholder,
    focus: focused,
    showCursor: focused
  }
) });

// src/cli/ui/components/parts/ResultsTable.tsx
import React2, { useMemo as useMemo2 } from "react";
import { Box as Box3, Text as Text2, useStdout } from "ink";
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
var COLS = {
  rnc: 12,
  razon: 36,
  actividad: 28,
  estado: 12
};
function truncate(s, max) {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "\u2026";
}
var ResultsTable = React2.memo(function ResultsTable2({ rows, selectedIndex }) {
  const { stdout } = useStdout();
  const terminalRows = stdout?.rows ?? 24;
  const headerLines = 6;
  const footerLines = 2;
  const visibleCount = Math.max(5, terminalRows - headerLines - footerLines);
  const { scrollOffset, visibleRows } = useMemo2(() => {
    const half = Math.floor(visibleCount / 2);
    let offset = Math.max(0, selectedIndex - half);
    const maxOffset = Math.max(0, rows.length - visibleCount);
    offset = Math.min(offset, maxOffset);
    return {
      scrollOffset: offset,
      visibleRows: rows.slice(offset, offset + visibleCount)
    };
  }, [rows, selectedIndex, visibleCount]);
  const header = /* @__PURE__ */ jsxs2(Box3, { flexDirection: "row", children: [
    /* @__PURE__ */ jsx3(Text2, { bold: true, color: "cyan", children: truncate("RNC", COLS.rnc).padEnd(COLS.rnc) }),
    /* @__PURE__ */ jsx3(Text2, { bold: true, color: "cyan", children: truncate("RAZON SOCIAL", COLS.razon).padEnd(COLS.razon) }),
    /* @__PURE__ */ jsx3(Text2, { bold: true, color: "cyan", children: truncate("ACTIVIDAD ECONOMICA", COLS.actividad).padEnd(COLS.actividad) }),
    /* @__PURE__ */ jsx3(Text2, { bold: true, color: "cyan", children: truncate("ESTADO", COLS.estado).padEnd(COLS.estado) })
  ] });
  return /* @__PURE__ */ jsxs2(Box3, { flexDirection: "column", marginTop: 1, children: [
    header,
    /* @__PURE__ */ jsx3(Box3, { marginTop: 0, flexDirection: "column", children: visibleRows.map((row, i) => {
      const actualIndex = scrollOffset + i;
      const isSelected = actualIndex === selectedIndex;
      return /* @__PURE__ */ jsx3(Box3, { children: /* @__PURE__ */ jsxs2(Text2, { inverse: isSelected, children: [
        truncate(row.rnc ?? "", COLS.rnc).padEnd(COLS.rnc),
        truncate(row.legal_name ?? "", COLS.razon).padEnd(COLS.razon),
        truncate(row.economic_activity ?? "", COLS.actividad).padEnd(COLS.actividad),
        truncate(row.status ?? "", COLS.estado).padEnd(COLS.estado)
      ] }) }, `${row.rnc}-${actualIndex}`);
    }) })
  ] });
});

// src/cli/ui/components/screens/MainScreen.tsx
import { jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var PAGE_SIZE = 20;
function rowToClipboardText(row) {
  return [row.rnc, row.legal_name, row.economic_activity ?? "", row.status ?? ""].join("	");
}
var MainScreen = () => {
  const { exit } = useApp();
  const [query, setQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [estado, setEstado] = useState("ACTIVO");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const databaseAgeInfo = useMemo3(() => getDatabaseAgeInfo(), []);
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentRows = useMemo3(() => results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), [results, page]);
  const handleQueryChange = useCallback((nextQuery) => {
    setQuery((previousQuery) => {
      if (nextQuery !== previousQuery && nextQuery.length >= previousQuery.length) {
        setSearchQuery(nextQuery);
      }
      return nextQuery;
    });
  }, []);
  const handleQuerySubmit = useCallback((nextQuery) => {
    setSearchQuery(nextQuery);
  }, []);
  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await searchRnc(searchQuery, estado);
      setResults(rows);
      setPage(0);
      setSelectedIndex(0);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [searchQuery, estado]);
  useEffect(() => {
    search();
  }, [search]);
  useEffect(() => {
    setSelectedIndex((i) => Math.min(i, Math.max(0, currentRows.length - 1)));
  }, [page, currentRows.length]);
  useInput((input, key) => {
    if (key.ctrl && input === "c") {
      exit();
      return;
    }
    if (key.ctrl && input === "a") {
      setEstado("ACTIVO");
      return;
    }
    if (key.ctrl && input === "s") {
      setEstado("SUSPENDIDO");
      return;
    }
    if (key.pageUp) {
      setPage((p) => Math.max(0, p - 1));
      setSelectedIndex(0);
      return;
    }
    if (key.pageDown) {
      setPage((p) => Math.min(totalPages - 1, p + 1));
      setSelectedIndex(0);
      return;
    }
    if (key.upArrow) {
      setSelectedIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (key.downArrow) {
      setSelectedIndex((i) => Math.min(currentRows.length - 1, i + 1));
      return;
    }
    if (key.return && currentRows.length > 0) {
      const row = currentRows[selectedIndex];
      if (row) {
        clipboard.write(rowToClipboardText(row)).then(
          () => {
            setCopyFeedback(true);
            setTimeout(() => setCopyFeedback(false), 1500);
          },
          () => {
          }
        );
      }
      return;
    }
  });
  return /* @__PURE__ */ jsxs3(Box4, { flexDirection: "column", padding: 1, children: [
    /* @__PURE__ */ jsx4(Box4, { marginBottom: 1, children: /* @__PURE__ */ jsx4(Text3, { bold: true, color: "cyan", children: "orgmrnc \u2014 B\xFAsqueda RNC" }) }),
    /* @__PURE__ */ jsxs3(Box4, { marginBottom: 1, flexDirection: "column", gap: 1, children: [
      /* @__PURE__ */ jsx4(SearchBar, { value: query, onChange: handleQueryChange, onSubmit: handleQuerySubmit, focused: true }),
      /* @__PURE__ */ jsx4(EstadoSelect, { value: estado, onChange: setEstado })
    ] }),
    databaseAgeInfo && /* @__PURE__ */ jsx4(Box4, { marginBottom: 1, borderStyle: "single", borderColor: "yellow", paddingX: 1, children: /* @__PURE__ */ jsx4(Text3, { color: "yellow", children: databaseAgeInfo.isStale ? `Base de datos desactualizada: tiene ${databaseAgeInfo.label}. Ejecuta orgmrnc update.` : `Aviso: la base actual tiene ${databaseAgeInfo.label}. Si quieres renovarla, usa orgmrnc update.` }) }),
    loading && /* @__PURE__ */ jsx4(Box4, { marginBottom: 1, children: /* @__PURE__ */ jsx4(Text3, { dimColor: true, children: "Buscando..." }) }),
    error && /* @__PURE__ */ jsx4(Box4, { marginBottom: 1, flexDirection: "column", borderColor: "red", borderStyle: "single", padding: 1, children: error.split("\n").map((line, i) => /* @__PURE__ */ jsx4(Text3, { color: "red", children: line }, i)) }),
    !loading && !error && /* @__PURE__ */ jsxs3(Box4, { flexDirection: "column", children: [
      /* @__PURE__ */ jsxs3(Text3, { dimColor: true, children: [
        "P\xE1gina ",
        page + 1,
        " de ",
        totalPages,
        " \u2022 ",
        results.length,
        " resultado",
        results.length !== 1 ? "s" : "",
        " (m\xE1x. ",
        PAGE_SIZE,
        " por p\xE1gina)"
      ] }),
      copyFeedback && /* @__PURE__ */ jsx4(Box4, { marginTop: 0, children: /* @__PURE__ */ jsx4(Text3, { color: "green", children: "\u2713 Copiado al portapapeles" }) }),
      /* @__PURE__ */ jsx4(ResultsTable, { rows: currentRows, selectedIndex })
    ] }),
    /* @__PURE__ */ jsx4(Box4, { marginTop: 1, borderStyle: "single", borderColor: "gray", padding: 1, children: /* @__PURE__ */ jsx4(Text3, { dimColor: true, children: "\u2191\u2193 Lista \u2022 PgUp/PgDown P\xE1gina \u2022 Enter Copiar \u2022 Ctrl+A ACTIVO \u2022 Ctrl+S SUSPENDIDO \u2022 Ctrl+C Salir" }) })
  ] });
};

// src/cli/ui/components/screens/SetupScreen.tsx
import { useState as useState3 } from "react";
import { Box as Box5, Text as Text5, useApp as useApp2 } from "ink";

// src/cli/ui/components/common/PathInput.tsx
import chalk from "chalk";
import clipboard2 from "clipboardy";
import { useEffect as useEffect2, useState as useState2 } from "react";
import { Text as Text4, useInput as useInput2 } from "ink";
import { jsx as jsx5 } from "react/jsx-runtime";
var PathInput = ({
  value: originalValue,
  onChange,
  onSubmit,
  onExit,
  placeholder = "",
  focus = true
}) => {
  const [state, setState] = useState2({
    cursorOffset: (originalValue || "").length
  });
  const { cursorOffset } = state;
  useEffect2(() => {
    if (!focus) return;
    const newValue = originalValue || "";
    setState((prev) => ({
      cursorOffset: Math.min(prev.cursorOffset, newValue.length)
    }));
  }, [originalValue, focus]);
  useInput2(
    (input, key) => {
      if (key.ctrl && input === "c") {
        onExit?.();
        return;
      }
      if (key.upArrow || key.downArrow || key.tab || key.shift && key.tab) {
        return;
      }
      if (key.return) {
        onSubmit(originalValue);
        return;
      }
      let nextCursorOffset = cursorOffset;
      let nextValue = originalValue;
      if (key.leftArrow) {
        nextCursorOffset = Math.max(0, cursorOffset - 1);
      } else if (key.rightArrow) {
        nextCursorOffset = Math.min(originalValue.length, cursorOffset + 1);
      } else if (key.backspace || key.delete || input === "\x7F" || input === "\b") {
        if (cursorOffset > 0) {
          nextValue = originalValue.slice(0, cursorOffset - 1) + originalValue.slice(cursorOffset);
          nextCursorOffset = cursorOffset - 1;
        }
      } else if (key.ctrl && key.shift && (input === "v" || input === "V") || key.ctrl && input === "v") {
        try {
          const pasted = clipboard2.readSync();
          nextValue = originalValue.slice(0, cursorOffset) + pasted + originalValue.slice(cursorOffset);
          nextCursorOffset = cursorOffset + pasted.length;
        } catch {
        }
      } else if (input.length > 0) {
        nextValue = originalValue.slice(0, cursorOffset) + input + originalValue.slice(cursorOffset);
        nextCursorOffset = cursorOffset + input.length;
      }
      nextCursorOffset = Math.max(0, Math.min(nextCursorOffset, nextValue.length));
      setState({ cursorOffset: nextCursorOffset });
      if (nextValue !== originalValue) {
        onChange(nextValue);
      }
    },
    { isActive: focus }
  );
  const value = originalValue || "";
  let renderedValue = value;
  let renderedPlaceholder = placeholder ? chalk.grey(placeholder) : void 0;
  if (focus && value.length > 0) {
    renderedValue = "";
    for (let i = 0; i < value.length; i++) {
      renderedValue += i === cursorOffset ? chalk.inverse(value[i]) : value[i];
    }
    if (cursorOffset === value.length) {
      renderedValue += chalk.inverse(" ");
    }
  } else if (focus && placeholder) {
    renderedPlaceholder = chalk.inverse(placeholder[0] || " ") + chalk.grey(placeholder.slice(1));
  } else if (focus) {
    renderedValue = chalk.inverse(" ");
  }
  return /* @__PURE__ */ jsx5(Text4, { children: value.length > 0 ? renderedValue : renderedPlaceholder ?? renderedValue });
};

// src/cli/ui/components/screens/SetupScreen.tsx
import { jsx as jsx6, jsxs as jsxs4 } from "react/jsx-runtime";
var SetupScreen = ({ onDone }) => {
  const { exit } = useApp2();
  const [value, setValue] = useState3("");
  const [status, setStatus] = useState3("idle");
  const [message, setMessage] = useState3("");
  const handleSubmit = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed || status !== "idle") return;
    setStatus("downloading");
    setMessage("");
    (async () => {
      try {
        const result = await configureDatabaseSource(trimmed);
        setStatus("ok");
        setMessage(result.message);
        setTimeout(() => onDone(), 800);
      } catch (e) {
        setStatus("error");
        setMessage(e instanceof Error ? e.message : String(e));
      }
    })();
  };
  return /* @__PURE__ */ jsxs4(Box5, { flexDirection: "column", padding: 1, children: [
    /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { bold: true, color: "cyan", children: "orgmrnc \u2014 Configuraci\xF3n" }) }),
    /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { children: "URL o ruta al archivo .duckdb, o URL original del ZIP (Enter para confirmar):" }) }),
    /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, borderStyle: "single", borderColor: "cyan", paddingX: 1, paddingY: 0, children: /* @__PURE__ */ jsx6(
      PathInput,
      {
        value,
        onChange: (v) => {
          setValue(v);
          if (status === "error") {
            setStatus("idle");
            setMessage("");
          }
        },
        onSubmit: handleSubmit,
        onExit: exit,
        placeholder: "https://ejemplo.com/rnc.duckdb  |  https://ejemplo.com/rnc.zip  |  /ruta/local/rnc.duckdb",
        focus: status === "idle"
      }
    ) }),
    status === "downloading" && /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { dimColor: true, children: "Descargando / procesando..." }) }),
    status === "ok" && /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { color: "green", children: message }) }),
    status === "error" && /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { color: "red", children: message }) }),
    /* @__PURE__ */ jsx6(Box5, { marginTop: 1, borderStyle: "single", borderColor: "gray", padding: 1, children: /* @__PURE__ */ jsx6(Text5, { dimColor: true, children: "\u2190\u2192 Cursor \u2022 Backspace borrar \u2022 Ctrl+Shift+V pegar \u2022 Enter Confirmar \u2022 Ctrl+C Salir" }) })
  ] });
};

// src/cli/ui/components/App.tsx
import { jsx as jsx7 } from "react/jsx-runtime";
var App = () => {
  const [dbReady, setDbReady] = useState4(hasValidDatabase());
  return /* @__PURE__ */ jsx7(Box6, { flexDirection: "column", children: !dbReady ? /* @__PURE__ */ jsx7(SetupScreen, { onDone: () => setDbReady(true) }) : /* @__PURE__ */ jsx7(MainScreen, {}) });
};

// src/cli/update.ts
var SPINNER_FRAMES = ["|", "/", "-", "\\"];
var ProgressSpinner = class {
  frameIndex = 0;
  timer;
  text = "";
  lastLineLength = 0;
  start(initialText) {
    this.text = initialText;
    this.render();
    this.timer = setInterval(() => {
      this.render();
    }, 80);
  }
  update(text) {
    this.text = text;
    this.render();
  }
  stop(finalPrefix, finalText) {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = void 0;
    }
    const line = `${finalPrefix} ${finalText}`;
    process.stdout.write(`\r${line}${" ".repeat(Math.max(0, this.lastLineLength - line.length))}
`);
    this.lastLineLength = 0;
  }
  render() {
    const frame = SPINNER_FRAMES[this.frameIndex % SPINNER_FRAMES.length];
    this.frameIndex += 1;
    const line = `${frame} ${this.text}`;
    process.stdout.write(`\r${line}${" ".repeat(Math.max(0, this.lastLineLength - line.length))}`);
    this.lastLineLength = line.length;
  }
};
async function runUpdateCommand() {
  process.stdout.write("orgmrnc update\n");
  const spinner = new ProgressSpinner();
  spinner.start("Iniciando actualizacion");
  try {
    const result = await updateDatabaseFromSavedSource((step) => {
      spinner.update(step);
    });
    spinner.stop("ok", result.message);
  } catch (error) {
    spinner.stop("error", "Actualizacion interrumpida");
    throw error;
  }
}

// src/index.tsx
import { jsx as jsx8 } from "react/jsx-runtime";
async function main() {
  initializeConfig();
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help" || command === "-h") {
    showHelp();
    return;
  }
  if (command === "find") {
    render(/* @__PURE__ */ jsx8(App, {}), { exitOnCtrlC: false });
    return;
  }
  if (command === "update") {
    await runUpdateCommand();
    return;
  }
  if (command === "download") {
    await runDownloadCommand();
    return;
  }
  if (command === "config") {
    await runConfigCommand(args);
    return;
  }
  throw new Error(`Comando no soportado: ${command}

${getHelpText()}`);
}
main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}
`);
  process.exitCode = 1;
});
