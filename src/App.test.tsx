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
    window.history.replaceState({}, '', '/')
    vi.clearAllMocks()
  })

  it('conserva el archivo seleccionado al refrescar permisos por focus', async () => {
    localStorage.setItem('sisge-token', 'token')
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
})
