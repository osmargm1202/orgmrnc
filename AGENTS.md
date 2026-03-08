# AGENTS.md — Contexto del proyecto orgmrnc

Documento de contexto para **agentes** y desarrolladores. Este repo contiene una TUI de terminal basada en **Ink.js (React para CLI)** y utilidades alrededor de **DuckDB / CSV**.

---

## 1. Propósito del proyecto

El objetivo de este repositorio es construir una **aplicación de terminal interactiva (TUI)** que permita:

- **Explorar y filtrar datos** (por ejemplo desde DuckDB/CSV).
- **Navegar con teclado** usando componentes React sobre **Ink**.
- Servir como base para futuras herramientas de línea de comando del ecosistema personal de `orgmrnc`.

Actualmente existe una primera TUI mínima en `orgmrnc/src/index.tsx` que usa solo **Ink** y **React** (sin librerías extra de componentes).

La intención es evolucionar esta base hacia una TUI más completa (múltiples pantallas, navegación, inputs avanzados, etc.).

---

## 2. Stack técnico principal

| Área        | Tecnología                                           |
| ----------- | ---------------------------------------------------- |
| Lenguaje    | TypeScript (ESM)                                     |
| Runtime     | Node.js (scripts en `package.json`)                  |
| UI CLI      | `ink` `^6.8.0` (solo Ink, sin librerías extra de UI) |
| Build       | `tsup`                                               |
| Dev         | `tsx --watch` para modo desarrollo                   |
| Lint/Format | `prettier`, `eslint` (React + hooks)                 |

Scripts relevantes en `orgmrnc/package.json`:

- `npm run dev` → `tsx --watch src/index.tsx`
- `npm run build` → `tsup`
- `npm start` → `node dist/index.js`
- `npm run lint` → `prettier --write . && eslint . --fix`

---

## 3. Estructura del repositorio

Vista simplificada (solo lo relevante para la TUI):

```text
orgmrnc/                    # Repo raíz
├── AGENTS.md               # Este archivo: contexto para agentes
├── csv2duck/               # Utilidades/datos asociados a DuckDB/CSV (backend / data)
└── orgmrnc/                # Proyecto TUI con Ink.js
    ├── package.json
    └── src/
        └── index.tsx       # Entrada actual de la TUI
```

**Regla para agentes:** cuando se amplíe la UI, organizar el código siguiendo las convenciones de la skill `inkjs-design` (ver siguiente sección).

---

## 4. Skill `inkjs-design` (Ink.js — React para CLI)

Este proyecto tiene instalada la skill:

- **Nombre**: `inkjs-design`
- **Ubicación**: `.agents/skills/inkjs-design/SKILL.md`
- **Propósito**: guiar el diseño e implementación de componentes Ink.js (pantallas, partes reutilizables, navegación, rendimiento, testing, etc.).

La skill define convenciones de directorio para UIs de terminal con Ink:

```text
src/cli/ui/
├── components/
│   ├── App.tsx              # Root component con gestión de pantallas
│   ├── common/              # Inputs comunes (Select, Input, etc.)
│   ├── parts/               # Partes reutilizables (Header, Footer, etc.)
│   └── screens/             # Pantallas completas
├── hooks/                   # Hooks personalizados
├── utils/                   # Utilidades
└── types.ts                 # Tipos compartidos
```

**Reglas para trabajar con la TUI:**

- **Siempre que se creen o modifiquen componentes Ink**:
  - Leer y seguir `.agents/skills/inkjs-design/SKILL.md`.
  - Reutilizar patrones de `examples/` (por ejemplo `examples/component-examples.md`).
- Clasificar componentes en:
  - **Screens**: pantallas completas que manejan `useInput`, layout de alto nivel y navegación.
  - **Parts**: piezas reutilizables (headers, footers, listas, etc.), preferiblemente puras y envueltas en `React.memo` cuando tenga sentido.
  - **Common**: componentes de entrada genéricos (inputs, selects) con buen manejo de foco y UX consistente.
- Para navegación entre pantallas, usar el patrón de **stack de pantallas** descrito en la skill (`screenStack`, `navigateTo`, `goBack`).

---

## 5. Convenciones de diseño de la TUI

- **Teclado primero**: toda funcionalidad importante debe estar accesible vía teclado (flechas, Enter, atajos simples).
- **Layout responsivo al tamaño de terminal**:
  - Usar `useTerminalSize` para adaptar el contenido (número de filas visibles, etc.).
  - Reservar líneas para header y footer donde sea relevante.
- **Manejo de ancho de iconos/emoji**:
  - Cuando se usen iconos, aplicar el patrón de overrides de ancho descrito en la skill (`WIDTH_OVERRIDES` + `string-width`) para evitar desalineaciones.
- **Ctrl+C controlado**:
  - Configurar `render(<App />, { exitOnCtrlC: false })`.
  - Interceptar `Ctrl+C` con `useApp().exit()` tras ejecutar cualquier limpieza necesaria.
- **Performance**:
  - Usar `React.memo` en listas grandes/elementos de alto coste.
  - Evitar recrear arrays/objetos en cada render cuando no cambien (usar `useMemo` si es necesario).

---

## 6. Integración con datos (DuckDB / CSV)

En este repositorio existe la carpeta `csv2duck/`, donde viven datos y utilidades relacionadas con **DuckDB** (por ejemplo `csv2duck/apps/tui/data/rnc.duckdb`).

Lineamientos para agentes cuando se conecte la TUI a estos datos:

- Mantener una **separación clara** entre:
  - **Capa de datos** (queries, acceso a DuckDB, carga de CSVs).
  - **Capa de UI** (componentes Ink que muestran resultados y piden input).
- La UI debe hablar con la capa de datos a través de funciones o servicios bien tipados en TypeScript (no mezclar lógica de query directamente dentro de los componentes de presentación).

---

## 7. Qué debe hacer un agente al entrar al proyecto

1. Leer este `AGENTS.md` para entender el contexto.
2. Leer `.agents/skills/inkjs-design/SKILL.md` para tener claras las convenciones de Ink.js.
3. Revisar `orgmrnc/src/index.tsx` para ver el estado actual de la TUI.
4. Antes de introducir nuevas pantallas o flujos:
   - Proponer (aunque sea mentalmente) la estructura de `screens`, `parts` y `common` a usar.
   - Mantener la navegación simple y coherente con los patrones recomendados en la skill.

Con esto, cualquier agente (humano o automático) debería poder extender la TUI de manera consistente, aprovechando Ink.js y las guías existentes.
