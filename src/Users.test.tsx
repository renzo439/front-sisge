import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Users from './Users'
import { ApiError } from './services/http'

type Request = <T>(token: string, path: string, init?: RequestInit) => Promise<T>

const membershipUser = {
  usuarioId: 2, nombre: 'Mariana', apellido: 'Monge', username: 'mmonge',
  email: 'mmonge@sisge.com', estado: 'ACTIVO', rol: 'ADMIN',
}

function renderModule(request: Request, can = true) {
  const onError = vi.fn()
  return { onError, ...render(<Users token="token" can={() => can} request={request} onError={onError} />) }
}

function passwordRequest(passwordResponse = { usuarioId: 2, username: 'mmonge', email: 'mmonge@sisge.com', password: 'NuevaClave123' }, passwordError?: ApiError) {
  return vi.fn(async (_token: string, path: string) => {
    if (path === '/api/v1/organizaciones') return [{ id: 1, nombre: 'MINISTERIO DE SALUD' }]
    if (path === '/api/v1/roles') return []
    if (path === '/api/v1/organizaciones/1/usuarios') return [membershipUser]
    if (path.endsWith('/password')) {
      if (passwordError) throw passwordError
      return passwordResponse
    }
    return []
  }) as unknown as Request
}

async function openPasswordDialog() {
  fireEvent.click((await screen.findAllByText('Cambiar contraseña'))[0])
  return screen.getByLabelText('Nueva contraseña') as HTMLInputElement
}

function fillPasswords(password: string, confirmation: string) {
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: confirmation } })
}

function submitPasswordForm() {
  fireEvent.click(screen.getByText('Cambiar contraseña', { selector: 'button.primary' }))
}

describe('Users - cambio de contraseña', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('muestra la acción, alterna la visibilidad y envía la nueva contraseña', async () => {
    const request = passwordRequest()
    renderModule(request)
    const input = await openPasswordDialog()
    expect(input.type).toBe('password')

    fireEvent.click(screen.getByText('Mostrar'))
    expect(input.type).toBe('text')

    fillPasswords('NuevaClave123', 'NuevaClave123')
    submitPasswordForm()

    await waitFor(() => expect(request).toHaveBeenCalledWith('token', '/api/v1/admin/usuarios/2/password', {
      method: 'PUT', body: JSON.stringify({ password: 'NuevaClave123' }),
    }))
    expect(await screen.findByText('Usuario #2')).toBeTruthy()
    expect(screen.getByText('NuevaClave123')).toBeTruthy()
    expect(screen.getByText('Entregá esta contraseña al usuario. No se volverá a mostrar.')).toBeTruthy()
    expect(screen.getByText('Copiar contraseña')).toBeTruthy()
  })

  it('valida que las contraseñas coincidan antes de enviar', async () => {
    const request = passwordRequest()
    renderModule(request)
    await openPasswordDialog()
    fillPasswords('NuevaClave123', 'OtraClave123')
    submitPasswordForm()

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy()
    expect(vi.mocked(request).mock.calls.some(([, path]) => path.endsWith('/password'))).toBe(false)
  })

  it('valida el mínimo de 8 caracteres', async () => {
    const request = passwordRequest()
    renderModule(request)
    await openPasswordDialog()
    fillPasswords('corta', 'corta')
    submitPasswordForm()

    expect(await screen.findByText('La contraseña debe tener al menos 8 caracteres.')).toBeTruthy()
    expect(vi.mocked(request).mock.calls.some(([, path]) => path.endsWith('/password'))).toBe(false)
  })

  it('muestra el message y los details por campo ante un 400', async () => {
    const request = passwordRequest(undefined, new ApiError('No se pudo cambiar la contraseña', 400, [
      { field: 'password', message: 'La contraseña es demasiado débil' },
    ]))
    renderModule(request)
    await openPasswordDialog()
    fillPasswords('NuevaClave123', 'NuevaClave123')
    submitPasswordForm()

    expect(await screen.findByText('No se pudo cambiar la contraseña')).toBeTruthy()
    expect(screen.getByText('La contraseña es demasiado débil')).toBeTruthy()
    expect(screen.getByText('password:')).toBeTruthy()
  })

  it('muestra el mensaje específico ante un 403', async () => {
    const request = passwordRequest(undefined, new ApiError('Forbidden', 403))
    renderModule(request)
    await openPasswordDialog()
    fillPasswords('NuevaClave123', 'NuevaClave123')
    submitPasswordForm()

    expect(await screen.findByText('No tienes permiso para cambiar contraseñas')).toBeTruthy()
  })

  it('oculta la acción sin el permiso USUARIOS_GESTIONAR', async () => {
    const request = passwordRequest()
    renderModule(request, false)
    expect(await screen.findByText('Monge, Mariana')).toBeTruthy()
    expect(screen.queryByText('Cambiar contraseña')).toBeNull()
  })
})
