import React from 'react';
import { Box } from 'ink';
import TextInput from 'ink-text-input';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  focused?: boolean;
}

/** Barra de búsqueda con recuadro. Usa ink-text-input (backspace, delete, cursor). */
export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder = 'Buscar por RNC o razón social...',
  focused = true
}) => (
  <Box borderStyle="single" borderColor="cyan" paddingX={1} paddingY={0}>
    <TextInput
      value={value}
      onChange={onChange}
      onSubmit={onSubmit}
      placeholder={placeholder}
      focus={focused}
      showCursor={focused}
    />
  </Box>
);
