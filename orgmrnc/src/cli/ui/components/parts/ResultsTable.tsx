import React, { useMemo } from "react";
import { Box, Text, useStdout } from "ink";
import type { RncResult } from "../../types.js";

const COLS = {
  rnc: 12,
  razon: 36,
  actividad: 28,
  estado: 12,
} as const;

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

export interface ResultsTableProps {
  rows: RncResult[];
  selectedIndex: number;
}

export const ResultsTable: React.FC<ResultsTableProps> = React.memo(
  function ResultsTable({ rows, selectedIndex }) {
    const { stdout } = useStdout();
    const terminalRows = stdout?.rows ?? 24;
    const headerLines = 6;
    const footerLines = 2;
    const visibleCount = Math.max(5, terminalRows - headerLines - footerLines);

    const { scrollOffset, visibleRows } = useMemo(() => {
      const half = Math.floor(visibleCount / 2);
      let offset = Math.max(0, selectedIndex - half);
      const maxOffset = Math.max(0, rows.length - visibleCount);
      offset = Math.min(offset, maxOffset);
      return {
        scrollOffset: offset,
        visibleRows: rows.slice(offset, offset + visibleCount),
      };
    }, [rows, selectedIndex, visibleCount]);

    const header = (
      <Box flexDirection="row">
        <Text bold color="cyan">
          {truncate("RNC", COLS.rnc).padEnd(COLS.rnc)}
        </Text>
        <Text bold color="cyan">
          {truncate("RAZON SOCIAL", COLS.razon).padEnd(COLS.razon)}
        </Text>
        <Text bold color="cyan">
          {truncate("ACTIVIDAD ECONOMICA", COLS.actividad).padEnd(COLS.actividad)}
        </Text>
        <Text bold color="cyan">
          {truncate("ESTADO", COLS.estado).padEnd(COLS.estado)}
        </Text>
      </Box>
    );

    return (
      <Box flexDirection="column" marginTop={1}>
        {header}
        <Box marginTop={0} flexDirection="column">
          {visibleRows.map((row, i) => {
            const actualIndex = scrollOffset + i;
            const isSelected = actualIndex === selectedIndex;
            return (
              <Box key={`${row.rnc}-${actualIndex}`}>
                <Text inverse={isSelected}>
                  {truncate(row.rnc ?? "", COLS.rnc).padEnd(COLS.rnc)}
                  {truncate(row.legal_name ?? "", COLS.razon).padEnd(COLS.razon)}
                  {truncate(
                    row.economic_activity ?? "",
                    COLS.actividad
                  ).padEnd(COLS.actividad)}
                  {truncate(row.status ?? "", COLS.estado).padEnd(COLS.estado)}
                </Text>
              </Box>
            );
          })}
        </Box>
      </Box>
    );
  }
);
