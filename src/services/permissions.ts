import type { Me } from './authService'

export const MODULE_PERMISSIONS = {
  dashboard: ['DASHBOARD_VER'],
  personal: ['LEGAJOS_VER', 'PERSONAL_VER', 'PERSONAL_IMPORTAR', 'PERSONAL_REVISAR', 'PERSONAL_VALIDAR', 'PERSONAL_APROBAR', 'PERSONAL_CONSOLIDAR'],
  auditoria: ['AUDITORIA_VER'],
  administracion: ['USUARIOS_GESTIONAR', 'PERMISOS_GESTIONAR', 'ORGANIZACIONES_GESTIONAR', 'ROLES_GESTIONAR'],
  reemplazos: ['REEMPLAZANTES_VER', 'REEMPLAZOS_NUEVA_CARGA', 'REEMPLAZOS_IMPORTACIONES', 'REEMPLAZOS_PENDIENTE_REVISION', 'IMPORTACIONES_APROBAR', 'IMPORTACIONES_CERRAR'],
  concursos: ['CONCURSOS_VER', 'CONCURSOS_IMPORTAR', 'CONCURSOS_EDITAR'],
} as const

export const REEMPLAZOS_ROUTE_PERMISSIONS = {
  '/reemplazos/nueva-carga': ['REEMPLAZOS_NUEVA_CARGA'],
  '/reemplazos/importaciones': ['REEMPLAZOS_IMPORTACIONES'],
  '/reemplazos/pendientes': ['REEMPLAZOS_PENDIENTE_REVISION'],
  '/reemplazos/migrar-historico': ['IMPORTACIONES_APROBAR', 'IMPORTACIONES_CERRAR'],
  '/reemplazos/historico': ['REEMPLAZANTES_VER'],
} as const

function hasPermissionInOrg(me: Me, code: string, organizacionId?: number | string): boolean {
  const orgPerms = me.organizationPermissions ?? {}
  if (organizacionId !== undefined && organizacionId !== null && organizacionId !== '') {
    const perms = orgPerms[String(organizacionId)]
    return Array.isArray(perms) && perms.includes(code)
  }
  return Object.values(orgPerms).some(perms => Array.isArray(perms) && perms.includes(code))
}

export function hasPermission(me: Me | null | undefined, code: string, organizacionId?: number | string): boolean {
  if (!me) return false
  const globalPerms = me.globalPermissions ?? []
  if (globalPerms.includes(code)) return true
  if (hasPermissionInOrg(me, code, organizacionId)) return true
  if (Array.isArray(me.permissions) && me.permissions.includes(code)) return true
  return false
}

export function hasAnyPermission(me: Me | null | undefined, codes: readonly string[], organizacionId?: number | string): boolean {
  return codes.some(code => hasPermission(me, code, organizacionId))
}

export function canViewDashboardReemplazos(me: Me | null | undefined, organizacionId?: number | string): boolean {
  return hasPermission(me, 'DASHBOARD_VER', organizacionId)
}

export function getDashboardOrganizations(me: Me | null | undefined): { id: number; nombre: string }[] {
  if (!me) return []
  const orgPerms = me.organizationPermissions ?? {}
  const orgIds = Object.keys(orgPerms).filter(id => {
    const perms = orgPerms[id]
    return Array.isArray(perms) && perms.includes('DASHBOARD_VER')
  })
  const fromMe = (me.organizaciones ?? []).filter(o => orgIds.includes(String(o.id)))
  if (fromMe.length > 0) return fromMe
  if (me.organizacion && orgIds.includes(String(me.organizacion.id))) return [me.organizacion]
  return orgIds.map(id => ({ id: Number(id), nombre: `Organización ${id}` }))
}

export function canAccessReemplazos(me: Me | null | undefined): boolean {
  return hasPermission(me, 'REEMPLAZANTES_VER') || hasAnyPermission(me, ['REEMPLAZOS_NUEVA_CARGA', 'REEMPLAZOS_IMPORTACIONES', 'REEMPLAZOS_PENDIENTE_REVISION', 'IMPORTACIONES_APROBAR', 'IMPORTACIONES_CERRAR'])
}

export function canAccessReemplazosRoute(me: Me | null | undefined, path: string): boolean {
  if (path === '/reemplazos') return canAccessReemplazos(me)
  if (path.startsWith('/reemplazos/importaciones/')) return hasPermission(me, 'REEMPLAZOS_IMPORTACIONES')
  const required = REEMPLAZOS_ROUTE_PERMISSIONS[path as keyof typeof REEMPLAZOS_ROUTE_PERMISSIONS]
  if (required) return required.every(code => hasPermission(me, code))
  return hasPermission(me, 'REEMPLAZANTES_VER')
}

export function canAccessConcursos(me: Me | null | undefined): boolean {
  return hasPermission(me, 'CONCURSOS_VER')
}

export function canAccessPersonal(me: Me | null | undefined): boolean { return hasPermission(me, 'LEGAJOS_VER') || hasPermission(me, 'PERSONAL_VER') }
export function canAccessAuditoria(me: Me | null | undefined): boolean { return hasPermission(me, 'AUDITORIA_VER') }
export function canAccessAdministracion(me: Me | null | undefined): boolean { return hasAnyPermission(me, MODULE_PERMISSIONS.administracion) }
export function canAccessDashboard(me: Me | null | undefined): boolean { return canViewDashboardReemplazos(me) }
export function canAccessConfiguracion(): boolean { return true }

export function getDefaultPath(me: Me | null | undefined): string {
  if (hasPermission(me, 'DASHBOARD_VER')) return '/dashboard'
  if (canAccessReemplazos(me)) return hasPermission(me, 'REEMPLAZANTES_VER') ? '/reemplazos/historico' : '/reemplazos'
  if (canAccessPersonal(me)) return '/personal/legajos'
  if (canAccessAuditoria(me)) return '/auditoria/relevamiento'
  if (canAccessConcursos(me)) return '/concursos'
  if (canAccessAdministracion(me)) return '/administracion/usuarios'
  return '/configuracion/perfil'
}
