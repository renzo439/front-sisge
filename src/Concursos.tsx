import { FormEvent, useCallback, useEffect, useState } from 'react'
import { ApiError, message } from './services/http'
import {
  CONCURSOS_PAGE_SIZE,
  actualizarConcursoExtras,
  generarReporteLlamados,
  generarReporteLlamadosExcel,
  importarConcursos,
  listarConcursos,
  obtenerConcurso,
  obtenerUltimaImportacion,
  type Concurso,
  type ConcursoDatosExtras,
  type ConcursoExtrasUpdate,
  type Request,
  type ResumenImportacion,
  type SpringPage,
  type UltimaImportacion,
} from './services/concursoService'

const MAX_FILE_SIZE = 10 * 1024 * 1024

type Tab = 'migracion' | 'edicion'
type Filters = { reparticion: string; escalafon: string; apellidoNombre: string; q: string }
type ExtraKey = 'categoriaVacante' | 'agrupamiento' | 'unidadOrganizacionOrigen' | 'categoriaSolicitada' | 'ganador' | 'cuilExtra' | 'numeroExpediente' | 'numeroResolucion' | 'numeroActa'
type ExtrasForm = Record<ExtraKey, string> & { fechaLlamadoConcurso: string; tieneLlamadoConcurso: boolean }
type ErrorDetail = { field?: string; message: string }

const emptyFilters: Filters = { reparticion: '', escalafon: '', apellidoNombre: '', q: '' }
const emptyExtras: ExtrasForm = {
  categoriaVacante: '', agrupamiento: '', unidadOrganizacionOrigen: '', categoriaSolicitada: '', ganador: '', cuilExtra: '', numeroExpediente: '',
  numeroResolucion: '', numeroActa: '', fechaLlamadoConcurso: '', tieneLlamadoConcurso: false,
}
const EXTRA_FIELDS: { key: ExtraKey; label: string; maxLength: number }[] = [
  { key: 'categoriaVacante', label: 'Categoría vacante', maxLength: 255 },
  { key: 'agrupamiento', label: 'Agrupamiento', maxLength: 255 },
  { key: 'unidadOrganizacionOrigen', label: 'Unidad / organización de origen', maxLength: 255 },
  { key: 'categoriaSolicitada', label: 'Categoría solicitada', maxLength: 255 },
  { key: 'ganador', label: 'Ganador', maxLength: 255 },
  { key: 'cuilExtra', label: 'CUIL adicional', maxLength: 20 },
  { key: 'numeroExpediente', label: 'Número de expediente', maxLength: 100 },
  { key: 'numeroResolucion', label: 'N° de resolución', maxLength: 100 },
  { key: 'numeroActa', label: 'N° de acta', maxLength: 100 },
]

function tabFromLocation(): Tab {
  return new URLSearchParams(window.location.search).get('tab') === 'edicion' ? 'edicion' : 'migracion'
}

function show(value: string | number | null | undefined) {
  if (value === null || value === undefined) return '—'
  const text = String(value).trim()
  return text || '—'
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(date)
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function archivoActualizacion(result: { archivoModificadoEn: string | null; archivoModificadoPor: string | null }) {
  if (!result.archivoModificadoEn && !result.archivoModificadoPor) {
    return 'El archivo no informa la fecha ni el usuario de su última actualización.'
  }
  if (!result.archivoModificadoEn) return `Última actualización del archivo: fecha no informada · ${result.archivoModificadoPor}`
  if (!result.archivoModificadoPor) return `Última actualización del archivo: ${formatDateTime(result.archivoModificadoEn)} · usuario no informado`
  return `Última actualización del archivo: ${formatDateTime(result.archivoModificadoEn)} por ${result.archivoModificadoPor}`
}

function displayName(row: Concurso) {
  return row.apellidoYNombre || row.nombreLimpio || `Concurso #${row.id}`
}

function validateFile(file: File | null) {
  if (!file) return 'Seleccioná un archivo Excel (.xlsx o .xls) para importar.'
  if (!/\.(xlsx|xls)$/i.test(file.name)) return 'El archivo debe tener extensión .xlsx o .xls.'
  if (file.size === 0) return 'El archivo seleccionado está vacío.'
  if (file.size > MAX_FILE_SIZE) return 'El archivo supera el tamaño máximo de 10 MB.'
  return ''
}

function importError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tenés permiso para importar concursos.'
    if (error.status === 413) return 'El archivo es demasiado grande para el servidor.'
    if (error.status === 400) return error.message || 'El archivo no es válido o no pudo procesarse.'
    if (error.status === 500) return 'Ocurrió un error en el servidor al importar el archivo. Intentá nuevamente.'
  }
  return message(error)
}

