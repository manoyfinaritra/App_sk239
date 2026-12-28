import { sk239Signal } from '../src/services/sk239Codes.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyzeSchedules, scheduleEvents, scheduleTimestamp } from '../src/services/schedules.js'
import { sites } from '../src/services/synchronic/parser.js'

const day = '2026-10-15'
const banks = [{ nom: 'BRED BANQUE TEST' }, { nom: 'BRED BANQUE SANS DONNÉES' }, { nom: 'GAB BRED BANQUE TEST' }]
const event = (detector, time, site = banks[0].nom) => ({ detector, alarm_time: `${day} ${time}`, site })
const result = events => analyzeSchedules(events, banks, day).rows.find(row => row.site === banks[0].nom)

test('Horaires : limites exactes et plage autorisée, sans imposer une ouverture à 06:00', () => {
  assert.equal(result([event('c1', '06:00:00'), event('b1', '21:30:00')]).status, 'compliant')
  assert.equal(result([event('c4', '08:30:00'), event('b7', '18:00:00')]).status, 'compliant')
  assert.equal(result([event('c1', '05:59:59'), event('b1', '21:30:00')]).status, 'anomaly')
  const late = result([event('c1', '06:00:00'), event('b1', '21:30:01')])
  assert.equal(late.status, 'anomaly'); assert.equal(late.late[0].time, '21:30:01')
})
test('Horaires : toutes les anomalies, événements non triés, doublons et plusieurs cycles', () => {
  const events = [event('b1', '22:00:00'), event('c1', '07:00:00'), event('b1', '20:00:00'), event('c1', '05:30:00'), event('c1', '05:30:00')]
  const row = result(events)
  assert.equal(row.opening, '05:30:00'); assert.equal(row.closing, '22:00:00')
  assert.equal(row.count, 5); assert.equal(row.early.length, 2); assert.equal(row.late.length, 1)
  assert.equal(events[0].alarm_time, `${day} 22:00:00`)
})
test('Horaires : absence ou chronologie incomplète ne donne jamais une conformité', () => {
  assert.equal(result([]).status, 'incomplete')
  assert.equal(result([event('c1', '08:00:00')]).status, 'incomplete')
  assert.equal(result([event('b1', '20:00:00')]).status, 'incomplete')
  assert.equal(result([event('c1', '08:00:00'), event('b1', '17:00:00'), event('c1', '18:00:00')]).status, 'incomplete')
  assert.equal(result([event('c1', '05:00:00')]).status, 'anomaly')
})
test('Horaires : inclusion de C2/B3 et exclusion des sites GAB, détecteurs techniques et autres dates', () => {
  const events = [event('c2', '05:00:00'), event('b3', '22:00:00'), event('1', '05:00:00'), event('c1', '05:00:00', 'GAB BRED BANQUE TEST'), { ...event('c1', '05:00:00'), alarm_time: '2026-10-14 05:00:00' }]
  const analysis = analyzeSchedules(events, banks, day)
  assert.equal(analysis.rows.length, 2); assert.equal(result(events).count, 0)
  assert.equal(analysis.ignored, 4)
})
test('Horaires : timestamps valides sans utiliser la date du rapport à la place de l’alarme', () => {
  assert.equal(scheduleTimestamp('15/10/2026 06:00:12').time, '06:00:12')
  assert.equal(scheduleTimestamp('2026-10-15T06:00').time, '06:00:00')
  assert.equal(scheduleTimestamp('2026-10-15 24:00:00'), null)
  assert.equal(scheduleTimestamp('2026-02-30 06:00:00'), null)
  assert.equal(scheduleEvents([{ detector: 'c1', site: banks[0].nom, date_rapport: `${day} 05:00:00` }], 'sk239').invalid, 1)
})
test('Horaires : Synchronic utilise les mises en arrêt/marche de tous les groupes des six sites', () => {
  const syn = (evenement, time, code = sites[0].code) => ({ evenement, date: `15/10/2026 ${time}`, site: code })
  const events = [syn('Info. de mise en arret groupe "SAIAGENCE"', '05:40:00'), syn('Info. de mise en marche groupe "AAI AGENCE"', '22:10:00'), syn('Badge/code accepté', '05:00:00'), syn('Dis alarme générale', '04:00:00'), syn('App alarme générale', '23:00:00'), syn('Info. de mise en arret groupe "SAI SALLE FORTE"', '03:00:00'), syn('Info. de mise en arret groupe "AAI AGENCE"', '03:00:00', 'SITE INCONNU')]
  const analysis = analyzeSchedules(events, [], day, 'synchronic')
  assert.equal(analysis.rows.length, 6)
  const ambilobe = analysis.rows.find(row => row.site === 'Ambilobe')
  assert.equal(ambilobe.status, 'anomaly'); assert.equal(ambilobe.count, 3)
  assert.equal(analysis.rows.filter(row => row.status === 'incomplete').length, 5)
  assert.equal(analysis.ignored, 4)
})

