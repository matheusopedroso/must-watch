/*
 * Pendências da importação: as linhas da ficha (ou da wiki) cujo ator ainda não está no elenco
 * do TMDB do título ("Kittisak: Rogério César" num lançamento com o elenco incompleto). Em vez de
 * se perderem, ficam guardadas com os dubladores já prontos, e a rotina diária confere o elenco
 * de novo (functions/pendencias.js): quando o personagem aparece, grava sozinha; quando é só
 * parecido, ou o ator já tem voz, vira sugestão para o admin (Admin → Auditoria → Pendências).
 *
 *   pendencias/{chave} → { chave, obra, itens: [{ id, original, originais, personagem, origem, lista, em, sugestao }] }
 *   indices/pendencias → { versao, atualizadoEm, total, dados: JSON { [chave]: { titulo, tipo, id, ano,
 *                          desde, conferidoEm, itens: [os mesmos, sem a lista] } } }
 *
 * O índice tem o que a rotina precisa para casar (nome, personagem): ela lê 1 documento por dia
 * e só abre pendencias/{chave} quando algo resolveu. Só regra (app e servidor, via
 * utils/paraServidor.js); testes em tests/pendencias-dublagem.test.mjs.
 */
import { casarLinha } from './correspondenciaWiki'
import { idLocalDe } from './pessoaLocal'

export const VERSAO_INDICE_PENDENCIAS = 1
export const MAX_ITENS_POR_OBRA = 60
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/* o mesmo ator/personagem da mesma obra é a mesma pendência (reimportar não duplica) */
export function idDaPendencia({ original, personagem } = {}) {
  const id = idLocalDe(`${original || ''} ${personagem || ''}`)
  return id ? id.replace(/^mw-/, '').slice(0, 80) : null
}

/*
 * A linha da prévia (services/importarDublagem.js → montarLinhas) que ficou sem ator, com a lista
 * de dubladores pronta para gravar (listaFinal) → o item da pendência.
 */
export function pendenciaDaLinha(linhaPrevia, lista = [], agora = Date.now()) {
  const l = linhaPrevia?.linha || {}
  const item = {
    original: texto(l.original, 120),
    originais: Array.isArray(l.originais) ? l.originais.map((n) => texto(n, 120)).filter(Boolean).slice(0, 4) : [],
    personagem: texto(l.personagem, 160),
    origem: ['wiki', 'dublanet', 'anilist'].includes(linhaPrevia?.origem) ? linhaPrevia.origem : 'ficha',
    lista: (lista || []).filter((d) => d?.nome).slice(0, 10),
    em: agora,
  }
  item.id = idDaPendencia(item)
  return item.id && item.original && item.lista.length ? item : null
}

/* o item como o índice guarda (sem a lista de dubladores, que fica em pendencias/{chave}) */
export const itemDoIndice = ({ lista: _lista, ...resto }) => resto

/*
 * Junta o que já estava pendente com o que chegou: o novo troca o de mesmo id (dubladores da
 * reimportação), `resolvidos` (ids) saem. A sugestão de um item que mudou cai (a rotina refaz).
 */
export function juntarPendencias(atuais = [], novos = [], resolvidos = []) {
  const fora = new Set(resolvidos)
  const porId = new Map(atuais.filter((i) => i?.id && !fora.has(i.id)).map((i) => [i.id, i]))
  for (const n of novos) if (n?.id && !fora.has(n.id)) porId.set(n.id, { ...n, sugestao: null })
  return [...porId.values()].slice(0, MAX_ITENS_POR_OBRA)
}

/*
 * O que fazer com cada item, com o elenco do TMDB de agora ([{ id, nome, foto, personagem }]):
 *   gravar  — achou o ator pelo nome, ou pelo personagem igual/sem o tratamento, e ele está sem voz
 *   sugerir — achou só parecido (uma letra), ou o ator já tem voz cadastrada: o admin decide
 *   restam  — ainda não está no elenco
 * atoresComVoz: Set com os ids (texto) dos atores que já têm dublador nesta obra.
 */
