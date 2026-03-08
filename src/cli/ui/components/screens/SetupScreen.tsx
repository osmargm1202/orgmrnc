import React, { useState } from 'react';
import { Box, Text, useApp } from 'ink';
import { configureDatabaseSource } from '../../../../data/update';
import { PathInput } from '../common/PathInput';

export interface SetupScreenProps {
  onDone: () => void;
}

/** Pantalla inicial: pide URL o ruta al .duckdb, guarda en ~/.config/orgmrnc/config.json */
export const SetupScreen: React.FC<SetupScreenProps> = ({ onDone }) => {
  const { exit } = useApp();
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<'idle' | 'downloading' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || status !== 'idle') return;
    setStatus('downloading');
    setMessage('');
    (async () => {
      try {
        const result = await configureDatabaseSource(trimmed);
        setStatus('ok');
        setMessage(result.message);
        setTimeout(() => onDone(), 800);
      } catch (e) {
        setStatus('error');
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
        <Text>URL o ruta al archivo .duckdb, o URL original del ZIP (Enter para confirmar):</Text>
      </Box>
      <Box marginBottom={1} borderStyle="single" borderColor="cyan" paddingX={1} paddingY={0}>
        <PathInput
          value={value}
          onChange={(v) => {
            setValue(v);
            if (status === 'error') {
              setStatus('idle');
              setMessage('');
            }
          }}
          onSubmit={handleSubmit}
          onExit={exit}
          placeholder="https://ejemplo.com/rnc.duckdb  |  https://ejemplo.com/rnc.zip  |  /ruta/local/rnc.duckdb"
          focus={status === 'idle'}
        />
      </Box>
      {status === 'downloading' && (
        <Box marginBottom={1}>
          <Text dimColor>Descargando / procesando...</Text>
        </Box>
      )}
      {status === 'ok' && (
        <Box marginBottom={1}>
          <Text color="green">{message}</Text>
        </Box>
      )}
      {status === 'error' && (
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
