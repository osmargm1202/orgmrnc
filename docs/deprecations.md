# Catálogo de deprecaciones (dependencias transitivas)

Origen: avisos de `npm install`. Todas provienen de **duckdb** → `node-gyp` / `@mapbox/node-pre-gyp` / `cacache`.

| Paquete               | Versión actual | Motivo                                                 | Acción                                                                  |
| --------------------- | -------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| **inflight**          | 1.0.6          | No soportado, fugas de memoria. Alternativa: lru-cache | Mitigado vía override de **glob** (glob@10 no usa inflight).            |
| **@npmcli/move-file** | 2.0.1          | Funcionalidad movida a @npmcli/fs                      | Transitive de cacache; no reemplazable por override (paquete distinto). |
| **npmlog**            | 6.0.2          | Paquete ya no soportado                                | Dependencia de node-gyp; sin override posible.                          |
| **rimraf**            | 3.0.2          | Versiones &lt; v4 no soportadas                        | **Override** → `rimraf@^5`.                                             |
| **are-we-there-yet**  | 3.0.1          | Ya no soportado                                        | Dependencia de npmlog; sin override.                                    |
| **glob**              | 7.2.3 / 8.1.0  | Vulnerabilidades de seguridad                          | **Override** → `glob@^13.0.0`.                                          |
| **gauge**             | 4.0.4          | Ya no soportado                                        | Dependencia de npmlog.                                                  |
| **tar**               | 6.2.1          | Vulnerabilidades, versiones antiguas no soportadas     | **Override** → `tar@^7`.                                                |

## Overrides aplicados (package.json)

- `tar`: `^7.0.0`
- `rimraf`: `^5.0.0`
- `glob`: `^13.0.0`

Reducen avisos y riesgos de seguridad. Si `npm install` o el build fallan tras un futuro `npm update`, valorar aflojar o quitar el override de `glob` (node-gyp puede depender de la API antigua).

## No accionable desde este repo

- **npmlog**, **gauge**, **are-we-there-yet**: cadena de node-gyp; solo se resuelven cuando node-gyp/duckdb actualicen sus dependencias.
- **@npmcli/move-file**: cacache tendría que migrar a @npmcli/fs; no sustituible por override.

Última revisión: 2025-03.
