import { ApiError, api, apiUrl } from './http'

export type Request = <T>(token: string, path: string, init?: RequestInit) => Promise<T>

export const CONCURSOS_PAGE_SIZE = 20
export const CONCURSOS_MAX_PAGE_SIZE = 100

export type ConcursoDatosExtras = {
  categoriaVacante: string | null
  agrupamiento: string | null
  unidadOrganizacionOrigen: string | null
  categoriaSolicitada: string | null
  ganador: string | null
  cuilExtra: string | null
  numeroExpediente: string | null
  numeroResolucion: string | null
  numeroActa: string | null
  fechaLlamadoConcurso: string | null
  tieneLlamadoConcurso: boolean
  actualizadoEn: string | null
}

export type Concurso = {
  id: number
  claveUnica: string | null
  reparticionCodigo: string | null
  reparticionNombre: string | null
  num: string | null
  cod: string | null
  escalafon: string | null
  codCategoria: string | null
  categoria: string | null
  apellidoYNombre: string | null
  nombreLimpio: string | null
  etiquetaVacante: string | null
  esVacante: boolean
  dni: string | null
  cuil: string | null
  fecIngreso: string | null
  fecEgreso: string | null
  sitRevista: string | null
  estado: string | null
  especialidadAgrupamiento: string | null
  instLegal: string | null
  nroInst: string | null
  fecInst: string | null
  tomaRazon: string | null
  modificado: string | null
  titulo: string | null
  cupof: string | null
  ingresoAdmPub: string | null
  antigTotalFecha: string | null
  adicPuesto: string | null
  filaOrigen: number | null
  archivoOrigen: string | null
  importadoEn: string | null
  actualizadoEn: string | null
  datosExtras: ConcursoDatosExtras | null
}

export type FilaOmitida = { fila: number; motivo: string }

export type ResumenImportacion = {
  archivoOrigen: string
  fecha: string
  archivoModificadoEn: string | null
  archivoModificadoPor: string | null
  totalFilas: number
  insertados: number
  actualizados: number
  omitidos: number
  errores: FilaOmitida[]
}

export type UltimaImportacion = {
  id: number
  archivoOrigen: string
  fecha: string
  usuario: string
  archivoModificadoEn: string | null
  archivoModificadoPor: string | null
  totalFilas: number
  insertados: number
  actualizados: number
  omitidos: number
}

export type ConcursoExtrasUpdate = {
  categoriaVacante?: string
  agrupamiento?: string
  unidadOrganizacionOrigen?: string
  categoriaSolicitada?: string
  ganador?: string
  cuilExtra?: string
  numeroExpediente?: string
  numeroResolucion?: string
  numeroActa?: string
  fechaLlamadoConcurso?: string
  tieneLlamadoConcurso?: boolean
}

export type ConcursoFilters = {
  reparticion?: string
  escalafon?: string
  apellidoNombre?: string
  q?: string
  page?: number
  size?: number
}

export type SpringPage<T> = {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
  numberOfElements: number
}

export async function importarConcursos(token: string, file: File, request: Request = api): Promise<ResumenImportacion> {
  const form = new FormData()
  form.append('file', file)
  return request<ResumenImportacion>(token, '/api/v1/concursos/importar-excel', { method: 'POST', body: form })
}

/** Devuelve la última importación registrada o `null` si todavía no se importó ningún Excel. */
export async function obtenerUltimaImportacion(token: string, request: Request = api): Promise<UltimaImportacion | null> {
  const data = await request<UltimaImportacion | null>(token, '/api/v1/concursos/importaciones/ultima')
  return data && typeof data === 'object' && 'id' in data ? data : null
}

export async function listarConcursos(token: string, filters: ConcursoFilters, request: Request = api): Promise<SpringPage<Concurso>> {
  const params = new URLSearchParams()
  if (filters.reparticion?.trim()) params.set('reparticion', filters.reparticion.trim())
  if (filters.escalafon?.trim()) params.set('escalafon', filters.escalafon.trim())
  if (filters.apellidoNombre?.trim()) params.set('apellidoNombre', filters.apellidoNombre.trim())
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  params.set('page', String(Math.max(0, filters.page ?? 0)))
  const size = filters.size ?? CONCURSOS_PAGE_SIZE
  params.set('size', String(Math.min(Math.max(1, size), CONCURSOS_MAX_PAGE_SIZE)))
  return request<SpringPage<Concurso>>(token, `/api/v1/concursos?${params.toString()}`)
}

export async function obtenerConcurso(token: string, id: number, request: Request = api): Promise<Concurso> {
  return request<Concurso>(token, `/api/v1/concursos/${id}`)
}

export async function actualizarConcursoExtras(token: string, id: number, payload: ConcursoExtrasUpdate, request: Request = api): Promise<Concurso> {
  return request<Concurso>(token, `/api/v1/concursos/${id}/datos-extras`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

function reporteLlamadosParams(filters: ConcursoFilters) {
  const params = new URLSearchParams()
  if (filters.reparticion?.trim()) params.set('reparticion', filters.reparticion.trim())
  if (filters.escalafon?.trim()) params.set('escalafon', filters.escalafon.trim())
  if (filters.apellidoNombre?.trim()) params.set('apellidoNombre', filters.apellidoNombre.trim())
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  return params
}

/** Ruta del reporte PDF con los filtros cargados (omite los vacíos). */
export function reporteLlamadosPath(filters: ConcursoFilters) {
  const query = reporteLlamadosParams(filters).toString()
  return `/api/v1/concursos/reporte/llamados${query ? `?${query}` : ''}`
}

/** Ruta del reporte Excel con los filtros cargados (omite los vacíos). */
export function reporteLlamadosExcelPath(filters: ConcursoFilters) {
  const query = reporteLlamadosParams(filters).toString()
  return `/api/v1/concursos/reporte/llamados/excel${query ? `?${query}` : ''}`
}

async function descargarReporte(token: string, path: string): Promise<Blob> {
  let response: Response
  try {
    response = await fetch(`${apiUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new ApiError('No se pudo generar el reporte. Intentá nuevamente.', 0)
  }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('sisge-session-invalid'))
    const data = await response.json().catch(() => ({}))
    const body = data as { message?: unknown; details?: unknown }
    const text = typeof body.message === 'string' && body.message.trim()
      ? body.message
      : response.status === 403
        ? 'No tenés permiso para generar el reporte'
        : 'No se pudo generar el reporte. Intentá nuevamente.'
    throw new ApiError(text, response.status, body.details)
  }
  return response.blob()
}

/**
 * Descarga el PDF de "Reporte de vacantes y llamados a concurso". Se usa fetch directo
 * (en lugar del helper JSON) porque la respuesta es binaria y necesita el header Bearer.
 */
export async function generarReporteLlamados(token: string, filters: ConcursoFilters): Promise<Blob> {
  return descargarReporte(token, reporteLlamadosPath(filters))
}

/** Descarga el Excel de "Reporte de vacantes y llamados a concurso". */
export async function generarReporteLlamadosExcel(token: string, filters: ConcursoFilters): Promise<Blob> {
  return descargarReporte(token, reporteLlamadosExcelPath(filters))
}

