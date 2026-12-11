import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Concursos from './Concursos'
import { ApiError } from './services/http'

type Request = <T>(token: string, path: string, init?: RequestInit) => Promise<T>

const concurso = {
  id: 1, claveUnica: 'clave-1', reparticionCodigo: '6118', reparticionNombre: 'Hospital Central', num: '1', cod: 'C1',
  escalafon: 'Profesional', codCategoria: 'A', categoria: 'Categoría A', apellidoYNombre: 'Pérez, Ana', nombreLimpio: 'Ana Pérez',
  etiquetaVacante: 'Vacante 1', esVacante: true, dni: '30111222', cuil: '27301112223', fecIngreso: '2020-01-01', fecEgreso: null,
  sitRevista: 'Permanente', estado: 'Abierto', especialidadAgrupamiento: 'Clínica', instLegal: 'Resolución', nroInst: '123',
  fecInst: '2024-02-01', tomaRazon: null, modificado: null, titulo: 'Médico', cupof: 'CUPOF-1', ingresoAdmPub: '2010-01-01',
  antigTotalFecha: '10 años', adicPuesto: 'No', filaOrigen: 5, archivoOrigen: 'concursos.xlsx', importadoEn: '2026-01-01T10:00:00Z',
  actualizadoEn: '2026-01-02T10:00:00Z',
  datosExtras: {
    categoriaVacante: 'Categoría B', agrupamiento: 'Agrupamiento 1', unidadOrganizacionOrigen: 'UDEO 1',
    categoriaSolicitada: 'Categoría C', ganador: 'Ganador 1', cuilExtra: '20-12345678-9', numeroExpediente: 'EX-1',
    numeroResolucion: 'RES-1', numeroActa: 'ACTA-1', fechaLlamadoConcurso: '2026-03-15', tieneLlamadoConcurso: true,
    actualizadoEn: '2026-01-02T10:00:00Z',
  },
}
const page = { content: [concurso], totalElements: 1, totalPages: 1, number: 0, size: 20, first: true, last: true, numberOfElements: 1 }
const summary = {
  archivoOrigen: 'concursos.xlsx', fecha: '2026-01-01T10:00:00Z',
  archivoModificadoEn: '2025-12-30T18:30:00Z', archivoModificadoPor: 'Oficina de Concursos',
  totalFilas: 3, insertados: 2, actualizados: 1,
  omitidos: 1, errores: [{ fila: 4, motivo: 'Clave duplicada' }],
}
const lastImport = {
  id: 5, archivoOrigen: 'concursos.xlsx', fecha: '2026-01-01T09:00:00Z', usuario: 'Ana Pérez',
  archivoModificadoEn: '2025-12-30T18:30:00Z', archivoModificadoPor: 'Oficina de Concursos',
  totalFilas: 10, insertados: 7, actualizados: 2, omitidos: 1,
}
const allPermissions = ['CONCURSOS_VER', 'CONCURSOS_IMPORTAR', 'CONCURSOS_EDITAR']
const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL

function renderModule(request: Request, permissions: string[] = allPermissions, path = '/concursos') {
  window.history.replaceState({}, '', path)
  return render(<Concursos token="token" can={permission => permissions.includes(permission)} request={request} />)
}

function selectFile(name = 'concursos.xlsx', size?: number) {
  const input = screen.getByLabelText('Archivo Excel')
  const file = new File(['datos'], name)
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size })
  fireEvent.change(input, { target: { files: [file] } })
}

