/*
 * A "foto" de quem não tem foto (components/AvatarVoz.vue): as iniciais sobre uma cor e a onda da
 * voz — um desenho de barras próprio de cada pessoa, tirado do nome. A mesma pessoa tem sempre a
 * mesma cor e a mesma onda, em qualquer tela; duas pessoas quase nunca têm as duas iguais.
 * Antes era uma silhueta cinza igual para todos, e a tela de Dubladores ficava cheia de quadros vazios.
 * Só regra, sem rede (nenhuma consulta). Testes em tests/avatar-voz.test.mjs.
 */

// as palavras que não viram inicial ("Maria da Penha" → MP)
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'del', 'van', 'von', 'y'])

/* "Mauro Ramos" → "MR"; "Duda Espinoza (dubladora)" → "DE"; "Xuxa" → "X" */
export function iniciaisDe(nome) {
  const palavras = String(nome || '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[\s\-–]+/)
    .map((p) => p.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((p) => p && !PARTICULAS.has(p.toLocaleLowerCase('pt-BR')))
  if (!palavras.length) return ''
  const primeira = [...palavras[0]][0]
  const ultima = palavras.length > 1 ? [...palavras.at(-1)][0] : ''
  return `${primeira}${ultima}`.toLocaleUpperCase('pt-BR')
}

/* um número estável a partir do texto (FNV-1a, 32 bits) */
export function resumoDoTexto(texto) {
  let h = 2166136261
  for (const c of String(texto || '')) {
    h ^= c.codePointAt(0)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

/* as matizes que conversam com o app (destaque, coral, verde-água, roxo, azul, verde, rosa, laranja) */
export const MATIZES = [38, 12, 172, 268, 205, 145, 330, 24]
export const matizDe = (nome) => MATIZES[resumoDoTexto(nome) % MATIZES.length]

/* sorteio com semente (mulberry32): a mesma semente, a mesma sequência */
function sorteador(semente) {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/*
 * A onda da voz: `barras` alturas entre 0.18 e 1, com cara de forma de onda — vizinhas parecidas
 * (suavizada) e mais alta no meio (a envoltória). Só depende do nome.
 */
export function ondaDaVoz(nome, barras = 28) {
  const sortear = sorteador(resumoDoTexto(`onda:${nome}`))
  const cru = Array.from({ length: barras }, sortear)
  return cru.map((v, i) => {
    const vizinhas = ((cru[i - 1] ?? v) + (cru[i + 1] ?? v)) / 2
    const envoltoria = Math.sin((Math.PI * (i + 0.5)) / barras) ** 0.7
    const altura = 0.18 + 0.82 * envoltoria * (0.45 * v + 0.55 * vizinhas)
    return Math.round(Math.min(1, altura) * 100) / 100
  })
}
