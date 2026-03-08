import clipboard from 'clipboardy';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { searchRnc } from '../../../../data/db';
import { getDatabaseAgeInfo } from '../../../../data/update';
import type { RncResult } from '../../types.js';
import type { EstadoFilter } from '../../types.js';
import { EstadoSelect } from '../common/EstadoSelect.js';
import { SearchBar } from '../common/SearchBar.js';
import { ResultsTable } from '../parts/ResultsTable.js';

const PAGE_SIZE = 20;

function rowToClipboardText(row: RncResult): string {
  return [row.rnc, row.legal_name, row.economic_activity ?? '', row.status ?? ''].join('\t');
}

export const MainScreen: React.FC = () => {
  const { exit } = useApp();
  const [query, setQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [estado, setEstado] = useState<EstadoFilter>('ACTIVO');
  const [results, setResults] = useState<RncResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const databaseAgeInfo = useMemo(() => getDatabaseAgeInfo(), []);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentRows = useMemo(() => results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), [results, page]);

  const handleQueryChange = useCallback((nextQuery: string) => {
    setQuery((previousQuery) => {
      if (nextQuery !== previousQuery && nextQuery.length >= previousQuery.length) {
        setSearchQuery(nextQuery);
      }
      return nextQuery;
    });
  }, []);

  const handleQuerySubmit = useCallback((nextQuery: string) => {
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
    if (key.ctrl && input === 'c') {
      exit();
      return;
    }
    if (key.ctrl && input === 'a') {
      setEstado('ACTIVO');
      return;
    }
    if (key.ctrl && input === 's') {
      setEstado('SUSPENDIDO');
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
          () => {}
        );
      }
      return;
    }
  });

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          orgmrnc — Búsqueda RNC
        </Text>
      </Box>

      <Box marginBottom={1} flexDirection="column" gap={1}>
        <SearchBar value={query} onChange={handleQueryChange} onSubmit={handleQuerySubmit} focused />
        <EstadoSelect value={estado} onChange={setEstado} />
      </Box>

      {databaseAgeInfo && (
        <Box marginBottom={1} borderStyle="single" borderColor="yellow" paddingX={1}>
          <Text color="yellow">
            {databaseAgeInfo.isStale
              ? `Base de datos desactualizada: tiene ${databaseAgeInfo.label}. Ejecuta orgmrnc update.`
              : `Aviso: la base actual tiene ${databaseAgeInfo.label}. Si quieres renovarla, usa orgmrnc update.`}
          </Text>
        </Box>
      )}

      {loading && (
        <Box marginBottom={1}>
          <Text dimColor>Buscando...</Text>
        </Box>
      )}

      {error && (
        <Box marginBottom={1} flexDirection="column" borderColor="red" borderStyle="single" padding={1}>
          {error.split('\n').map((line, i) => (
            <Text key={i} color="red">
              {line}
            </Text>
          ))}
        </Box>
      )}

      {!loading && !error && (
        <Box flexDirection="column">
          <Text dimColor>
            Página {page + 1} de {totalPages} • {results.length} resultado
            {results.length !== 1 ? 's' : ''} (máx. {PAGE_SIZE} por página)
          </Text>
          {copyFeedback && (
            <Box marginTop={0}>
              <Text color="green">✓ Copiado al portapapeles</Text>
            </Box>
          )}
          <ResultsTable rows={currentRows} selectedIndex={selectedIndex} />
        </Box>
      )}

      <Box marginTop={1} borderStyle="single" borderColor="gray" padding={1}>
        <Text dimColor>
          ↑↓ Lista • PgUp/PgDown Página • Enter Copiar • Ctrl+A ACTIVO • Ctrl+S SUSPENDIDO • Ctrl+C Salir
        </Text>
      </Box>
    </Box>
  );
};