function lastImportLoadError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Sin permiso para consultar la última importación.'
    if (error.status === 500) return 'Ocurrió un error en el servidor al consultar la última importación.'
  }
  return message(error)
}

function listError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Sin permiso para consultar concursos.'
    if (error.status === 400) return error.message || 'Los filtros ingresados no son válidos.'
    if (error.status === 500) return 'Ocurrió un error en el servidor al consultar los concursos. Intentá nuevamente.'
  }
  return message(error)
}

function detailError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Sin permiso para consultar el detalle del concurso.'
    if (error.status === 404) return 'El concurso solicitado ya no existe.'
    if (error.status === 500) return 'Ocurrió un error en el servidor al obtener el detalle del concurso.'
  }
  return message(error)
}

function errorDetails(value: unknown): ErrorDetail[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const detail = item as { field?: unknown; message?: unknown }
    const text = typeof detail.message === 'string' ? detail.message : ''
    if (!text) return []
    return [{ field: typeof detail.field === 'string' ? detail.field : undefined, message: text }]
  })
}

function saveError(error: unknown): { message: string; details: ErrorDetail[] } {
  if (error instanceof ApiError) {
    if (error.status === 401) return { message: 'Tu sesión expiró. Volvé a iniciar sesión.', details: [] }
    if (error.status === 403) return { message: 'No tenés permiso para editar datos extras.', details: [] }
    if (error.status === 404) return { message: 'Concurso no encontrado.', details: [] }
    const details = errorDetails(error.details)
    if (error.status === 400) return { message: error.message || 'Los datos ingresados no son válidos.', details }
    if (error.status === 500) return { message: 'Ocurrió un error en el servidor al guardar los datos extras.', details }
    return { message: message(error), details }
  }
  return { message: message(error), details: [] }
}

function reportError(error: unknown): { message: string; details: ErrorDetail[] } {
  if (error instanceof ApiError) {
    if (error.status === 401) return { message: 'Tu sesión expiró. Volvé a iniciar sesión.', details: [] }
    if (error.status === 403) return { message: 'No tenés permiso para generar el reporte', details: [] }
    const details = errorDetails(error.details)
    if (error.status === 400 || error.status === 500) {
      return { message: error.message || 'No se pudo generar el reporte. Intentá nuevamente.', details }
    }
    return { message: message(error) || 'No se pudo generar el reporte. Intentá nuevamente.', details }
  }
  return { message: 'No se pudo generar el reporte. Intentá nuevamente.', details: [] }
}

function formatIsoDate(value?: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  return match ? `${match[3]}/${match[2]}/${match[1]}` : show(value)
}

function extrasForm(extras?: ConcursoDatosExtras | null): ExtrasForm {
  return {
    categoriaVacante: extras?.categoriaVacante ?? '',
    agrupamiento: extras?.agrupamiento ?? '',
    unidadOrganizacionOrigen: extras?.unidadOrganizacionOrigen ?? '',
    categoriaSolicitada: extras?.categoriaSolicitada ?? '',
    ganador: extras?.ganador ?? '',
    cuilExtra: extras?.cuilExtra ?? '',
    numeroExpediente: extras?.numeroExpediente ?? '',
    numeroResolucion: extras?.numeroResolucion ?? '',
    numeroActa: extras?.numeroActa ?? '',
    fechaLlamadoConcurso: extras?.fechaLlamadoConcurso ?? '',
    tieneLlamadoConcurso: extras?.tieneLlamadoConcurso ?? false,
  }
}

