#!/usr/bin/env node

// src/index.tsx
import { render } from "ink";

// src/cli/ui/components/App.tsx
import { useState as useState4 } from "react";
import { Box as Box6 } from "ink";

// src/config.ts
import path from "path";
import fs from "fs";
import os from "os";
var CONFIG_DIR = path.join(os.homedir(), ".config", "orgmrnc");
var CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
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
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function saveConfig(config) {
  ensureConfigDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8");
}
function hasValidDatabase() {
  const cfg = loadConfig();
  const p = cfg?.databasePath;
  if (!p) return false;
  const resolved = path.isAbsolute(p) ? p : path.resolve(os.homedir(), p);
  return fs.existsSync(resolved);
}

// src/cli/ui/components/screens/MainScreen.tsx
import { useState, useEffect, useCallback, useMemo as useMemo3 } from "react";
import { Box as Box4, Text as Text3, useInput, useApp } from "ink";
import clipboard from "clipboardy";

// src/cli/ui/components/common/SearchBar.tsx
import { Box } from "ink";
import TextInput from "ink-text-input";
import { jsx } from "react/jsx-runtime";
var SearchBar = ({
  value,
  onChange,
  placeholder = "Buscar por RNC o raz\xF3n social...",
  focused = true
}) => /* @__PURE__ */ jsx(Box, { borderStyle: "single", borderColor: "cyan", paddingX: 1, paddingY: 0, children: /* @__PURE__ */ jsx(
  TextInput,
  {
    value,
    onChange,
    placeholder,
    focus: focused,
    showCursor: focused
  }
) });

// src/cli/ui/components/common/EstadoSelect.tsx
import { useMemo } from "react";
import { Box as Box2, Text } from "ink";
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
var ESTADOS = [
  { label: "ACTIVO", value: "ACTIVO" },
  { label: "SUSPENDIDO", value: "SUSPENDIDO" }
];
var EstadoSelect = ({ value }) => {
  const selectedIndex = useMemo(
    () => ESTADOS.findIndex((e) => e.value === value),
    [value]
  );
  return /* @__PURE__ */ jsxs(Box2, { flexDirection: "row", gap: 1, children: [
    /* @__PURE__ */ jsx2(Text, { dimColor: true, children: "Estado:" }),
    ESTADOS.map((item, index) => /* @__PURE__ */ jsx2(Box2, { children: /* @__PURE__ */ jsxs(
      Text,
      {
        color: index === selectedIndex ? "green" : void 0,
        inverse: index === selectedIndex,
        children: [
          index === selectedIndex ? " \u276F " : " ",
          item.label,
          index === selectedIndex ? " " : " "
        ]
      }
    ) }, item.value))
  ] });
};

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
var ResultsTable = React2.memo(
  function ResultsTable2({ rows, selectedIndex }) {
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
          truncate(
            row.economic_activity ?? "",
            COLS.actividad
          ).padEnd(COLS.actividad),
          truncate(row.status ?? "", COLS.estado).padEnd(COLS.estado)
        ] }) }, `${row.rnc}-${actualIndex}`);
      }) })
    ] });
  }
);

// src/data/db.ts
import path2 from "path";
import fs2 from "fs";
import os2 from "os";
import { fileURLToPath } from "url";
var __dirname = path2.dirname(fileURLToPath(import.meta.url));
var RELATIVE_DB = path2.join("csv2duck", "apps", "tui", "data", "rnc.duckdb");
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
  if (envPath) return path2.resolve(envPath);
  const cfg = loadConfig();
  if (cfg?.databasePath) {
    const p = cfg.databasePath;
    return path2.isAbsolute(p) ? p : path2.resolve(os2.homedir(), p);
  }
  const fromCwd = path2.join(process.cwd(), RELATIVE_DB);
  if (fs2.existsSync(fromCwd)) return fromCwd;
  const fromCwdParent = path2.join(process.cwd(), "..", RELATIVE_DB);
  if (fs2.existsSync(fromCwdParent)) return fromCwdParent;
  const fromDist2 = path2.join(__dirname, "..", "..", RELATIVE_DB);
  const fromDist3 = path2.join(__dirname, "..", "..", "..", RELATIVE_DB);
  if (fs2.existsSync(fromDist2)) return fromDist2;
  if (fs2.existsSync(fromDist3)) return fromDist3;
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

