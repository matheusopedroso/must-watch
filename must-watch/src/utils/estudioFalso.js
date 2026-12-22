/*
 * Estúdio falso (22/12/2026): o nome que entrou como estúdio de uma versão da ficha sem ser estúdio de dublagem — e
 * virou página de estúdio. A medição (scripts/medirEstudiosFalsos.cjs) achou ~40 em 359:
 *   rotulo  "Temporada 7", "1ª Fase", "Trailer -", "Ep.Piloto", "Por adicionar"  → vai para a mídia da versão
 *   canal   "Netflix", "Globo", "SBT", "HBO Max", "Crunchyroll"                 → vai para a mídia da versão
 *   colado  "Herbert RichersSabor da Paixão é um filme de 2000…" (o texto da wiki grudado) → "Herbert Richers"
 * Na importação (fichaDublagem.js → limparVersao) só o certo: rótulo, canal e colado. "Suspeito" (cara de título de
 * filme: "Um Novato na Máfia") só aparece na ferramenta "Consertar estúdios", para o admin decidir.
 * Só regra; testes em tests/estudio-falso.test.mjs. Sem imports com "@": vai para o servidor (fichaDublagem.js).
 */
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

const ROTULO = [
  /^\d+\s*[aªº°](\s.*)?$/, // "19ª", "2ª Fase"
  /^temporadas?\b.*$/, /^\d*\s*[aªº°]?\s*fase\b.*$/, /^fase\b.*$/,
  /^trailer\b.*$/, /^ep\.?\s*piloto$/, /^piloto$/, /^\d+\s*[aªº°]?\s*dub$/,
  /^por adicionar$/, /^vozes originais$/, /^dubladores? brasileiros?$/, /^final da$/, /^distribuido pel[oa]\b.*$/,
]
const CANAIS = new Set(['netflix', 'globo', 'rede globo', 'tv globo', 'sbt', 'record', 'rede record', 'band', 'rede bandeirantes',
  'disney', 'disney+', 'disney channel', 'hbo', 'hbo max', 'max', 'sony', 'sony channel', 'axn', 'crunchyroll', 'funimation',
  'fox', 'fox kids', 'paramount', 'paramount+', 'paramount pictures', 'amazon', 'amazon prime', 'prime video', 'amazon prime video',
  'amazon prime televisao', 'telemundo', 'telemundo africa', 'usa network', 'cartoon network', 'nickelodeon', 'warner channel',
  'discovery kids', 'gloob', 'tnt', 'universal channel', 'star+', 'apple tv+', 'tv cultura', 'dvd', 'vhs', 'blu-ray'])
// o texto da wiki grudado no nome: "Herbert RichersSabor da Paixão é um filme…" (minúscula colada na maiúscula, e
// depois uma frase "é um/uma …")
const COLADO = /^(.+?[a-zà-ÿ])([A-ZÀ-Þ].*\s(?:é|e) uma?\s.*)$/

/* → { tipo: 'rotulo' | 'canal' | 'colado' | null, corrigido? } (o nome do estúdio, quando colado) */
export function classeDoEstudio(nome) {
  const original = String(nome || '').trim()
  if (!original) return { tipo: null }
  const n = semAcento(original)
  if (ROTULO.some((r) => r.test(n))) return { tipo: 'rotulo' }
  if (CANAIS.has(n)) return { tipo: 'canal' }
  const colado = original.match(COLADO)
  if (colado) return { tipo: 'colado', corrigido: colado[1].trim() }
  return { tipo: null }
}

// palavras que um estúdio de dublagem costuma ter: sem nenhuma, um nome com 1 obra e 2+ palavras é suspeito
const DE_ESTUDIO = /(estudio|studio|sound|som\b|dubbing|dublage|\bdub\b|voice|vox|mix|video|audio|group|grupo|media|midia|filmes|films|producoes|digital|records|arts?\b|post|lab|cine|arte|sonora|marc|richers|delart|alamo|clone|unidub|gigavoxx|double|tecniart|herbert|centauro|dublavideo|wan|drei|mastersound|marmac|alcateia|gramophone|llc|ltda|international|company|rio\b|sao paulo)/
/* a ferramenta: o nome que tem cara de título de filme (o admin decide) */
export const pareceTitulo = (nome, titulos = 0) => {
  const n = semAcento(nome)
  return !DE_ESTUDIO.test(n) && titulos <= 1 && n.split(' ').length >= 2
}

/* a versão com o estúdio certo: rótulo e canal vão para a mídia (sem repetir), colado vira o nome do estúdio */
export function versaoSemEstudioFalso(v = {}) {
  const c = classeDoEstudio(v.estudio)
  if (c.tipo === 'colado') return { ...v, estudio: c.corrigido }
  return c.tipo === 'rotulo' || c.tipo === 'canal' ? moverParaMidia(v) : v
}

/* a ferramenta, "vai para a mídia": o nome sai do estúdio e entra na mídia da versão (sem repetir), seja qual for */
export function moverParaMidia(v = {}) {
  const nome = String(v.estudio || '').trim()
  const midias = String(v.midia || '').split(/\s*·\s*/).filter(Boolean)
  if (nome && !midias.some((m) => semAcento(m) === semAcento(nome))) midias.push(nome)
  return { ...v, estudio: '', midia: midias.join(' · ') }
}
