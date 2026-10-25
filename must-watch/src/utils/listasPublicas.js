/*
 * Listas públicas (funções puras, testes em tests/listas-publicas.test.mjs).
 *
 * A lista continua em usuarios/{uid}/listas (privada). Quando o dono a torna pública, uma cópia
 * enxuta vai para listasPublicas/{uid}_{listaId} — é o que o link, a aba Populares e a aba Salvas leem:
 *   { uid, listaId, nome, dono: { nome, foto }, itens: [compactos], total, capa, capas: [4 pôsteres],
 *     atualizadoEm, salvos }
 * `salvos` (quantas pessoas salvaram) só nasce na criação (0) e depois só muda de 1 em 1 (regras).
 */
import { capasPublicas, posterDaCapa } from './capaLista.js'
import { origemPublica } from './dominio.js'
import { MAX_NOME_LISTA } from './listas.js'

export const MAX_ITENS_PUBLICOS = 300

export const idPublico = (uid, listaId) => `${uid}_${listaId}`
export const linkListaPublica = (id, origem = typeof window !== 'undefined' ? origemPublica() : '') =>
  `${origem}/lista/${encodeURIComponent(id)}`

// só o que a página pública mostra (o resto fica na lista privada)
export function itemCompacto(e) {
  return {
    chave: String(e.chave),
    tipo: e.tipo === 'serie' ? 'serie' : 'filme',
    id: Number(e.id) || Number(String(e.chave).split(':')[1]) || null,
    titulo: String(e.titulo || '').slice(0, 200),
    poster: e.poster || null,
    ano: e.ano ? String(e.ano).slice(0, 4) : null,
    // a posição da lista importada com numeração (só quando tem)
    ...(Number.isInteger(e.posicao) && e.posicao > 0 ? { posicao: e.posicao } : {}),
  }
}

/* cópia pública de uma lista (sem `salvos`: quem cria põe 0; quem atualiza não mexe) */
export function copiaPublica(lista, uid, dono = {}, agora = Date.now()) {
  const itens = (lista.itens || []).filter((e) => e?.chave).slice(0, MAX_ITENS_PUBLICOS).map(itemCompacto)
  return {
    uid,
    listaId: String(lista.id),
    nome: String(lista.nome || '').slice(0, MAX_NOME_LISTA),
    dono: {
      nome: String(dono.nome || 'Alguém').trim().slice(0, 120) || 'Alguém',
      foto: String(dono.foto || '').trim().slice(0, 500) || null,
    },
    itens,
    total: (lista.itens || []).length,
    // a capa escolhida pelo dono viaja como CAMINHO do pôster (quem lê não tem as chaves dela)
    // e também entra na frente das `capas`, para as telas que só desenham o mosaico
    capa: posterDaCapa(lista),
    capas: capasPublicas(lista, itens),
    // o banner escolhido pelo dono (caminho de uma cena): a página pública mostra o mesmo
    ...(lista.banner ? { banner: String(lista.banner).slice(0, 200) } : {}),
    atualizadoEm: agora,
  }
}

/*
 * O que gravar em listasPublicas a partir das listas privadas que mudaram:
 *   atual:     Map(docId → dados privados como estavam no banco)
 *   desejados: Map(docId → dados privados como vão ficar)
 *   alterados: [docId] que vão ser gravados
 * → { gravar: [{ listaId, nova }], apagar: [listaId] }
 *   nova = acabou de ficar pública (cria com salvos: 0)
 */
export function planoPublicas(atual, desejados, alterados = []) {
  const gravar = []
  const apagar = []
  for (const docId of alterados) {
    const depois = desejados.get(docId)
    const antes = atual.get(docId)
    if (depois?.tipo !== 'lista') continue
    if (depois.publica) gravar.push({ listaId: depois.id, nova: !antes?.publica })
    else if (antes?.publica) apagar.push(depois.id)
  }
  // lista excluída que era pública
  atual.forEach((antes, docId) => {
    if (!desejados.has(docId) && antes?.tipo === 'lista' && antes.publica) apagar.push(antes.id)
  })
  return { gravar, apagar }
}

/* resumo de uma lista pública para a aba Salvas (fica num documento só, 1 leitura) */
export function resumoParaSalvas(pub, agora = Date.now()) {
  return {
    nome: pub.nome,
    dono: pub.dono || null,
    capa: pub.capa || null,
    capas: (pub.capas || []).slice(0, 4),
    total: Number(pub.total) || 0,
    salvoEm: agora,
  }
}

/* Populares: só as que têm conteúdo de verdade, das mais salvas para as menos (desempate: mais nova) */
export function ordenarPopulares(lista = [], minimoTitulos = 3) {
  return lista
    .filter((l) => (Number(l.total) || 0) >= minimoTitulos)
    .sort((a, b) => (Number(b.salvos) || 0) - (Number(a.salvos) || 0) || (Number(b.atualizadoEm) || 0) - (Number(a.atualizadoEm) || 0))
}