describe('Concursos', () => {
  afterEach(() => {
    cleanup()
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    URL.createObjectURL = originalCreateObjectURL
    URL.revokeObjectURL = originalRevokeObjectURL
  })

  it('muestra la última importación y su usuario al abrir migración', async () => {
    const request = vi.fn(async (_token: string, path: string) => path.includes('importaciones/ultima') ? lastImport : page) as unknown as Request
    renderModule(request)

    expect(await screen.findByText('Ana Pérez', { exact: false })).toBeTruthy()
    expect(screen.getByText('concursos.xlsx')).toBeTruthy()
    expect(screen.getByText(/Última actualización del archivo/)).toBeTruthy()
  })

  it('avisa cuando todavía no se realizó ninguna importación', async () => {
    const request = vi.fn(async (_token: string, path: string) => path.includes('importaciones/ultima') ? null : page) as unknown as Request
    renderModule(request)

    expect(await screen.findByText('Todavía no se realizó ninguna importación.')).toBeTruthy()
  })

  it('persiste la pestaña activa en la URL y abre Edición', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request)

    expect(screen.getByText('Importar vacantes')).toBeTruthy()
    fireEvent.click(screen.getByText('Edición'))
    expect(`${window.location.pathname}${window.location.search}`).toBe('/concursos?tab=edicion')
    expect(await screen.findByText('Pérez, Ana')).toBeTruthy()
  })

  it('abre directamente la pestaña Edición desde la URL', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    expect(await screen.findByText('Pérez, Ana')).toBeTruthy()
  })

  it('muestra los mensajes de permiso de cada pestaña', () => {
    const request = vi.fn(async () => page) as unknown as Request
    const migration = renderModule(request, ['CONCURSOS_VER'])
    expect(screen.getByText('Sin permiso para importar')).toBeTruthy()
    migration.unmount()

    renderModule(request, ['CONCURSOS_IMPORTAR'], '/concursos?tab=edicion')
    expect(screen.getByText('Sin permiso para consultar concursos')).toBeTruthy()
  })

  it('consulta la primera página sin enviar filtros vacíos', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    expect(vi.mocked(request).mock.calls[0][1]).toBe('/api/v1/concursos?page=0&size=20')
  })

  it('envía los filtros activos a la API', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')

    fireEvent.change(screen.getByLabelText('Repartición'), { target: { value: 'Hospital' } })
    fireEvent.change(screen.getByLabelText('Escalafón'), { target: { value: 'Profesional' } })
    fireEvent.change(screen.getByLabelText('Apellido y nombre'), { target: { value: 'Pérez' } })
    fireEvent.change(screen.getByLabelText('Búsqueda general'), { target: { value: 'EX-1' } })
    fireEvent.click(screen.getByText('Buscar'))

    await waitFor(() => expect(vi.mocked(request).mock.calls.some(([, path]) => path.includes('reparticion=Hospital') && path.includes('escalafon=Profesional') && path.includes('apellidoNombre=P%C3%A9rez') && path.includes('q=EX-1'))).toBe(true))
  })

  it('pagina los resultados en el servidor', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ ...page, totalPages: 2, last: false })
      .mockResolvedValueOnce({ ...page, number: 1, totalPages: 2, last: true }) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    fireEvent.click(await screen.findByText('Siguiente'))
    await waitFor(() => expect(vi.mocked(request).mock.calls.some(([, path]) => path.includes('page=1'))).toBe(true))
  })

  it('valida extensión y tamaño antes de importar', async () => {
    const request = vi.fn(async () => summary) as unknown as Request
    renderModule(request)

    selectFile('datos.csv')
    fireEvent.click(screen.getByText('Importar archivo'))
    expect(await screen.findByText('El archivo debe tener extensión .xlsx o .xls.')).toBeTruthy()
    expect(vi.mocked(request).mock.calls.some(([, path]) => path.includes('importar-excel'))).toBe(false)

    selectFile('grande.xlsx', 11 * 1024 * 1024)
    fireEvent.click(screen.getByText('Importar archivo'))
    expect(await screen.findByText('El archivo supera el tamaño máximo de 10 MB.')).toBeTruthy()
    expect(vi.mocked(request).mock.calls.some(([, path]) => path.includes('importar-excel'))).toBe(false)
  })

  it('acepta archivos .xls', async () => {
    const request = vi.fn(async () => summary) as unknown as Request
    renderModule(request)
    selectFile('concursos.xls')
    fireEvent.click(screen.getByText('Importar archivo'))

    expect(await screen.findByText('IMPORTACIÓN COMPLETADA')).toBeTruthy()
    expect(request).toHaveBeenCalledWith('token', '/api/v1/concursos/importar-excel', expect.objectContaining({ method: 'POST' }))
  })

  it('muestra el resumen, las filas omitidas y reinicia la importación', async () => {
    const request = vi.fn(async () => summary) as unknown as Request
    renderModule(request)
    selectFile()
    fireEvent.click(screen.getByText('Importar archivo'))

    expect(await screen.findByText('IMPORTACIÓN COMPLETADA')).toBeTruthy()
    expect(screen.getByText(/3 filas procesadas/)).toBeTruthy()
    expect(screen.getByText(/Oficina de Concursos/)).toBeTruthy()
    expect(screen.getByText('Clave duplicada')).toBeTruthy()
    expect(request).toHaveBeenCalledWith('token', '/api/v1/concursos/importar-excel', expect.objectContaining({ method: 'POST' }))

    fireEvent.click(screen.getByText('Importar otro archivo'))
    expect(screen.queryByText('IMPORTACIÓN COMPLETADA')).toBeNull()
  })

  it('avisa cuando el Excel no informa fecha ni usuario de última actualización', async () => {
    const request = vi.fn(async () => ({ ...summary, archivoModificadoEn: null, archivoModificadoPor: null })) as unknown as Request
    renderModule(request)
    selectFile()
    fireEvent.click(screen.getByText('Importar archivo'))

    expect(await screen.findByText('El archivo no informa la fecha ni el usuario de su última actualización.')).toBeTruthy()
  })

  it('refresca la lista de Edición después de importar', async () => {
    const request = vi.fn(async (_token: string, path: string) => path.includes('importar-excel') ? summary : page) as unknown as Request
    renderModule(request)
    selectFile()
    fireEvent.click(screen.getByText('Importar archivo'))
    await screen.findByText('IMPORTACIÓN COMPLETADA')

    fireEvent.click(screen.getByText('Edición'))
    expect(await screen.findByText('Pérez, Ana')).toBeTruthy()
    expect(vi.mocked(request).mock.calls.some(([, path]) => path.startsWith('/api/v1/concursos?page=0'))).toBe(true)
  })

  it('muestra mensajes claros para 400, 413, 403 y 500 al importar', async () => {
    for (const [status, expected] of [[400, 'El archivo no es válido o no pudo procesarse.'], [413, 'demasiado grande'], [403, 'No tenés permiso'], [500, 'error en el servidor']] as const) {
      const request = vi.fn(async () => { throw new ApiError('', status) }) as unknown as Request
      const view = renderModule(request)
      selectFile()
      fireEvent.click(screen.getByText('Importar archivo'))
      expect((await screen.findAllByText(new RegExp(expected, 'i'))).length).toBeGreaterThan(0)
      view.unmount()
    }
  })

  it('informa errores al consultar la lista', async () => {
    const request = vi.fn(async () => { throw new ApiError('Error', 403) }) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    expect(await screen.findByText('Sin permiso para consultar concursos.')).toBeTruthy()
  })

  it('carga el detalle y guarda los datos extras con semántica de limpieza', async () => {
    const updated = { ...concurso, datosExtras: { ...concurso.datosExtras, ganador: 'Nuevo ganador', numeroExpediente: null } }
    const request = vi.fn(async (_token: string, path: string) => {
      if (path === '/api/v1/concursos/1') return concurso
      if (path.endsWith('/datos-extras')) return updated
      return page
    }) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Ver detalle'))

    expect(await screen.findByText('Detalle del concurso')).toBeTruthy()
    expect(screen.queryByText('clave-1')).toBeNull()
    fireEvent.change(screen.getByLabelText('Ganador'), { target: { value: 'Nuevo ganador' } })
    fireEvent.change(screen.getByLabelText('Número de expediente'), { target: { value: '' } })
    fireEvent.click(screen.getByText('Guardar datos extras'))

    await waitFor(() => expect(vi.mocked(request).mock.calls.some(([, path]) => path.endsWith('/datos-extras'))).toBe(true))
    const call = vi.mocked(request).mock.calls.find(([, path]) => path.endsWith('/datos-extras'))
    expect(call?.[2]).toMatchObject({ method: 'PATCH' })
    const body = JSON.parse(String(call?.[2]?.body))
    expect(body.ganador).toBe('Nuevo ganador')
    expect(body.numeroExpediente).toBe('')
    expect(body.categoriaVacante).toBe('Categoría B')
  })

  it('muestra el detalle en modo consulta sin permitir guardar', async () => {
    const request = vi.fn(async (_token: string, path: string) => path === '/api/v1/concursos/1' ? concurso : page) as unknown as Request
    renderModule(request, ['CONCURSOS_VER'], '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Ver detalle'))

    expect(await screen.findByText('Detalle del concurso')).toBeTruthy()
    expect(screen.queryByText('Guardar datos extras')).toBeNull()
    expect(screen.getByText(/No tenés permiso para editar los datos extras/)).toBeTruthy()
  })

  it('indica en el listado si la vacante tiene llamado a concurso', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    const name = await screen.findByText('Pérez, Ana')
    const row = name.closest('tr')
    expect(row).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Llamado' })).toBeTruthy()
    expect(within(row!).getAllByText('Sí')).toHaveLength(2)
  })

  it('muestra solo la acción Ver detalle en la grilla', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request, ['CONCURSOS_VER'], '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    expect(screen.getByRole('button', { name: 'Ver detalle' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Datos extras' })).toBeNull()
  })

  it('genera el reporte PDF con los filtros actuales del formulario', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    const fetchMock = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(new Blob(['pdf'], { type: 'application/pdf' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    const create = vi.fn(() => 'blob:reporte')
    const revoke = vi.fn()
    URL.createObjectURL = create as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL

    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.change(screen.getByLabelText('Repartición'), { target: { value: 'Hospital Central' } })
    fireEvent.change(screen.getByLabelText('Escalafón'), { target: { value: 'Profesional' } })
    fireEvent.click(screen.getByText('Exportar PDF'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/v1/concursos/reporte/llamados?reparticion=Hospital+Central&escalafon=Profesional')
    expect(init).toMatchObject({ headers: { Authorization: 'Bearer token' } })
    expect(create).toHaveBeenCalled()
    expect(open).toHaveBeenCalledWith('blob:reporte', '_blank', 'noopener')
  })

  it('exporta Excel con los filtros actuales y fuerza descarga', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    const fetchMock = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    const create = vi.fn(() => 'blob:excel')
    const revoke = vi.fn()
    URL.createObjectURL = create as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL
    const click = vi.fn()
    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName)
      if (tagName.toLowerCase() === 'a') (el as HTMLAnchorElement).click = click as unknown as () => void
      return el
    })

    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.change(screen.getByLabelText('Apellido y nombre'), { target: { value: 'Pérez' } })
    fireEvent.click(screen.getByText('Exportar Excel'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/concursos/reporte/llamados/excel?apellidoNombre=P%C3%A9rez')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer token' } })
    expect(open).not.toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:excel')
  })

  it('no envía filtros vacíos al generar el reporte', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    const fetchMock = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(new Blob(['pdf']), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(window, 'open').mockReturnValue({} as Window)
    URL.createObjectURL = vi.fn(() => 'blob:reporte') as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL

    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Exportar PDF'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/concursos\/reporte\/llamados$/)
  })

  it('muestra el mensaje de 403 al generar el reporte', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ timestamp: '2026-01-01T00:00:00Z', status: 403, message: 'Forbidden', details: [] }), { status: 403, headers: { 'Content-Type': 'application/json' } })))
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Exportar PDF'))

    expect(await screen.findByText('No tenés permiso para generar el reporte')).toBeTruthy()
  })

  it('muestra un mensaje de red cuando no se puede generar el reporte', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Exportar PDF'))

    expect(await screen.findByText('No se pudo generar el reporte. Intentá nuevamente.')).toBeTruthy()
  })

  it('precarga y guarda resolución, acta, fecha y llamado a concurso', async () => {
    const updated = {
      ...concurso,
      datosExtras: {
        ...concurso.datosExtras,
        numeroResolucion: 'RES-2026-045', numeroActa: '', fechaLlamadoConcurso: '2026-04-01', tieneLlamadoConcurso: true,
      },
    }
    const request = vi.fn(async (_token: string, path: string) => {
      if (path === '/api/v1/concursos/1') return concurso
      if (path.endsWith('/datos-extras')) return updated
      return page
    }) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Ver detalle'))
    await screen.findByText('Detalle del concurso')

    expect((screen.getByLabelText('N° de resolución') as HTMLInputElement).value).toBe('RES-1')
    expect((screen.getByLabelText('N° de acta') as HTMLInputElement).value).toBe('ACTA-1')
    expect((screen.getByLabelText('Fecha de llamado a concurso') as HTMLInputElement).value).toBe('2026-03-15')
    expect((screen.getByLabelText('Tiene llamado a concurso') as HTMLInputElement).checked).toBe(true)

    fireEvent.change(screen.getByLabelText('N° de resolución'), { target: { value: 'RES-2026-045' } })
    fireEvent.change(screen.getByLabelText('N° de acta'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Fecha de llamado a concurso'), { target: { value: '2026-04-01' } })
    fireEvent.click(screen.getByText('Guardar datos extras'))

    await waitFor(() => expect(vi.mocked(request).mock.calls.some(([, path]) => path.endsWith('/datos-extras'))).toBe(true))
    const call = vi.mocked(request).mock.calls.find(([, path]) => path.endsWith('/datos-extras'))
    const body = JSON.parse(String(call?.[2]?.body))
    expect(body.numeroResolucion).toBe('RES-2026-045')
    expect(body.numeroActa).toBe('')
    expect(body.fechaLlamadoConcurso).toBe('2026-04-01')
    expect(body.tieneLlamadoConcurso).toBe(true)

    await waitFor(() => expect(screen.queryByText('Detalle del concurso')).toBeNull())
    expect(await screen.findByText('Datos guardados.')).toBeTruthy()
  })

  it('mantiene el modal abierto y muestra los detalles cuando el backend rechaza la fecha', async () => {
    const request = vi.fn(async (_token: string, path: string) => {
      if (path === '/api/v1/concursos/1') return concurso
      if (path.endsWith('/datos-extras')) {
        throw new ApiError('Validation failed', 400, [{ field: 'fechaLlamadoConcurso', message: 'must use format yyyy-MM-dd' }])
      }
      return page
    }) as unknown as Request
    renderModule(request, allPermissions, '/concursos?tab=edicion')
    await screen.findByText('Pérez, Ana')
    fireEvent.click(screen.getByText('Ver detalle'))
    await screen.findByText('Detalle del concurso')
    fireEvent.change(screen.getByLabelText('Fecha de llamado a concurso'), { target: { value: '2026-04-01' } })
    fireEvent.click(screen.getByText('Guardar datos extras'))

    expect(await screen.findByText('Validation failed')).toBeTruthy()
    expect(screen.getByText('must use format yyyy-MM-dd')).toBeTruthy()
    expect(screen.getByText('Detalle del concurso')).toBeTruthy()
  })
})