export function planejarPendencias(itens = [], elenco = [], atoresComVoz = new Set()) {
  const plano = { gravar: [], sugerir: [], restam: [] }
  const usados = new Set()
  for (const item of itens) {
    const casou = casarLinha({ original: item.original, originais: item.originais, personagem: item.personagem }, elenco, { ficha: item.origem !== 'wiki' })
    const ator = casou.ator
    if (!ator?.id) { plano.restam.push(item); continue }
    const atorId = String(ator.id)
    const sugestao = {
      atorId: Number(ator.id), nome: texto(ator.nome, 120), foto: ator.foto || null, personagem: texto(ator.personagem, 160),
      jeito: casou.jeito, noTmdb: casou.noTmdb || null,
      motivo: atoresComVoz.has(atorId) ? 'ja-tem-voz' : casou.jeito === 'parecido' ? 'parecido' : null,
    }
    // dois itens no mesmo ator (a ficha tem duas linhas para ele): o segundo vai para o admin
    if (usados.has(atorId) && !sugestao.motivo) sugestao.motivo = 'repetido'
    usados.add(atorId)
    if (sugestao.motivo) plano.sugerir.push({ item, sugestao })
    else plano.gravar.push({ item, ator: { id: Number(ator.id), nome: sugestao.nome, foto: sugestao.foto, personagem: sugestao.personagem } })
  }
  return plano
}

/* os itens depois do plano: os gravados saem; os sugeridos ganham (ou trocam) a sugestão */
export function aplicarPlano(itens = [], plano = { gravar: [], sugerir: [] }) {
  const gravados = new Set(plano.gravar.map(({ item }) => item.id))
  const sugestoes = new Map(plano.sugerir.map(({ item, sugestao }) => [item.id, sugestao]))
  return itens.filter((i) => !gravados.has(i.id)).map((i) => ({ ...i, sugestao: sugestoes.get(i.id) || null }))
}

/* ------------------------------ índice ------------------------------ */

export function lerIndicePendencias(doc) {
  if (!doc?.dados) return {}
  try {
    const dados = typeof doc.dados === 'string' ? JSON.parse(doc.dados) : doc.dados
    return dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {}
  } catch {
    return {}
  }
}

/* { [chave]: entrada } → o documento do índice */
export function montarIndicePendencias(mapa = {}, agora = Date.now()) {
  const limpo = Object.fromEntries(Object.entries(mapa).filter(([, e]) => e?.itens?.length))
  return {
    versao: VERSAO_INDICE_PENDENCIAS,
    atualizadoEm: agora,
    total: Object.values(limpo).reduce((t, e) => t + e.itens.length, 0),
    dados: JSON.stringify(limpo),
  }
}

/*
 * Troca as entradas de algumas obras no índice (documento atual → documento novo).
 * mudancas: [{ chave, obra, itens }] — itens vazio tira a obra; `conferidoEm` só marca a visita.
 */
export function aplicarNoIndicePendencias(doc, mudancas = [], agora = Date.now()) {
  const mapa = lerIndicePendencias(doc)
  for (const m of mudancas) {
    if (!m?.chave) continue
    const antes = mapa[m.chave]
    if (m.itens && !m.itens.length) { delete mapa[m.chave]; continue }
    if (!m.itens && !antes) continue
    const obra = m.obra || antes || {}
    mapa[m.chave] = {
      titulo: texto(obra.titulo, 200) || m.chave,
      tipo: obra.tipo === 'serie' ? 'serie' : 'filme',
      id: Number(obra.id) || Number(String(m.chave).split(':')[1]) || null,
      ano: obra.ano ? String(obra.ano).slice(0, 4) : null,
      desde: antes?.desde || agora,
      conferidoEm: m.conferidoEm || antes?.conferidoEm || null,
      itens: m.itens ? m.itens.map(itemDoIndice) : antes.itens,
    }
  }
  return montarIndicePendencias(mapa, agora)
}

/* as obras para a rotina conferir hoje: as conferidas há mais tempo primeiro */
export function obrasParaConferir(doc, maximo = 150) {
  return Object.entries(lerIndicePendencias(doc))
    .sort(([, a], [, b]) => (a.conferidoEm || 0) - (b.conferidoEm || 0))
    .slice(0, maximo)
    .map(([chave, e]) => ({ chave, ...e }))
}

/* a página de edição do elenco do título no TMDB (completar lá resolve a pendência no dia seguinte) */
export function linkElencoNoTmdb(chave) {
  const [tipo, id] = String(chave || '').split(':')
  if (!/^\d+$/.test(id || '')) return null
  return `https://www.themoviedb.org/${tipo === 'serie' ? 'tv' : 'movie'}/${id}/edit?active_nav_item=cast`
}

/* o texto da sugestão no Admin */
export function rotuloDaSugestao(sugestao) {
  if (!sugestao) return ''
  const quem = [sugestao.nome, sugestao.personagem ? `como “${sugestao.personagem}”` : ''].filter(Boolean).join(' ')
  if (sugestao.motivo === 'ja-tem-voz') return `${quem} já tem voz cadastrada nesta obra: somar estas vozes?`
  if (sugestao.motivo === 'repetido') return `${quem} também é de outra linha desta obra: é o mesmo?`
  return `${quem} (personagem parecido): é ele?`
}
