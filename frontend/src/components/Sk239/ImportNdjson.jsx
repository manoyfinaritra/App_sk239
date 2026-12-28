// ============================================================
// ImportNdjson.jsx
// ⭐ Lecture rapide + feedback lecture pour gros fichiers
// ============================================================

import { useRef, useState } from 'react'

export default function ImportNdjson({ onImport, stats, progress, isImporting, onCancel }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [reading, setReading] = useState(false)   // ⭐ lecture fichier

  function handleFile(file) {
    if (!file || isImporting || reading) return

    const MAX_SIZE = 50 * 1024 * 1024
    if (file.size > MAX_SIZE) {
      onImport(null, file.name, 'Fichier trop volumineux (max 50 Mo)')
      return
    }

    setReading(true)

    const reader = new FileReader()

    // ⭐ Progression de la lecture (0 → 100 %)
    reader.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100)
        onImport(null, file.name, undefined, { readingPct: pct })
      }
    }

    reader.onload = (e) => {
      setReading(false)
      onImport(e.target.result, file.name)
    }

    reader.onerror = () => {
      setReading(false)
      onImport(null, file.name, 'Erreur de lecture du fichier')
    }

    reader.readAsText(file, 'utf-8')
  }

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files?.[0])
  }

  return (
    <div className="sk-card">
      <h3 className="sk-card-title">
        <i className="bi bi-box-arrow-in-down" /> Importer un fichier NDJSON
      </h3>

      {(isImporting || reading) ? (
        <div className="sk-loading">
          <div className="sk-loading-spinner">
            <i className="bi bi-arrow-repeat sk-spin" />
          </div>

          <p className="sk-loading-message">
            {reading
              ? `Lecture du fichier… ${progress?.readingPct ?? 0} %`
              : (progress?.message || 'Chargement…')}
          </p>

          {!reading && (
            <>
              <div className="sk-progress-bar">
                <div
                  className="sk-progress-fill"
                  style={{ width: `${progress?.percent || 0}%` }}
                />
              </div>

              <div className="sk-loading-details">
                <span>{progress?.percent || 0} %</span>
                {progress?.total > 0 && (
                  <span>{progress.current} / {progress.total} ligne(s)</span>
                )}
              </div>

              <button className="sk-btn sk-btn-ghost sk-btn-cancel" onClick={onCancel}>
                <i className="bi bi-x-circle" /> Annuler l'import
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div
            className={`sk-dropzone ${dragging ? 'is-dragging' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <i className="bi bi-cloud-arrow-up sk-dropzone-icon" />
            <p className="sk-dropzone-text">
              <strong>Glissez votre fichier ici</strong>
              <br />
              ou cliquez pour choisir (.ndjson, .json, .txt)
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".ndjson,.json,.txt"
              hidden
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>

          {stats && (
            <div className="sk-import-stats">
              <span className="sk-stat sk-stat-success">
                <i className="bi bi-check-circle" /> {stats.alarms} alarme(s) détectée(s)
              </span>
              {stats.ignored > 0 && (
                <span className="sk-stat sk-stat-muted">
                  <i className="bi bi-dash-circle" /> {stats.ignored} SMS ignoré(s)
                </span>
              )}
              {stats.errors > 0 && (
                <span className="sk-stat sk-stat-danger">
                  <i className="bi bi-exclamation-triangle" /> {stats.errors} ligne(s) invalide(s)
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}