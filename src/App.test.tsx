import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { getMe, type Me } from './services/authService'

const me = {
  id: 1,
  nombre: 'Ana',
  apellido: 'Pérez',
  username: 'ana',
  email: 'ana@example.com',
  rolGlobal: 'ADMIN',
  global: true,
  permissions: ['IMPORTACIONES_APROBAR', 'IMPORTACIONES_CERRAR'],
  organizacionId: null,
  organizacion: null,
  organizaciones: [],
  globalPermissions: [],
  organizationPermissions: {},
} satisfies Me

vi.mock('./services/authService', () => ({ getMe: vi.fn(async () => me), login: vi.fn() }))

describe('App', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
    window.history.replaceState({}, '', '/')
    vi.clearAllMocks()
  })

  it('conserva el archivo seleccionado al refrescar permisos por focus', async () => {
    sessionStorage.setItem('sisge-token', 'token')
    window.history.replaceState({}, '', '/reemplazos/migrar-historico')
    render(<App />)
    await screen.findByText('Migrar histórico consolidado')

    fireEvent.change(screen.getByLabelText('Archivo Excel'), { target: { files: [new File(['x'], 'historico.xlsx')] } })
    expect(screen.getByText('historico.xlsx')).toBeTruthy()

    fireEvent.focus(window)
    await waitFor(() => expect(vi.mocked(getMe)).toHaveBeenCalledTimes(2))
    expect(screen.getByText('historico.xlsx')).toBeTruthy()
    expect(screen.queryByText('Cargando permisos…')).toBeNull()
  })

  it('muestra el acceso a Concursos con el permiso CONCURSOS_VER', async () => {
    sessionStorage.setItem('sisge-token', 'token')
    vi.mocked(getMe).mockResolvedValueOnce({ ...me, globalPermissions: ['CONCURSOS_VER'] })
    window.history.replaceState({}, '', '/concursos')
    render(<App />)
    expect(await screen.findByRole('button', { name: /Concursos/ })).toBeTruthy()
    expect(await screen.findByText('Sin permiso para importar')).toBeTruthy()
  })

  it('oculta el acceso a Concursos sin el permiso CONCURSOS_VER', async () => {
    sessionStorage.setItem('sisge-token', 'token')
    window.history.replaceState({}, '', '/concursos')
    render(<App />)
    await screen.findAllByText('Reemplazos')
    expect(screen.queryByRole('button', { name: /Concursos/ })).toBeNull()
  })

  it('muestra Concursos cuando el permiso viene de la organización', async () => {
    sessionStorage.setItem('sisge-token', 'token')
    vi.mocked(getMe).mockResolvedValueOnce({
      ...me,
      global: false,
      permissions: ['CONCURSOS_EDITAR', 'CONCURSOS_IMPORTAR', 'CONCURSOS_VER'],
      organizacionId: 1,
      organizacion: { id: 1, nombre: 'MINISTERIO DE SALUD', udeo: 'R 1' },
      organizaciones: [{ id: 1, nombre: 'MINISTERIO DE SALUD', udeo: 'R 1' }],
      globalPermissions: [],
      organizationPermissions: { '1': ['CONCURSOS_EDITAR', 'CONCURSOS_IMPORTAR', 'CONCURSOS_VER'] },
    })
    window.history.replaceState({}, '', '/concursos')
    render(<App />)
    expect(await screen.findByRole('button', { name: /Concursos/ })).toBeTruthy()
  })

  it('descarta el token persistido en localStorage y pide credenciales', async () => {
    localStorage.setItem('sisge-token', 'token-viejo')
    render(<App />)
    expect(await screen.findByText('Bienvenido')).toBeTruthy()
    expect(localStorage.getItem('sisge-token')).toBeNull()
    expect(vi.mocked(getMe)).not.toHaveBeenCalled()
  })
})
