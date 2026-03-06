import React, { useState, useEffect } from "react";
import { Text, useInput } from "ink";
import chalk from "chalk";
import clipboard from "clipboardy";

export interface PathInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onExit?: () => void;
  placeholder?: string;
  focus?: boolean;
}

/**
 * Input para URL o ruta con soporte correcto para Backspace, Delete y pegar desde portapapeles.
 * Usa un único useInput para evitar conflictos con el padre.
 */
export const PathInput: React.FC<PathInputProps> = ({
  value: originalValue,
  onChange,
  onSubmit,
  onExit,
  placeholder = "",
  focus = true,
}) => {
  const [state, setState] = useState({
    cursorOffset: (originalValue || "").length,
  });
  const { cursorOffset } = state;

  useEffect(() => {
    if (!focus) return;
    const newValue = originalValue || "";
    setState((prev) => ({
      cursorOffset: Math.min(prev.cursorOffset, newValue.length),
    }));
  }, [originalValue, focus]);

  useInput(
    (input, key) => {
      // Ctrl+C: salir
      if (key.ctrl && input === "c") {
        onExit?.();
        return;
      }
      // Flechas arriba/abajo, tab: ignorar
      if (key.upArrow || key.downArrow || key.tab || (key.shift && key.tab)) {
        return;
      }
      // Enter: confirmar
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
      } else if (key.backspace || key.delete || input === "\x7f" || input === "\b") {
        // Backspace y Delete
        if (cursorOffset > 0) {
          nextValue =
            originalValue.slice(0, cursorOffset - 1) +
            originalValue.slice(cursorOffset);
          nextCursorOffset = cursorOffset - 1;
        }
      } else if (
        (key.ctrl && key.shift && (input === "v" || input === "V")) ||
        (key.ctrl && input === "v")
      ) {
        // Ctrl+Shift+V o Ctrl+V: pegar desde portapapeles
        try {
          const pasted = clipboard.readSync();
          nextValue =
            originalValue.slice(0, cursorOffset) +
            pasted +
            originalValue.slice(cursorOffset);
          nextCursorOffset = cursorOffset + pasted.length;
        } catch {
          // Ignorar si falla clipboard
        }
      } else if (input.length > 0) {
        // Texto normal o pegado por terminal (terminal envía todo el string)
        nextValue =
          originalValue.slice(0, cursorOffset) +
          input +
          originalValue.slice(cursorOffset);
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
  let renderedPlaceholder = placeholder ? chalk.grey(placeholder) : undefined;

  if (focus && value.length > 0) {
    renderedValue = "";
    for (let i = 0; i < value.length; i++) {
      renderedValue +=
        i === cursorOffset ? chalk.inverse(value[i]) : value[i];
    }
    if (cursorOffset === value.length) {
      renderedValue += chalk.inverse(" ");
    }
  } else if (focus && placeholder) {
    renderedPlaceholder =
      chalk.inverse(placeholder[0] || " ") + chalk.grey(placeholder.slice(1));
  } else if (focus) {
    renderedValue = chalk.inverse(" ");
  }

  return (
    <Text>
      {value.length > 0 ? renderedValue : (renderedPlaceholder ?? renderedValue)}
    </Text>
  );
};
