export const sites = [
  { nom: 'Ambilobe', code: 'SGM AMBILOBE ABLB' },
  { nom: 'Ampefiloha', code: 'SGM AMPEFILOHA' },
  { nom: 'Diego', code: 'SGM DIEGO TANAMBAO DGTNB' },
  { nom: 'Toamasina', code: 'SGM TOAMASINA' },
  { nom: 'Toliara', code: 'UG SGM TOLIARA SANFILY' },
  { nom: 'Tsaralalana', code: 'UG SGM TSARALALANA' },
]
const normalize = value => value.replace(/^\uFEFF/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
export function decodeTXT(buffer, encoding = 'auto') {
  if (encoding !== 'auto') return { text: new TextDecoder(encoding, { fatal: true }).decode(buffer), encoding }
  try { return decodeTXT(buffer, 'utf-8') } catch { return decodeTXT(buffer, 'windows-1252') }
}
export function parseTXT(text) {
  const lines = text.split(/\r\n|\n|\r/)
  const required = ['date heure', 'unite de gestion locale', 'interface', 'utilisateur', 'evenement']
  const headerIndex = lines.findIndex(line => required.every(name => line.split('\t').map(normalize).includes(name)))
  if (headerIndex < 0) throw new Error('En-têtes TXT introuvables : Date heure, Unité de gestion locale, Interface, Utilisateur, Evènement sont requis.')
  const headers = lines[headerIndex].split('\t').map(normalize)
  return lines.slice(headerIndex + 1).filter(line => line.trim()).map((line, index) => {
    const cells = line.split('\t')
    if (cells.length !== headers.length) throw new Error(`Ligne ${headerIndex + index + 2} : ${cells.length} colonnes au lieu de ${headers.length}.`)
    const value = name => cells[headers.indexOf(name)] ?? ''
    return { date: value('date heure'), site: value('unite de gestion locale'), interface: value('interface'), utilisateur: value('utilisateur'), evenement: value('evenement') }
  })
}
export const filterEvents = (events, code = '', search = '') => events.filter(event => (!code || event.site.trim() === code) && normalize(Object.values(event).join(' ')).includes(normalize(search)))