// src/cli/ui/components/screens/MainScreen.tsx
import { jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var PAGE_SIZE = 20;
function rowToClipboardText(row) {
  return [row.rnc, row.legal_name, row.economic_activity ?? "", row.status ?? ""].join("	");
}
var MainScreen = () => {
  const { exit } = useApp();
  const [query, setQuery] = useState("");
  const [estado, setEstado] = useState("ACTIVO");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentRows = useMemo3(
    () => results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [results, page]
  );
  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await searchRnc(query, estado);
      setResults(rows);
      setPage(0);
      setSelectedIndex(0);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [query, estado]);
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
      /* @__PURE__ */ jsx4(SearchBar, { value: query, onChange: setQuery, focused: true }),
      /* @__PURE__ */ jsx4(EstadoSelect, { value: estado, onChange: setEstado })
    ] }),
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
import path4 from "path";
import fs4 from "fs";

// src/data/download.ts
import fs3 from "fs";
import path3 from "path";
async function downloadToConfig(url, filename) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`Error al descargar: ${res.status} ${res.statusText} \u2014 ${url}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const dir = getConfigDir();
  const name = filename ?? (path3.basename(new URL(url).pathname) || "rnc.duckdb");
  const dest = path3.join(dir, name);
  fs3.writeFileSync(dest, buffer);
  return dest;
}

// src/cli/ui/components/common/PathInput.tsx
import { useState as useState2, useEffect as useEffect2 } from "react";
import { Text as Text4, useInput as useInput2 } from "ink";
import chalk from "chalk";
import clipboard2 from "clipboardy";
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
function isUrl(s) {
  const t = s.trim();
  return t.startsWith("http://") || t.startsWith("https://");
}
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
        ensureConfigDir();
        let dbPath;
        if (isUrl(trimmed)) {
          dbPath = await downloadToConfig(trimmed);
          setMessage(`Descargado en ${dbPath}`);
        } else {
          dbPath = path4.isAbsolute(trimmed) ? trimmed : path4.resolve(process.cwd(), trimmed);
          if (!fs4.existsSync(dbPath)) {
            setStatus("error");
            setMessage(`No existe el archivo: ${dbPath}`);
            return;
          }
        }
        saveConfig({ databasePath: dbPath });
        setStatus("ok");
        setMessage(`Config guardada. Base de datos: ${dbPath}`);
        setTimeout(() => onDone(), 800);
      } catch (e) {
        setStatus("error");
        setMessage(e instanceof Error ? e.message : String(e));
      }
    })();
  };
  return /* @__PURE__ */ jsxs4(Box5, { flexDirection: "column", padding: 1, children: [
    /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { bold: true, color: "cyan", children: "orgmrnc \u2014 Configuraci\xF3n" }) }),
    /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { children: "URL o ruta al archivo .duckdb (Enter para confirmar):" }) }),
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
        placeholder: "https://ejemplo.com/rnc.duckdb  o  /ruta/local/rnc.duckdb",
        focus: status === "idle"
      }
    ) }),
    status === "downloading" && /* @__PURE__ */ jsx6(Box5, { marginBottom: 1, children: /* @__PURE__ */ jsx6(Text5, { dimColor: true, children: "Descargando / guardando..." }) }),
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

// src/index.tsx
import { jsx as jsx8 } from "react/jsx-runtime";
render(/* @__PURE__ */ jsx8(App, {}), { exitOnCtrlC: false });
