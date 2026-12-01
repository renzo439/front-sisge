import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, message } from './services/http'
import { getReemplazosDashboard, type DashboardMetricItem, type ReemplazosDashboard } from './services/dashboardService'
import { getDashboardOrganizations, hasPermission } from './services/permissions'
import type { Me } from './services/authService'

type Props = {
  token: string
  me: Me | null
  activeOrganizationId: string
}



function MetricBlock({ title, items }: { title: string; items: DashboardMetricItem[] }) {
  const max = Math.max(1, ...items.map(i => i.total))
  return (
    <section className="card">
      <div className="card-heading"><div><h2>{title}</h2></div></div>
      {items.length === 0 ? (
        <p className="empty">Sin datos</p>
      ) : (
        <div className="metric-bars" role="list">
          {items.map((item) => (
            <div className="metric-bar-row" key={`${item.label}-${item.total}`} role="listitem">
              <div className="metric-bar-head"><span className="metric-bar-label" title={item.label}>{item.label || '-'}</span><strong>{item.total}</strong></div>
              <div className="metric-bar-track"><div className="metric-bar-fill" style={{ width: `${(item.total / max) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default function DashboardReemplazos({ token, me, activeOrganizationId }: Props) {
  const isGlobal = Boolean(me?.global)
  const allowedOrgs = useMemo(() => getDashboardOrganizations(me), [me])
  const canViewAll = isGlobal && hasPermission(me, 'DASHBOARD_VER')

  const [organizacionId, setOrganizacionId] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [data, setData] = useState<ReemplazosDashboard | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [forbidden, setForbidden] = useState(false)

  useEffect(() => {
    if (isGlobal) {
      const allowedIds = new Set(allowedOrgs.map(o => String(o.id)))
      if (activeOrganizationId && allowedIds.has(activeOrganizationId)) setOrganizacionId(activeOrganizationId)
      else if (!canViewAll && allowedOrgs.length === 1) setOrganizacionId(String(allowedOrgs[0].id))
      else setOrganizacionId('')
      return
    }
    if (allowedOrgs.length === 1) setOrganizacionId(String(allowedOrgs[0].id))
    else if (allowedOrgs.length > 1 && !organizacionId) setOrganizacionId(String(allowedOrgs[0].id))
  }, [isGlobal, allowedOrgs, activeOrganizationId, canViewAll, organizacionId])

  const orgOptions = useMemo(() => {
    if (isGlobal) return allowedOrgs
    return allowedOrgs
  }, [isGlobal, allowedOrgs])

  const selectedOrgAuthorized = useMemo(() => {
    if (isGlobal && organizacionId === '') return canViewAll
    if (!organizacionId) return false
    return hasPermission(me, 'DASHBOARD_VER', organizacionId)
  }, [isGlobal, organizacionId, canViewAll, me])

  const load = useCallback(async () => {
    if (desde && hasta && desde > hasta) { setError('El rango de fechas es inválido: "desde" debe ser menor o igual a "hasta".'); setData(null); return }
    if (!isGlobal && !organizacionId) { setError('Seleccioná una organización para consultar el dashboard.'); setData(null); return }
    if (!selectedOrgAuthorized) { setForbidden(true); setError('Acceso denegado.'); setData(null); return }
    setLoading(true); setError(''); setForbidden(false)
    try {
      const result = await getReemplazosDashboard(token, {
        organizacionId: organizacionId || undefined,
        desde: desde || undefined,
        hasta: hasta || undefined,
      })
      setData(result)
    } catch (err) {
      setData(null)
      if (err instanceof ApiError && err.status === 403) { setForbidden(true); setError('Acceso denegado.'); return }
      if (err instanceof ApiError && err.status === 400) { setError(err.message || 'Solicitud inválida.'); return }
      setError(message(err))
    } finally { setLoading(false) }
  }, [token, organizacionId, desde, hasta, isGlobal, selectedOrgAuthorized])

  useEffect(() => { void load() }, [load])

  function submit(event: FormEvent) { event.preventDefault(); void load() }

  const hasData = data ? data.total > 0 : false

  return (
    <div className="stack">
      <section className="card filter-card">
        <form className="dashboard-filters" onSubmit={submit}>
          <label>Organización
            <select value={organizacionId} onChange={e => setOrganizacionId(e.target.value)}>
              {isGlobal && canViewAll && <option value="">Todas</option>}
              {!isGlobal && <option value="">Seleccionar organización</option>}
              {isGlobal && !canViewAll && <option value="">Seleccionar organización</option>}
              {orgOptions.map(org => <option key={org.id} value={String(org.id)}>{org.nombre}</option>)}
            </select>
          </label>
          <label>Desde<input type="date" value={desde} onChange={e => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="date" value={hasta} onChange={e => setHasta(e.target.value)} /></label>
          <div className="history-actions"><button className="primary" disabled={loading}>{loading ? 'Cargando…..' : 'Aplicar'}</button></div>
        </form>
      </section>

      {error && <div className="alert error"><span>{error}</span></div>}
      {loading && <section className="card"><p className="empty">Cargando métricas...</p></section>}
      {!loading && forbidden && <section className="card pending-feature"><h2>Acceso denegado</h2><p>No tenés permiso para ver este dashboard.</p></section>}

      {!loading && !forbidden && data && (
        <>
          <section className="dashboard-kpis">
            <div className="card stat-card dashboard-kpi"><span>Total de reemplazos</span><strong>{data.total}</strong></div>
          </section>

          {!hasData ? (
            <section className="card"><p className="empty">Sin datos</p></section>
          ) : (
            <div className="dashboard-metrics-grid">
              <MetricBlock title="Reemplazos por año" items={data.porAnio} />
              <MetricBlock title="Reemplazos por hospital" items={data.porHospital} />
              <MetricBlock title="Por función del titular/reemplazo" items={data.porFuncion} />
              <MetricBlock title="Por tipo de licencia" items={data.porTipoLicencia} />
              <MetricBlock title="Por fecha de carga" items={data.porFechaCarga} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