function extrasPayload(form: ExtrasForm): ConcursoExtrasUpdate {
  return {
    categoriaVacante: form.categoriaVacante.trim(),
    agrupamiento: form.agrupamiento.trim(),
    unidadOrganizacionOrigen: form.unidadOrganizacionOrigen.trim(),
    categoriaSolicitada: form.categoriaSolicitada.trim(),
    ganador: form.ganador.trim(),
    cuilExtra: form.cuilExtra.trim(),
    numeroExpediente: form.numeroExpediente.trim(),
    numeroResolucion: form.numeroResolucion.trim(),
    numeroActa: form.numeroActa.trim(),
    fechaLlamadoConcurso: form.fechaLlamadoConcurso.trim(),
    tieneLlamadoConcurso: form.tieneLlamadoConcurso,
  }
}

function extrasValidation(form: ExtrasForm) {
  const tooLong = EXTRA_FIELDS.find(field => form[field.key].length > field.maxLength)
  return tooLong ? `${tooLong.label} debe tener hasta ${tooLong.maxLength} caracteres.` : ''
}

export default function Concursos({ token, can, request }: {
  token: string; can: (permission: string) => boolean; request?: Request
}) {
  const [tab, setTab] = useState<Tab>(() => tabFromLocation())
  const [listVersion, setListVersion] = useState(0)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const onPopState = () => setTab(tabFromLocation())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  function selectTab(next: Tab) {
    const url = next === 'edicion' ? '/concursos?tab=edicion' : '/concursos?tab=migracion'
    if (`${window.location.pathname}${window.location.search}` !== url) window.history.pushState({}, '', url)
    setTab(next)
  }

  return <div className="stack">
    <div className="tabs concursos-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'migracion'} className={tab === 'migracion' ? 'active' : ''} onClick={() => selectTab('migracion')}>Migración</button>
      <button type="button" role="tab" aria-selected={tab === 'edicion'} className={tab === 'edicion' ? 'active' : ''} onClick={() => selectTab('edicion')}>Edición</button>
    </div>
    {tab === 'migracion'
      ? can('CONCURSOS_IMPORTAR')
        ? <ConcursosImport token={token} request={request} onImported={() => setListVersion(version => version + 1)} onNotify={setToast} />
        : <PermissionCard title="Sin permiso para importar" text="Se requiere el permiso CONCURSOS_IMPORTAR para importar el Excel de concursos." />
      : can('CONCURSOS_VER')
        ? <ConcursosList key={listVersion} token={token} canEdit={can('CONCURSOS_EDITAR')} request={request} onNotify={setToast} />
        : <PermissionCard title="Sin permiso para consultar concursos" text="Se requiere el permiso CONCURSOS_VER para acceder a la edición de concursos." />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>
}

function PermissionCard({ title, text }: { title: string; text: string }) {
  return <section className="card pending-feature"><h2>{title}</h2><p>{text}</p></section>
}

function ConcursosImport({ token, request, onImported, onNotify }: {
  token: string; request?: Request; onImported: () => void; onNotify: (message: string) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ResumenImportacion | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [inputKey, setInputKey] = useState(0)
  const [lastImport, setLastImport] = useState<UltimaImportacion | null>(null)
  const [lastImportLoading, setLastImportLoading] = useState(true)
  const [lastImportError, setLastImportError] = useState('')

  const loadLastImport = useCallback(async () => {
    setLastImportLoading(true)
    setLastImportError('')
    try {
      setLastImport(await obtenerUltimaImportacion(token, request))
    } catch (exception) {
      setLastImport(null)
      setLastImportError(lastImportLoadError(exception))
    } finally {
      setLastImportLoading(false)
    }
  }, [token, request])

  useEffect(() => { void loadLastImport() }, [loadLastImport])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const validation = validateFile(file)
    if (validation) return setError(validation)
    if (!file) return
    setLoading(true)
    try {
      const summary = await importarConcursos(token, file, request)
      setResult(summary)
      onImported()
      onNotify('Importación de concursos completada.')
      await loadLastImport()
    } catch (exception) {
      setResult(null)
      setError(importError(exception))
    } finally {
      setLoading(false)
    }
  }

  function reset() {
    setFile(null)
    setResult(null)
    setError('')
    setInputKey(current => current + 1)
  }

  return <div className="stack">
    <section className="card">
      <div className="card-heading"><div><h2>Última importación</h2><p>Información de la última carga registrada para concursos.</p></div></div>
      {lastImportLoading && <p className="empty">Cargando última importación…</p>}
      {!lastImportLoading && lastImportError && <div className="alert error"><span>{lastImportError}</span></div>}
      {!lastImportLoading && !lastImportError && (lastImport
        ? <div>
            <p className="eyebrow">ÚLTIMA CARGA REGISTRADA</p>
            <h3>{lastImport.archivoOrigen || 'Archivo Excel'}</h3>
            <p>{formatDateTime(lastImport.fecha)} · por {lastImport.usuario}</p>
            <p className="muted">{archivoActualizacion(lastImport)}</p>
            <div className="stat-grid">
              <ImportStat label="Total" value={lastImport.totalFilas} />
              <ImportStat label="Insertados" value={lastImport.insertados} />
              <ImportStat label="Actualizados" value={lastImport.actualizados} />
              <ImportStat label="Omitidos" value={lastImport.omitidos} />
            </div>
          </div>
        : <p className="empty">Todavía no se realizó ninguna importación.</p>)}
    </section>
    <section className="card">
      <div className="card-heading"><div><h2>Importar vacantes</h2><p>Seleccioná el Excel de vacantes (.xlsx o .xls, hasta 10 MB). La importación es idempotente y no sobrescribe los datos extras cargados manualmente.</p></div></div>
      <form className="upload-form" onSubmit={submit}>
        <label className="file-input">Archivo Excel<input key={inputKey} type="file" aria-label="Archivo Excel" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); setResult(null) }} /><span>{file ? file.name : 'Seleccionar archivo .xlsx o .xls'}</span></label>
        <div className="import-actions">
          <button className="primary" disabled={loading}>{loading ? <><span className="spinner" />Importando…</> : 'Importar archivo'}</button>
          {(file || result || error) && <button className="secondary" type="button" onClick={reset} disabled={loading}>Importar otro archivo</button>}
        </div>
      </form>
      {error && <div className="alert error"><span>{error}</span></div>}
    </section>
    {result && <section className="card result">
      <div><p className="eyebrow">IMPORTACIÓN COMPLETADA</p><h2>{result.archivoOrigen || 'Archivo Excel'}</h2><p>{formatDateTime(result.fecha)} · {result.totalFilas} filas procesadas{result.omitidos ? ` · ${result.omitidos} omitidas` : ' · sin filas omitidas'}</p><p className="muted">{archivoActualizacion(result)}</p></div>
      <div className="stat-grid">
        <ImportStat label="Total" value={result.totalFilas} />
        <ImportStat label="Insertados" value={result.insertados} />
        <ImportStat label="Actualizados" value={result.actualizados} />
        <ImportStat label="Omitidos" value={result.omitidos} />
      </div>
    </section>}
    {result && result.errores.length > 0 && <section className="card table-card">
      <div className="card-heading"><div><h2>Filas omitidas</h2><p>Estas filas no se importaron. Revisá el archivo antes de volver a intentarlo.</p></div></div>
      <div className="scroll-table"><table><thead><tr><th>Fila</th><th>Motivo</th></tr></thead><tbody>{result.errores.map((row, index) => <tr key={`${row.fila}-${index}`}><td>{row.fila}</td><td>{row.motivo}</td></tr>)}</tbody></table></div>
    </section>}
  </div>
}

