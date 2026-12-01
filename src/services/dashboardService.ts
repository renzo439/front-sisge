import { api } from './http'

export type DashboardMetricItem = { label: string; total: number }

export type ReemplazosDashboard = {
  organizacionId: number | null
  total: number
  porAnio: DashboardMetricItem[]
  porHospital: DashboardMetricItem[]
  porFuncion: DashboardMetricItem[]
  porTipoLicencia: DashboardMetricItem[]
  porFechaCarga: DashboardMetricItem[]
}

export type DashboardFilters = {
  organizacionId?: number | string
  desde?: string
  hasta?: string
}

export async function getReemplazosDashboard(token: string, filters: DashboardFilters): Promise<ReemplazosDashboard> {
  const params = new URLSearchParams()
  if (filters.organizacionId !== undefined && filters.organizacionId !== '') params.set('organizacionId', String(filters.organizacionId))
  if (filters.desde) params.set('desde', filters.desde)
  if (filters.hasta) params.set('hasta', filters.hasta)
  const query = params.toString()
  return api<ReemplazosDashboard>(token, `/api/v1/dashboard/reemplazos${query ? `?${query}` : ''}`)
}
