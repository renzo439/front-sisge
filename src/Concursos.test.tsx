import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    actualizadoEn: '2026-01-02T10:00:00Z',
  },
}
const page = { content: [concurso], totalElements: 1, totalPages: 1, number: 0, size: 20, first: true, last: true, numberOfElements: 1 }
const summary = {
  archivoOrigen: 'concursos.xlsx', fecha: '2026-01-01T10:00:00Z', totalFilas: 3, insertados: 2, actualizados: 1,
  omitidos: 1, errores: [{ fila: 4, motivo: 'Clave duplicada' }],
}
const allPermissions = ['CONCURSOS_VER', 'CONCURSOS_IMPORTAR', 'CONCURSOS_EDITAR']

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
    vi.clearAllMocks()
  })

  it('persiste la pestaña activa en la URL y abre Edición', async () => {
    const request = vi.fn(async () => page) as unknown as Request
    renderModule(request)

    expect(screen.getByText('Importar concursos')).toBeTruthy()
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
    expect(request).not.toHaveBeenCalled()

    selectFile('grande.xlsx', 11 * 1024 * 1024)
    fireEvent.click(screen.getByText('Importar archivo'))
    expect(await screen.findByText('El archivo supera el tamaño máximo de 10 MB.')).toBeTruthy()
    expect(request).not.toHaveBeenCalled()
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
    expect(screen.getByText('Clave duplicada')).toBeTruthy()
    expect(request).toHaveBeenCalledWith('token', '/api/v1/concursos/importar-excel', expect.objectContaining({ method: 'POST' }))

    fireEvent.click(screen.getByText('Importar otro archivo'))
    expect(screen.queryByText('IMPORTACIÓN COMPLETADA')).toBeNull()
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
})