function ImportStat({ label, value }: { label: string; value: number }) {
  return <div className="stat"><strong>{value}</strong><span>{label}</span></div>
}

function ConcursosList({ token, canEdit, request, onNotify }: {
  token: string; canEdit: boolean; request?: Request; onNotify: (message: string) => void
}) {
  const [draft, setDraft] = useState<Filters>(emptyFilters)
  const [applied, setApplied] = useState<Filters>(emptyFilters)
  const [page, setPage] = useState(0)
  const [data, setData] = useState<SpringPage<Concurso> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [detailId, setDetailId] = useState<number | null>(null)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [printError, setPrintError] = useState('')
  const [printDetails, setPrintDetails] = useState<ErrorDetail[]>([])

  const load = useCallback(async (targetPage: number, nextFilters: Filters) => {
    setLoading(true); setError('')
    try {
      setData(await listarConcursos(token, { ...nextFilters, page: targetPage, size: CONCURSOS_PAGE_SIZE }, request))
      setPage(targetPage)
    } catch (exception) {
      setData(null)
      setError(listError(exception))
    } finally {
      setLoading(false)
    }
  }, [request, token])

  useEffect(() => { void load(0, emptyFilters) }, [load])

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setDraft(current => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = { ...draft }
    setApplied(next)
    void load(0, next)
  }

  function clear() {
    setDraft(emptyFilters)
    setApplied(emptyFilters)
    void load(0, emptyFilters)
  }

  function changePage(nextPage: number) {
    void load(nextPage, applied)
  }

  function saved(updated: Concurso) {
    setData(current => current ? { ...current, content: current.content.map(row => row.id === updated.id ? updated : row) } : current)
    onNotify('Datos guardados.')
  }

  async function exportPdf() {
    setExportingPdf(true); setPrintError(''); setPrintDetails([])
    try {
      const blob = await generarReporteLlamados(token, draft)
      const url = URL.createObjectURL(blob)
      const opened = window.open(url, '_blank', 'noopener')
      if (!opened) {
        const link = document.createElement('a')
        link.href = url
        link.download = 'reporte-vacantes-llamado-concurso.pdf'
        document.body.appendChild(link)
        link.click()
        link.remove()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (exception) {
      const parsed = reportError(exception)
      setPrintError(parsed.message); setPrintDetails(parsed.details)
    } finally {
      setExportingPdf(false)
    }
  }

  async function exportExcel() {
    setExportingExcel(true); setPrintError(''); setPrintDetails([])
    try {
      const blob = await generarReporteLlamadosExcel(token, draft)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'reporte-vacantes-llamado-concurso.xlsx'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (exception) {
      const parsed = reportError(exception)
      setPrintError(parsed.message); setPrintDetails(parsed.details)
    } finally {
      setExportingExcel(false)
    }
  }

  return <div className="stack">
    <section className="card filter-card">
      <form className="concursos-filters" onSubmit={submit}>
        <label>Repartición<input value={draft.reparticion} onChange={event => update('reparticion', event.target.value)} placeholder="Código o nombre" /></label>
        <label>Escalafón<input value={draft.escalafon} onChange={event => update('escalafon', event.target.value)} placeholder="Escalafón" /></label>
        <label>Apellido y nombre<input value={draft.apellidoNombre} onChange={event => update('apellidoNombre', event.target.value)} placeholder="Nombre parcial" /></label>
        <label>Búsqueda general<input value={draft.q} onChange={event => update('q', event.target.value)} placeholder="Nombre, expediente o estado" /></label>
        <div className="history-actions">
          <button className="primary" disabled={loading}>{loading ? <><span className="spinner" />Buscando…</> : 'Buscar'}</button>
          <button className="secondary" type="button" disabled={loading} onClick={clear}>Limpiar filtros</button>
          <button className="secondary" type="button" disabled={exportingPdf || exportingExcel} onClick={() => void exportPdf()}>{exportingPdf ? <><span className="spinner" />Generando…</> : 'Exportar PDF'}</button>
          <button className="secondary" type="button" disabled={exportingPdf || exportingExcel} onClick={() => void exportExcel()}>{exportingExcel ? <><span className="spinner" />Generando…</> : 'Exportar Excel'}</button>
        </div>
      </form>
      {printError && <div className="alert error"><span>{printError}</span></div>}
      {printDetails.length > 0 && <div className="row-error-list"><p>Detalles</p><ul>{printDetails.map((item, index) => <li key={`${item.field ?? 'general'}-${index}`}><strong>{item.field ?? 'general'}:</strong> {item.message}</li>)}</ul></div>}
    </section>
    <section className="card table-card">
      <div className="card-heading"><div><h2>Concursos</h2><p>{data ? `${data.totalElements} registros encontrados.` : 'Consulte los concursos importados.'}</p></div>{!canEdit && <span className="muted">Modo consulta</span>}</div>
      {error && <div className="alert error"><span>{error}</span></div>}
      {loading && !data && <p className="empty">Cargando concursos…</p>}
      {!loading && data && (data.content.length
        ? <div className="scroll-table"><table><thead><tr><th>Repartición</th><th>Escalafón</th><th>Categoría</th><th>Apellido y nombre</th><th>DNI</th><th>Estado</th><th>Vacante</th><th>Llamado</th><th>Acciones</th></tr></thead><tbody>{data.content.map(row => <tr key={row.id}>
          <td>{show(row.reparticionNombre)}{row.reparticionNombre && row.reparticionCodigo ? <span className="muted"> · {row.reparticionCodigo}</span> : null}{!row.reparticionNombre && row.reparticionCodigo ? row.reparticionCodigo : null}</td>
          <td>{show(row.escalafon)}</td>
          <td>{show(row.categoria)}</td>
          <td>{displayName(row)}</td>
          <td>{show(row.dni)}</td>
          <td>{show(row.estado)}</td>
          <td>{row.esVacante ? 'Sí' : 'No'}</td>
          <td>{row.datosExtras?.tieneLlamadoConcurso ? 'Sí' : 'No'}</td>
          <td><div className="row-actions"><button className="link-button" onClick={() => setDetailId(row.id)}>Ver detalle</button></div></td>
        </tr>)}</tbody></table></div>
        : <p className="empty">No hay concursos para los filtros seleccionados.</p>)}
      {!loading && !data && !error && <p className="empty">No hay información disponible.</p>}
      {data && <ListPagination page={page} totalPages={data.totalPages} totalElements={data.totalElements} last={data.last} loading={loading} onChange={changePage} />}
    </section>
    {detailId !== null && <ConcursoDetail token={token} id={detailId} canEdit={canEdit} request={request} onClose={() => setDetailId(null)} onSaved={saved} />}
  </div>
}

function ListPagination({ page, totalPages, totalElements, last, loading, onChange }: {
  page: number; totalPages: number; totalElements: number; last: boolean; loading: boolean; onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return <div className="pagination">
    <button className="secondary" type="button" disabled={loading || page <= 0} onClick={() => onChange(page - 1)}>Anterior</button>
    <span>Página {page + 1} de {totalPages} · {totalElements} registros</span>
    <button className="secondary" type="button" disabled={loading || last} onClick={() => onChange(page + 1)}>Siguiente</button>
  </div>
}

function DetailSection({ title, fields }: { title: string; fields: { label: string; value: string }[] }) {
  return <section className="detail-section"><h3>{title}</h3><div className="detail-grid">{fields.map(field => <div className="detail-field" key={field.label}><span>{field.label}</span><strong>{field.value}</strong></div>)}</div></section>
}

function ConcursoDetail({ token, id, canEdit, request, onClose, onSaved }: {
  token: string; id: number; canEdit: boolean; request?: Request; onClose: () => void; onSaved: (concurso: Concurso) => void
}) {
  const [detail, setDetail] = useState<Concurso | null>(null)
  const [form, setForm] = useState<ExtrasForm>(emptyExtras)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [details, setDetails] = useState<ErrorDetail[]>([])

  const load = useCallback(async () => {
    setLoading(true); setError(''); setDetails([])
    try {
      const value = await obtenerConcurso(token, id, request)
      setDetail(value)
      setForm(extrasForm(value.datosExtras))
    } catch (exception) {
      setError(detailError(exception))
    } finally {
      setLoading(false)
    }
  }, [id, request, token])

  useEffect(() => { void load() }, [load])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!detail || !canEdit) return
    const validation = extrasValidation(form)
    if (validation) {
      setError(validation); setDetails([])
      return
    }
    setSaving(true); setError(''); setDetails([])
    try {
      const updated = await actualizarConcursoExtras(token, detail.id, extrasPayload(form), request)
      onSaved(updated)
      onClose()
    } catch (exception) {
      const parsed = saveError(exception)
      setError(parsed.message); setDetails(parsed.details)
    } finally {
      setSaving(false)
    }
  }

  const cargo = detail ? [
    { label: 'Repartición', value: show(detail.reparticionNombre) },
    { label: 'Código de repartición', value: show(detail.reparticionCodigo) },
    { label: 'Número', value: show(detail.num) },
    { label: 'Código', value: show(detail.cod) },
    { label: 'Escalafón', value: show(detail.escalafon) },
    { label: 'Categoría', value: show(detail.categoria) },
    { label: 'Código de categoría', value: show(detail.codCategoria) },
    { label: 'Etiqueta de vacante', value: show(detail.etiquetaVacante) },
    { label: 'Vacante', value: detail.esVacante ? 'Sí' : 'No' },
    { label: 'Estado', value: show(detail.estado) },
  ] : []
  const persona = detail ? [
    { label: 'Apellido y nombre', value: show(detail.apellidoYNombre) },
    { label: 'Nombre', value: show(detail.nombreLimpio) },
    { label: 'DNI', value: show(detail.dni) },
    { label: 'CUIL', value: show(detail.cuil) },
    { label: 'Fecha de ingreso', value: formatDate(detail.fecIngreso) },
    { label: 'Fecha de egreso', value: formatDate(detail.fecEgreso) },
    { label: 'Situación de revista', value: show(detail.sitRevista) },
    { label: 'Especialidad / agrupamiento', value: show(detail.especialidadAgrupamiento) },
    { label: 'Título', value: show(detail.titulo) },
  ] : []
  const legal = detail ? [
    { label: 'Instrumento legal', value: show(detail.instLegal) },
    { label: 'Número', value: show(detail.nroInst) },
    { label: 'Fecha', value: formatDate(detail.fecInst) },
    { label: 'Toma de razón', value: formatDate(detail.tomaRazon) },
    { label: 'Modificado', value: formatDate(detail.modificado) },
  ] : []
  const otros = detail ? [
    { label: 'CUPOF', value: show(detail.cupof) },
    { label: 'Ingreso a la administración pública', value: show(detail.ingresoAdmPub) },
    { label: 'Antigüedad total', value: show(detail.antigTotalFecha) },
    { label: 'Adicional de puesto', value: show(detail.adicPuesto) },
  ] : []

  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Detalle del concurso">
    <section className="modal concurso-detail">
      <div className="card-heading">
        <div><p className="eyebrow">CONCURSO #{id}</p><h2>Detalle del concurso</h2><p>{detail ? displayName(detail) : 'Cargando información…'}</p></div>
        <button className="close" type="button" onClick={onClose} aria-label="Cerrar detalle">×</button>
      </div>
      {error && <div className="alert error"><span>{error}</span></div>}
      {details.length > 0 && <div className="row-error-list"><p>Detalles de validación</p><ul>{details.map((item, index) => <li key={`${item.field ?? 'general'}-${index}`}><strong>{item.field ?? 'general'}:</strong> {item.message}</li>)}</ul></div>}
      {loading
        ? <p className="empty">Cargando detalle…</p>
        : detail && <>
          <DetailSection title="Datos del cargo" fields={cargo} />
          <DetailSection title="Datos de la persona" fields={persona} />
          <DetailSection title="Instrumento legal" fields={legal} />
          <DetailSection title="Otros datos" fields={otros} />
          <form className="detail-extras" onSubmit={save}>
            <div className="detail-section">
              <h3>Datos extras</h3>
              {!canEdit && <p className="field-note">No tenés permiso para editar los datos extras; la información se muestra solo para consulta.</p>}
              <div className="form-grid">
                {EXTRA_FIELDS.map(field => canEdit
                  ? <label key={field.key}>{field.label}<input value={form[field.key]} maxLength={field.maxLength} onChange={event => setForm(current => ({ ...current, [field.key]: event.target.value }))} /></label>
                  : <div className="detail-field" key={field.key}><span>{field.label}</span><strong>{show(form[field.key])}</strong></div>)}
                {canEdit
                  ? <label>Fecha de llamado a concurso<input type="date" value={form.fechaLlamadoConcurso} onChange={event => setForm(current => ({ ...current, fechaLlamadoConcurso: event.target.value }))} /></label>
                  : <div className="detail-field"><span>Fecha de llamado a concurso</span><strong>{formatIsoDate(form.fechaLlamadoConcurso)}</strong></div>}
                {canEdit
                  ? <label className="check-label">Tiene llamado a concurso<input type="checkbox" checked={form.tieneLlamadoConcurso} onChange={event => setForm(current => ({ ...current, tieneLlamadoConcurso: event.target.checked }))} /></label>
                  : <div className="detail-field"><span>Tiene llamado a concurso</span><strong>{form.tieneLlamadoConcurso ? 'Sí' : 'No'}</strong></div>}
              </div>
              {detail.datosExtras?.actualizadoEn && <p className="muted">Última actualización de datos extras: {formatDateTime(detail.datosExtras.actualizadoEn)}</p>}
            </div>
            {canEdit && <div className="action-group"><button className="primary" disabled={saving}>{saving ? <><span className="spinner" />Guardando…</> : 'Guardar datos extras'}</button></div>}
          </form>
        </>}
    </section>
  </div>
}
