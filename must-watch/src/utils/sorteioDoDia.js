/*
 * Sorteio do dia da Início, guardado no aparelho por combinação de filtros:
 *   { dia: '2026-10-7', sorteios: { '<filtros>': [midia] } }
 * Funções puras: quem chama lê e grava o objeto (localStorage).
 *
 * O PRIMEIRO sorteio do dia usa um acaso com semente (a conta + o dia + os filtros): o celular e o
 * computador da mesma conta tiram os mesmos títulos, sem gravar nada no banco. "Sortear
 * novamente" e puxar a tela continuam com o acaso de verdade (é a pessoa pedindo outros).
 */
export const MAX_SORTEIOS_POR_DIA = 6

// dia local (vira à meia-noite do aparelho)
export const diaLocal = (data = new Date()) => `${data.getFullYear()}-${data.getMonth() + 1}-${data.getDate()}`

// sorteio guardado hoje para estes filtros, ou null
export function lerSorteio(salvo, chave, dia = diaLocal()) {
  return salvo?.dia === dia ? salvo.sorteios?.[chave] || null : null
}

// novo objeto a guardar: descarta dias anteriores e fica com as combinações mais recentes
export function guardarSorteio(salvo, chave, lista, dia = diaLocal(), maximo = MAX_SORTEIOS_POR_DIA) {
  const deHoje = salvo?.dia === dia ? { ...(salvo.sorteios || {}) } : {}
  delete deHoje[chave] // a combinação usada agora vai para o fim (é a mais recente)
  const recentes = Object.entries({ ...deHoje, [chave]: lista }).slice(-maximo)
  return { dia, sorteios: Object.fromEntries(recentes) }
}

/* número de 32 bits a partir de um texto (FNV-1a) */
function hashTexto(texto) {
  let h = 2166136261
  for (const c of String(texto)) {
    h ^= c.codePointAt(0)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

/*
 * Um Math.random com semente (mulberry32): a mesma semente dá sempre a mesma sequência, em
 * qualquer aparelho → () => número em [0, 1)
 */
export function acasoComSemente(semente) {
  let a = hashTexto(semente) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* a semente do sorteio do dia: a conta (ou "visitante"), o dia e os filtros */
export const sementeDoSorteio = (uid, chaveDosFiltros, dia = diaLocal()) => `${uid || 'visitante'}|${dia}|${chaveDosFiltros}`
