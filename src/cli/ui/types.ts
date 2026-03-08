/** Estado fiscal para filtrar en la lista desplegable */
export type EstadoFilter = 'ACTIVO' | 'SUSPENDIDO';

/** Una fila de resultado de búsqueda (rnc_records) */
export interface RncResult {
  rnc: string;
  legal_name: string;
  economic_activity: string | null;
  status: string | null;
}
