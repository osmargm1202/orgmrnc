const HELP_TEXT = [
  'orgmrnc',
  'Uso: orgmrnc <comando> [opciones]',
  '',
  'Comandos:',
  '  help                 Muestra esta ayuda.',
  '  find                 Abre la TUI de busqueda RNC.',
  '  config show          Muestra la configuracion persistente.',
  '  config <clave> <valor>  Guarda configuracion persistente.',
  '  download             Descarga la base DuckDB guardada.',
  '  update               Actualiza la base desde la fuente guardada.',
  '',
  'Claves de config:',
  '  url-duckdb           URL de descarga directa del .duckdb',
  '  url-zip              URL del ZIP fuente para reconstruccion',
  '  path-duck            Ruta local del archivo DuckDB',
  '',
  'Opciones:',
  '  -h, --help           Muestra esta ayuda.'
].join('\n');

export function getHelpText(): string {
  return HELP_TEXT;
}

export function showHelp(): void {
  process.stdout.write(`${HELP_TEXT}\n`);
}
