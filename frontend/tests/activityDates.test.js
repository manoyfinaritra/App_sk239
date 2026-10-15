import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activityInputISO, activityLocalInput, activityDateTime } from '../src/services/activityDates.js'

test('Historique : dates de Madagascar indépendantes du fuseau du poste, secondes conservées', () => {
  assert.equal(activityInputISO('2026-10-15T03:25:42'), '2026-10-15T00:25:42Z')
  assert.equal(activityLocalInput('2026-10-15T00:25:42Z'), '2026-10-15T03:25:42')
  assert.equal(activityInputISO('2026-10-15T01:00'), '2026-10-14T22:00:00Z')
  assert.match(activityDateTime('2026-10-15T00:25:42Z'), /03:25:42/)
  assert.throws(() => activityInputISO('2026-02-30T10:00:00'), /invalide/)
  assert.throws(() => activityInputISO(''), /requises/)
})
test('Historique : une relève de 48 heures traverse correctement minuit', () => {
  const start = activityInputISO('2026-10-13T07:00:00')
  const end = activityInputISO('2026-10-15T07:00:00')
  assert.equal(new Date(end) - new Date(start), 48 * 3600000)
})
