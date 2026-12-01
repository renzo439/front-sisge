import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DashboardReemplazos from './DashboardReemplazos'
import { ApiError } from './services/http'
import type { Me } from './services/authService'

const mockGet = vi.fn()

vi.mock('./services/dashboardService', () => ({
  getReemplazosDashboard: (...args: unknown[]) => mockGet(...args),
}))

const baseMe = (overrides: Partial<Me> = {}): Me => ({
  id: 1, nombre: 'Ana', apellido: 'Perez', username: 'ana', email: 'ana@test.com',
  rolGlobal: null, global: false, permissions: ['DASHBOARD_VER'], organizacionId: 10,
  organizacion: { id: 10, nombre: 'Org 10', udeo: 'U1' },
  organizaciones: [{ id: 10, nombre: 'Org 10', udeo: 'U1' }],
  globalPermissions: [], organizationPermissions: { '10': ['DASHBOARD_VER'] },
  ...overrides,
})

const metricsResponse = {
  organizacionId: 10, total: 5,
  porAnio: [{ label: '2026', total: 5 }],
  porHospital: [{ label: 'Hospital', total: 5 }],
  porFuncion: [{ label: 'Enfermería', total: 5 }],
  porTipoLicencia: [{ label: 'Médica', total: 5 }],
  porFechaCarga: [{ label: '2026-01-01', total: 5 }],
}

describe('DashboardReemplazos', () => {
  afterEach(() => { cleanup(); mockGet.mockReset() })

  it('carga métricas para usuario con permiso', async () => {
    mockGet.mockResolvedValue(metricsResponse)
    render(<DashboardReemplazos token="t" me={baseMe()} activeOrganizationId="10" />)
    expect(await screen.findByText('Total de reemplazos')).toBeTruthy()
    expect(screen.getAllByText('5').length).toBeGreaterThan(0)
    expect(screen.getByText('Reemplazos por año')).toBeTruthy()
    await waitFor(() => expect(mockGet).toHaveBeenCalled())
  })

  it('muestra acceso denegado en 403', async () => {
    mockGet.mockRejectedValue(new ApiError('forbidden', 403))
    render(<DashboardReemplazos token="t" me={baseMe()} activeOrganizationId="10" />)
    expect((await screen.findAllByText(/Acceso denegado/i)).length).toBeGreaterThan(0)
  })
})
