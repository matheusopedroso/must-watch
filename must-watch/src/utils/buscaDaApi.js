/*
 * Busca de dubladores da API privada: /api/v1/search/voice_actor?query= (cloudflare/borda.js), no formato
 * do search/person do TMDB ({ page, results, total_results }).
 * Medição de 21/12: ler as 2 partes de indices/dubladoresBusca a cada busca gasta 6–8 ms de CPU (perto dos
 * 10 ms do Worker grátis); uma lista enxuta e já sem acento (~314 KB), menos de 1 ms. Ela é montada na
 * publicação (scripts/buscaDubladores.mjs → dist/dados/busca-dubladores.json): o índice da Busca só muda
 * no domingo e no "Atualizar índices", e a publicação é diária.
 *   lista: [[id, nome, nomeSemAcento, obras, falecido (0|1)], …] por número de obras (nada do TMDB: sem foto e títulos)
 * Sem imports com "@": o Worker empacota. Testes em tests/busca-da-api.test.mjs.
 */
import { semAcentoMinusculo } from './texto.js'

export const LIMITE_DA_BUSCA = 20
const normalizar = (t) => semAcentoMinusculo(String(t || '')).replace(/\s+/g, ' ').trim()
export const consultaValida = (q) => typeof q === 'string' && normalizar(q).length >= 2 && normalizar(q).length <= 60

/* as partes do índice (documentos já lidos: { versao, dados: '<json>' }) → a lista enxuta */
export function listaDeBusca(partes = []) {
  const lista = []
  for (const parte of partes) {
    let pessoas = {}
    try { pessoas = typeof parte?.dados === 'string' ? JSON.parse(parte.dados) : {} } catch { pessoas = {} }
    for (const [id, item] of Object.entries(pessoas)) {
      const nome = Array.isArray(item) ? String(item[0] || '').trim() : ''
      if (nome) lista.push([String(id), nome, normalizar(nome), Number(item[2]) || 0, Number(item[5]) > 0 ? 1 : 0])
    }
  }
  return lista.sort((a, b) => b[3] - a[3])
}

// 0 nome igual · 1 começa com · 2 cada palavra começa uma palavra do nome · 3 só contém
function ordem(nome, q, palavras) {
  if (nome === q) return 0
  if (nome.startsWith(q)) return 1
  const doNome = nome.split(' ')
  return palavras.every((p) => doNome.some((w) => w.startsWith(p))) ? 2 : 3
}

export function resultadoDaBusca(lista = [], consulta = '', limite = LIMITE_DA_BUSCA) {
  const q = normalizar(consulta)
  const palavras = q.split(' ').filter(Boolean)
  const achados = []
  for (const p of lista) if (palavras.every((w) => p[2].includes(w))) achados.push([ordem(p[2], q, palavras), p])
  achados.sort((a, b) => a[0] - b[0] || b[1][3] - a[1][3])
  return {
    page: 1,
    results: achados.slice(0, limite).map(([, [id, nome, , obras, falecido]]) => ({
      id, tmdb_id: /^\d+$/.test(id) ? Number(id) : null, mw_id: /^\d+$/.test(id) ? null : id,
      name: nome, works_count: obras, deceased: Boolean(falecido),
    })),
    total_results: achados.length,
  }
}