test('Horaires : une heure invalide empêche de conclure à une conformité', () => {
  const row = result([event('c1', '06:00:00'), event('b1', '20:00:00'), event('b1', '25:00:00')])
  assert.equal(row.status, 'incomplete')
})

test('SK239 : C1–C9 ouvrent, B1–B9 ferment ; responsables DA, SA, CCL', () => {
  for (let number = 1; number <= 9; number++) {
    const expected = number <= 3 ? 'DA' : number <= 6 ? 'SA' : 'CCL'
    const parsed = scheduleEvents([event(`C${number}`, '06:00:00'), event(`B${number}`, '21:30:00')], 'sk239').recognized
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].kind, 'opening'); assert.equal(parsed[1].kind, 'closing')
    assert.equal(parsed[0].role, expected); assert.equal(parsed[1].role, expected)
    const analysis = analyzeSchedules([event(`c${number}`, '05:00:00'), event(`b${number}`, '22:00:00')], [{ nom: banks[0].nom, da: 'Responsable DA', sa: 'Responsable SA', ccl: 'Responsable CCL' }], day)
    if ([1, 4, 7].includes(number)) {
    assert.match(analysis.rows[0].openingBy, new RegExp(`C${number}.*${expected}.*Responsable ${expected}`))
    assert.match(analysis.rows[0].closingBy, new RegExp(`B${number}.*${expected}`))
    assert.equal(analysis.rows[0].status, 'anomaly')
    } else { assert.equal(analysis.rows[0].status, 'incomplete'); assert.equal(analysis.rows[0].count, 0) }
  }
})
test('Synchronic : mise en arrêt/marche sans groupe agence, accents et utilisateur', () => {
  const parsed = scheduleEvents([
    { site: sites[0].code, date: '15/10/2026 05:40:00', evenement: 'Mise en arrêt groupe "HALL"', utilisateur: 'Opérateur' },
    { site: sites[0].code, date: '15/10/2026 22:00:00', evenement: 'Info. de mise en marche groupe "SALLE FORTE"' },
  ], 'synchronic').recognized
  assert.equal(parsed[0].kind, 'opening'); assert.equal(parsed[1].kind, 'closing')
  assert.equal(parsed[0].operator, 'Opérateur'); assert.equal(parsed[0].group, 'HALL')
})

test('SK239 : zones agence et GAB autonome limités à C1/B1', () => {
  for (let number = 1; number <= 9; number++) {
    for (const prefix of ['C', 'B']) {
      const signal = sk239Signal(`${prefix}${number}`, banks[0].nom)
      assert.equal(signal.zone, ['Porte principale', 'GAB', 'Coffre'][(number - 1) % 3])
      assert.equal(!!sk239Signal(`${prefix}${number}`, 'GAB BRED TEST'), number === 1)
    }
  }
  assert.equal(sk239Signal('C1', 'GAB BRED TEST').zone, 'GAB')
  assert.equal(sk239Signal('1', banks[0].nom), null)
  const row = result([event('C1', '06:30:00'), event('B4', '20:30:00'), event('C2', '03:00:00'), event('B3', '23:00:00')])
  assert.equal(row.status, 'compliant'); assert.equal(row.count, 2)
})
