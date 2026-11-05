/*
 * "Quero ver" e as listas criadas (stores/listas.js), na parte que é só REGRA: o nome da
 * lista, pôr/tirar um título, completar as entradas com os detalhes e o que fazer com o
 * aparelho ao abrir. Nada aqui grava. Testes em tests/listas.test.mjs.
 *
 * Lista: { id, nome, criada, publica?, capa?, capaArte?, itens: [entradas (utils/midia.js entradaDe)] }
 */
import { entradaDe } from '@/utils/midia'
import { atingiuLimite, limiteDe, nomeDoPlano } from '@/utils/planos'

// cabe um nome de ranking inteiro ("Os 100 melhores filmes de todos os tempos")
export const MAX_NOME_LISTA = 80

export const novoIdDeLista = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/* "Quero ver" é reservado; o resto não pode repetir (sem diferença de maiúscula), fora a própria lista */
export function nomeExisteEm(listas, nome, ignorarId = null) {
  const n = String(nome || '').trim().toLowerCase()
  return n === 'quero ver' || (listas || []).some((l) => l.id !== ignorarId && l.nome.trim().toLowerCase() === n)
}

/*
 * O nome pronto para gravar, ou o erro: { nome } | { erro }.
 *   ignorarId: renomear (a lista não conflita com ela mesma)
 *   plano:     criar (o teto de listas é do plano; o "Quero ver" não conta)
 */
export function validarNomeDeLista(nome, listas, { ignorarId = null, plano = undefined } = {}) {
  const limpo = String(nome || '').trim().slice(0, MAX_NOME_LISTA)
  if (!limpo) return { erro: 'Escreva um nome para a lista.' }
  if (nomeExisteEm(listas, limpo, ignorarId)) return { erro: 'Você já tem uma lista com esse nome.' }
  if (plano !== undefined && atingiuLimite(plano, 'listas', (listas || []).length)) {
    return { erro: `O plano ${nomeDoPlano(plano)} vai até ${limiteDe(plano, 'listas')} listas. Apague uma ou mude de plano para criar mais.` }
  }
  return { nome: limpo }
}

/* pôr no começo ou tirar (o mesmo título não entra duas vezes) */
export const alternarItem = (itens, midia) => ((itens || []).some((i) => i.chave === midia.chave)
  ? itens.filter((i) => i.chave !== midia.chave)
  : [entradaDe(midia), ...(itens || [])])

/*
 * Tirar um título guardando onde ele estava, para o "Desfazer" devolver no mesmo lugar
 * (o Quero ver ao marcar como visto: stores/historico.js) → { itens, saiu: { entrada, indice } | null }
 */
export function tirarComPosicao(itens = [], chave) {
  const indice = (itens || []).findIndex((i) => i.chave === chave)
  if (indice < 0) return { itens: itens || [], saiu: null }
  return { itens: itens.filter((_, i) => i !== indice), saiu: { entrada: itens[indice], indice } }
}
/* devolve no lugar de antes (ou no fim, se a lista encolheu); se já voltou, nada muda */
export function devolverNaPosicao(itens = [], { entrada, indice } = {}) {
  if (!entrada?.chave || (itens || []).some((i) => i.chave === entrada.chave)) return itens || []
  const copia = [...(itens || [])]
  copia.splice(Math.min(Math.max(0, indice || 0), copia.length), 0, entrada)
  return copia
}

/* acrescenta no FIM, na ordem recebida, sem repetir: { itens, novas } (importação) */
export function acrescentarSemRepetir(itens, entradas) {
  const vistas = new Set((itens || []).map((i) => i.chave))
  const novas = []
  for (const e of entradas || []) {
    if (!e?.chave || vistas.has(e.chave)) continue
    vistas.add(e.chave)
    novas.push(e)
  }
  return { itens: novas.length ? [...(itens || []), ...novas] : itens, novas: novas.length }
}

/*
 * A entrada salva com os detalhes completos (pôster, nota, IMDb, gênero). Devolve a MESMA
 * entrada quando nada muda — assim quem chama sabe que não precisa gravar.
 */
export function completarEntrada(item, midia) {
  if (item.chave !== midia.chave) return item
  const novo = {
    ...item,
    poster: midia.poster ?? item.poster,
    nota: midia.notaImdb ?? midia.nota ?? item.nota,
    imdb: midia.imdb ?? item.imdb,
    genero: midia.generos?.[0] ?? item.genero,
  }
  // as notas que ordenam a lista no plano pago (utils/ordenarLista.js): só entram quando existem
  const rt = midia.rottenTomatoes ?? item.rt
  const metacritic = midia.metacritic ?? item.metacritic
  if (rt !== null && rt !== undefined) novo.rt = rt
  if (metacritic !== null && metacritic !== undefined) novo.metacritic = metacritic
  // a duração (minutos; da série, um episódio): a ordem "Mais curtos primeiro" (utils/ordenarLista.js)
  const duracao = Number(midia.duracao) || null
  if (duracao) novo.duracao = duracao
  const mudou = ['poster', 'nota', 'imdb', 'genero', 'rt', 'metacritic', 'duracao'].some((c) => novo[c] !== item[c])
  return mudou ? novo : item
}

/* a mesma ideia para uma lista de entradas: a MESMA lista quando nenhuma mudou */
export function completarEntradas(itens, midia) {
  let mudou = false
  const novos = (itens || []).map((i) => {
    const novo = completarEntrada(i, midia)
    if (novo !== i) mudou = true
    return novo
  })
  return mudou ? novos : itens
}

/*
 * Ao abrir o app com sessão, o que fazer com as listas do aparelho:
 *   'banco'   o banco tem as listas desta conta → elas valem
 *   'limpar'  entrou em OUTRA conta que ainda não tem nada → começa vazio (não leva as da anterior)
 *   'subir'   primeira vez desta conta → o que está no aparelho vira dela
 */
/*
 * pendente: houve mudança aqui que não chegou ao banco (sem internet). Na mesma conta, o aparelho
 * vale e sobe — antes o banco valia e a mudança feita offline se perdia ao abrir de novo.
 */
export function decisaoAoAbrir({ remotoExiste, uidAssociado, uid, pendente = false }) {
  if (pendente && uidAssociado && uidAssociado === uid) return 'subir'
  if (remotoExiste) return 'banco'
  if (uidAssociado && uidAssociado !== uid) return 'limpar'
  return 'subir'
}

/* uma cópia solta (para a fila de gravação não pegar uma mudança feita depois) */
export const copiaDasListas = (queroVer, listas) => ({
  queroVer: (queroVer || []).map((item) => ({ ...item })),
  listas: (listas || []).map((lista) => ({
    ...lista,
    itens: Array.isArray(lista.itens) ? lista.itens.map((item) => ({ ...item })) : [],
  })),
})

/*
 * A lista na tela: a importada com numeração ("100 melhores…") fica na ordem dela, #1 primeiro; o
 * que entrou depois à mão (sem número) vai para o fim. Lista sem número: como está.
 */
export const temPosicoes = (itens = []) => (itens || []).some((i) => Number(i?.posicao) > 0)
export function naOrdemDaLista(itens = []) {
  if (!temPosicoes(itens)) return itens || []
  return [...itens].sort((a, b) => (Number(a.posicao) || Infinity) - (Number(b.posicao) || Infinity))
}
