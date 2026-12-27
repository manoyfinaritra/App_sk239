// ============================================================
// FilterBar.jsx
// Barre de filtres : date début/fin, type d'événement, site.
// ============================================================

export default function FilterBar({ filters, setFilters, options, count }) {
  function update(key, value) {
    setFilters({ ...filters, [key]: value })
  }

  function reset() {
    setFilters({ dateFrom: '', dateTo: '', eventType: 'all', site: 'all' })
  }

  return (
    <div className="sk-card">
      <h3 className="sk-card-title">
        <i className="bi bi-funnel" /> Filtrer les alarmes
      </h3>

      <div className="sk-filter-grid">
        <div className="sk-field">
          <label>Du</label>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => update('dateFrom', e.target.value)}
          />
        </div>

        <div className="sk-field">
          <label>Au</label>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => update('dateTo', e.target.value)}
          />
        </div>

        <div className="sk-field">
          <label>Type d'événement</label>
          <select
            value={filters.eventType}
            onChange={(e) => update('eventType', e.target.value)}
          >
            <option value="all">Tous</option>
            {options.events.map((ev) => (
              <option key={ev} value={ev}>{ev}</option>
            ))}
          </select>
        </div>

        <div className="sk-field">
          <label>Site</label>
          <select
            value={filters.site}
            onChange={(e) => update('site', e.target.value)}
          >
            <option value="all">Tous</option>
            {options.sites.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="sk-filter-footer">
        <span className="sk-stat sk-stat-success">
          <i className="bi bi-search" /> {count} alarme(s) correspondent au filtre
        </span>
        <button className="sk-btn sk-btn-ghost" onClick={reset}>
          <i className="bi bi-arrow-counterclockwise" /> Réinitialiser
        </button>
      </div>
    </div>
  )
}