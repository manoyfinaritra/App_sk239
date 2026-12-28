export const isStandaloneGab = site => /\bGAB\b/i.test(String(site ?? ''))

export function sk239Signal(value, site = '') {
  const code = String(value ?? '').trim().toUpperCase()
  const match = code.match(/^([CB])([1-9])$/)
  if (!match) return null
  const number = +match[2]
  const gab = isStandaloneGab(site)
  if (gab && number !== 1) return null
  return {
    code, kind: match[1] === 'C' ? 'opening' : 'closing',
    role: gab ? '' : ['DA', 'SA', 'CCL'][Math.floor((number - 1) / 3)],
    zone: gab ? 'GAB' : ['Porte principale', 'GAB', 'Coffre'][(number - 1) % 3],
  }
}
