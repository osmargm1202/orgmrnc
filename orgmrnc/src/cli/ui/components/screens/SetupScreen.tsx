import React, { useState } from "react";
import { Box, Text, useApp } from "ink";
import path from "node:path";
import fs from "node:fs";
import { saveConfig, ensureConfigDir } from "../../../../config";
import { downloadToConfig } from "../../../../data/download";
import { PathInput } from "../common/PathInput";

function isUrl(s: string): boolean {
  const t = s.trim();
  return t.startsWith("http://") || t.startsWith("https://");
}

export interface SetupScreenProps {
  onDone: () => void;
}

/** Pantalla inicial: pide URL o ruta al .duckdb, guarda en ~/.config/orgmrnc/config.json */
export const SetupScreen: React.FC<SetupScreenProps> = ({ onDone }) => {
  const { exit } = useApp();
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"idle" | "downloading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleSubmit = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || status !== "idle") return;
    setStatus("downloading");
    setMessage("");
    (async () => {
      try {
        ensureConfigDir();
        let dbPath: string;
        if (isUrl(trimmed)) {
          dbPath = await downloadToConfig(trimmed);
          setMessage(`Descargado en ${dbPath}`);
        } else {
          dbPath = path.isAbsolute(trimmed) ? trimmed : path.resolve(process.cwd(), trimmed);
          if (!fs.existsSync(dbPath)) {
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

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          orgmrnc — Configuración
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text>URL o ruta al archivo .duckdb (Enter para confirmar):</Text>
      </Box>
      <Box marginBottom={1} borderStyle="single" borderColor="cyan" paddingX={1} paddingY={0}>
        <PathInput
          value={value}
          onChange={(v) => {
            setValue(v);
            if (status === "error") {
              setStatus("idle");
              setMessage("");
            }
          }}
          onSubmit={handleSubmit}
          onExit={exit}
          placeholder="https://ejemplo.com/rnc.duckdb  o  /ruta/local/rnc.duckdb"
          focus={status === "idle"}
        />
      </Box>
      {status === "downloading" && (
        <Box marginBottom={1}>
          <Text dimColor>Descargando / guardando...</Text>
        </Box>
      )}
      {status === "ok" && (
        <Box marginBottom={1}>
          <Text color="green">{message}</Text>
        </Box>
      )}
      {status === "error" && (
        <Box marginBottom={1}>
          <Text color="red">{message}</Text>
        </Box>
      )}
      <Box marginTop={1} borderStyle="single" borderColor="gray" padding={1}>
        <Text dimColor>←→ Cursor • Backspace borrar • Ctrl+Shift+V pegar • Enter Confirmar • Ctrl+C Salir</Text>
      </Box>
    </Box>
  );
};
