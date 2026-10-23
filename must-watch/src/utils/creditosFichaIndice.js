/*
 * O índice de "Direção de dublagem" e "Tradução" (indices/creditosFicha + partes) atualizado na hora
 * em que uma ficha é salva — antes só a rotina de domingo o refazia, e a ficha nova demorava até
 * uma semana para aparecer na página da pessoa.
 *
 * As mesmas regras da montagem completa (functions/creditosFicha.js usa creditosDaObra daqui,
 * pelo utils/paraServidor.js), para o domingo e a atualização na hora darem o mesmo resultado:
 *   nomes = { "marisa leal": [[curta, 'd'|'t', estúdio, ano], …] }   obras = { curta: [título, pôster, ano] }
 * Quem grava: services/firebase/creditosFicha.js (admin, numa transação) e functions/editores.js
 * (editor). Só regra; testes em tests/creditos-ficha-indice.test.mjs.
 */
import { pessoasDaFicha } from '@/utils/pessoasDaFicha'
import { chaveCurta } from '@/utils/vozes'
import { chaveDeNome, parteDoNome } from '@/utils/creditosFicha'

export const FUNCOES_FICHA = { direcao: 'd', traducao: 't' }
export const estudioCurto = (estudio) => String(estudio || '').split(/\s+-\s+|\s*\(|\s*\//)[0].trim().slice(0, 60)

/* a ficha de uma obra → { nomeNormalizado: [[curta, funcao, estudio, ano], …] } */
export function creditosDaObra(curta, ficha) {
  const pessoas = {}
  const versoes = Array.isArray(ficha?.versoes) ? ficha.versoes : []
  if (!curta) return pessoas
  for (const v of versoes) {
    for (const [campo, funcao] of Object.entries(FUNCOES_FICHA)) {
      for (const nome of pessoasDaFicha(v?.[campo])) {
        const lista = (pessoas[chaveDeNome(nome)] ||= [])
        if (!lista.some(([c, f]) => c === curta && f === funcao)) {
          lista.push([curta, funcao, estudioCurto(v.estudio) || null, v.ano ? String(v.ano).slice(0, 20) : null])
        }
      }
    }
  }
  return pessoas
}

/* { titulo, poster, ano } → [título, pôster, ano] do índice (null sem título) */
export const infoDaObra = (obra = {}) => (obra?.titulo
  ? [String(obra.titulo).slice(0, 200), obra.poster || null, obra.ano ? String(obra.ano).slice(0, 4) : null]
  : null)

const json = (texto, padrao) => { try { return JSON.parse(texto || '') ?? padrao } catch { return padrao } }

/*
 * docs: as partes do índice como estão, na ordem ([principal, parte 1, …], dados de cada documento).
 * Tira a obra de todo mundo e põe de novo com a ficha nova (quem saiu da ficha sai da aba).
 * → os índices das partes que mudaram, com os campos para gravar: [{ n, dados: { nomes, obras, atualizadoEm } }]
 */
export function aplicarFichaNoIndice(docs = [], chave, ficha, obra = {}, agora = Date.now()) {
  const curta = chaveCurta(chave)
  if (!curta || !docs.length) return []
  const total = Math.max(1, Number(docs[0]?.partes) || 1)
  const partes = docs.map((d) => ({ nomes: json(d?.nomes, {}), obras: json(d?.obras, {}), mudou: false }))
  while (partes.length < total) partes.push({ nomes: {}, obras: {}, mudou: true })

  // a informação da obra: a nova, ou a que o índice já tinha
  const info = infoDaObra(obra) || partes.map((p) => p.obras[curta]).find(Boolean) || null

  // 1. sai de todo mundo
  for (const p of partes) {
    for (const [nome, lista] of Object.entries(p.nomes)) {
      const fica = lista.filter(([c]) => c !== curta)
      if (fica.length === lista.length) continue
      p.mudou = true
      if (fica.length) p.nomes[nome] = fica
      else delete p.nomes[nome]
    }
  }
  // 2. entra de novo com a ficha nova, cada nome na sua parte
  for (const [nome, entradas] of Object.entries(creditosDaObra(curta, ficha))) {
    const p = partes[parteDoNome(nome, total)]
    p.nomes[nome] = [...(p.nomes[nome] || []), ...entradas]
    p.mudou = true
  }
  // 3. a obra fica em cada parte em que alguém a cita (e sai das outras)
  for (const p of partes) {
    const citada = Object.values(p.nomes).some((lista) => lista.some(([c]) => c === curta))
    if (citada && info && JSON.stringify(p.obras[curta]) !== JSON.stringify(info)) { p.obras[curta] = info; p.mudou = true }
    if (!citada && p.obras[curta]) { delete p.obras[curta]; p.mudou = true }
  }
  return partes
    .map((p, n) => ({ n, mudou: p.mudou, dados: { versao: 1, nomes: JSON.stringify(p.nomes), obras: JSON.stringify(p.obras), atualizadoEm: agora } }))
    .filter((p) => p.mudou)
    .map(({ n, dados }) => ({ n, dados }))
}

export const idParteCreditos = (n) => (n ? `creditosFicha-${n}` : 'creditosFicha')
// uma parte não passa disto (o limite do Firestore é 1 MB); passou, fica para a rotina de domingo redividir
export const MAXIMO_PARTE_CREDITOS = 950_000
