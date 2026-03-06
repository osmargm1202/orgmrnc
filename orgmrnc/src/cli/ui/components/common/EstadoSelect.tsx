import React, { useMemo } from "react";
import { Box, Text } from "ink";
import type { EstadoFilter } from "../../types.js";

const ESTADOS: { label: string; value: EstadoFilter }[] = [
  { label: "ACTIVO", value: "ACTIVO" },
  { label: "SUSPENDIDO", value: "SUSPENDIDO" },
];

export interface EstadoSelectProps {
  value: EstadoFilter;
  onChange: (value: EstadoFilter) => void;
  focused?: boolean;
}

/** Selector de estado: ACTIVO | SUSPENDIDO. Cambiar con Ctrl+A (ACTIVO) o Ctrl+S (SUSPENDIDO). */
export const EstadoSelect: React.FC<EstadoSelectProps> = ({ value }) => {
  const selectedIndex = useMemo(
    () => ESTADOS.findIndex((e) => e.value === value),
    [value]
  );

  return (
    <Box flexDirection="row" gap={1}>
      <Text dimColor>Estado:</Text>
      {ESTADOS.map((item, index) => (
        <Box key={item.value}>
          <Text
            color={index === selectedIndex ? "green" : undefined}
            inverse={index === selectedIndex}
          >
            {index === selectedIndex ? " ❯ " : " "}
            {item.label}
            {index === selectedIndex ? " " : " "}
          </Text>
        </Box>
      ))}
    </Box>
  );
};
