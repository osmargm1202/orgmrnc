import { useStdout } from "ink";

export function useTerminalSize(defaults = { columns: 80, rows: 24 }) {
  const { stdout } = useStdout();
  return {
    columns: stdout?.columns ?? defaults.columns,
    rows: stdout?.rows ?? defaults.rows,
  };
}
