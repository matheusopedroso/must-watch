/*
 * Bolão do Oscar: só regra, a MESMA no app (views/BolaoView.vue) e no servidor (functions/bolao.js,
 * pelo utils/paraServidor.js). Testes em tests/bolao.test.mjs.
 *
 *   prazo       os palpites fecham na hora da cerimônia (utils/temas.js → OSCAR)
 *   categorias  as 10 principais primeiro; as técnicas, opcionais
 *   pontos      pelo peso da categoria (PESOS): Melhor Filme 5, direção e atuação 3, roteiros,
 *               animação e internacional 2, as técnicas 1
 *   ranking     mais pontos; empate: mais acertos; empate de novo, a mesma posição
 *   grupos      de amigos, por código (6 letras/números sem os que confundem: 0/O, 1/I)
 *   avisos      no celular (functions/bolao.js): 2 h antes de fechar, para quem não fez as principais;
 *               e o resultado, quando sai o Melhor Filme
 *
 * No banco (só as funções gravam; firestore.rules):
 *   bolao/{ano}                    o placar geral { fechaEm, apuradoEm, participantes, apuradas, ranking[] }
 *   bolao/{ano}/palpites/{uid}     { nome, foto, palpites: { categoria: idDoIndicado }, grupos[], pontos?, posicao? }
 *   bolaoGrupos/{codigo}           { ano, nome, dono, membrosIds[], membros: { uid: { nome, foto, … } } }
 */
import { OSCAR } from './temas.js'
import { categoriaDe, premioDe } from './premiacoes.js'

export const PESOS = {
  filme: 5,
  direcao: 3, ator: 3, atriz: 3, 'ator-coadjuvante': 3, 'atriz-coadjuvante': 3,
  'roteiro-original': 2, 'roteiro-adaptado': 2, animacao: 2, internacional: 2,
}
export const pesoDe = (chave) => PESOS[chave] || 1

export const MAX_MEMBROS = 50
export const MAX_GRUPOS = 10
export const RANKING_GERAL = 100 // quantos aparecem no placar geral (a sua posição aparece sempre)

const oscar = () => premioDe('oscar')

/* ─── o prazo ─── */

/* a hora da cerimônia (ms) em que os palpites fecham; ano sem data na tabela → null */
export const fechamentoDoBolao = (ano) => (OSCAR[ano] ? Date.parse(OSCAR[ano].cerimonia) : null)

/* 'antes' (indicados ainda não saíram) | 'aberto' | 'fechado' (cerimônia começou) | null (ano sem data) */
export function situacaoDoBolao(ano, agora = Date.now()) {
  const fecha = fechamentoDoBolao(ano)
  if (!fecha) return null
  if (agora >= fecha) return 'fechado'
  return agora >= Date.parse(`${OSCAR[ano].indicados}T00:00:00-03:00`) ? 'aberto' : 'antes'
}

/* "faltam 3 dias" / "faltam 5 h" / "faltam 12 min" (para o cabeçalho) */
export function tempoAteFechar(ano, agora = Date.now()) {
  const fecha = fechamentoDoBolao(ano)
  if (!fecha || agora >= fecha) return ''
  const min = Math.ceil((fecha - agora) / 60000)
  if (min < 60) return `faltam ${min} min`
  const horas = Math.floor(min / 60)
  if (horas < 48) return `faltam ${horas} h`
  return `faltam ${Math.floor(horas / 24)} dias`
}

/* ─── os indicados ─── */

/*
 * O id de um indicado, estável entre uma leitura e outra da edição: a obra (chave do TMDB, ou o nome
 * quando não tem) e, nas categorias de pessoa, o nome dela — dois atores do mesmo filme na mesma
 * categoria não se confundem.
 */
export function idDoIndicado(edicao, indicado) {
  const obra = edicao?.obras?.[indicado?.o]
  if (!obra) return null
  const base = obra.chave || `nome:${obra.titulo || ''}`
  return indicado.p ? `${base}|${indicado.p}` : base
}

/*
 * As categorias do bolão, prontas para a tela: as principais primeiro, na ordem do Oscar.
 * → [{ chave, nome, tipo, principal, peso, indicados: [{ id, obra, pessoa, foto, venceu }] }]
 */
export function categoriasDoBolao(edicao) {
  const premio = oscar()
  if (!edicao?.categorias?.length) return []
  const lista = edicao.categorias
    .map((c) => ({ c, info: categoriaDe(premio, c.chave) }))
    .filter(({ c, info }) => info && c.indicados?.length)
    .map(({ c, info }) => ({
      chave: c.chave,
      nome: info.nome,
      tipo: info.tipo,
      principal: Boolean(info.principal),
      peso: pesoDe(c.chave),
      indicados: c.indicados
        .map((i) => ({ id: idDoIndicado(edicao, i), obra: edicao.obras[i.o] || null, pessoa: i.p || null, foto: i.f || null, venceu: Boolean(i.v) }))
        .filter((i) => i.id),
    }))
  return [...lista.filter((c) => c.principal), ...lista.filter((c) => !c.principal)]
}

/* o que pode ser gravado: categorias do Oscar e ids de indicado com cara de id (o servidor não lê a edição) */
const ID_VALIDO = /^[^\s|][^|]{0,150}(\|[^|]{1,120})?$/
export function limparPalpites(palpites) {
  const premio = oscar()
  const saida = {}
  for (const [chave, id] of Object.entries(palpites && typeof palpites === 'object' ? palpites : {})) {
    if (categoriaDe(premio, chave) && typeof id === 'string' && ID_VALIDO.test(id)) saida[chave] = id
  }
  return saida
}

/* quantos palpites: { principais, tecnicas, total } (a barra de "8 de 10 principais") */
export function contarPalpites(palpites = {}) {
  const premio = oscar()
  let principais = 0
  let tecnicas = 0
  for (const [chave, id] of Object.entries(palpites || {})) {
    const info = categoriaDe(premio, chave)
    if (!info || !id) continue
    if (info.principal) principais += 1
    else tecnicas += 1
  }
  return { principais, tecnicas, total: principais + tecnicas }
}

/* ─── a apuração ─── */

/* os vencedores da edição: { categoria: [ids] } (pode haver empate: dois vencedores) */
export function vencedoresDaEdicao(edicao) {
  const saida = {}
  for (const c of edicao?.categorias || []) {
    const ids = (c.indicados || []).filter((i) => i.v).map((i) => idDoIndicado(edicao, i)).filter(Boolean)
    if (ids.length) saida[c.chave] = ids
  }
  return saida
}

/* os pontos de um palpite: { pontos, acertos } — só contam as categorias que já têm vencedor */
export function pontuar(palpites = {}, vencedores = {}) {
  let pontos = 0
  let acertos = 0
  for (const [chave, ids] of Object.entries(vencedores)) {
    if (palpites[chave] && ids.includes(palpites[chave])) {
      pontos += pesoDe(chave)
      acertos += 1
    }
  }
  return { pontos, acertos }
}

/*
 * O ranking: [{ uid, nome, foto, pontos, acertos, posicao }] — mais pontos, depois mais acertos;
 * empatados nos dois ficam na mesma posição (1, 2, 2, 4), e entre eles a ordem é a do nome.
 */
export function montarRanking(participantes = [], vencedores = {}) {
  const lista = participantes
    .map((p) => ({ uid: p.uid, nome: p.nome || 'Alguém', foto: p.foto || null, ...pontuar(p.palpites, vencedores) }))
    .sort((a, b) => b.pontos - a.pontos || b.acertos - a.acertos || a.nome.localeCompare(b.nome, 'pt-BR'))
  lista.forEach((p, i) => {
    const anterior = lista[i - 1]
    p.posicao = anterior && anterior.pontos === p.pontos && anterior.acertos === p.acertos ? anterior.posicao : i + 1
  })
  return lista
}

/* ─── os avisos no celular ─── */

export const PRINCIPAIS = 10
export const LEMBRETE_ANTES_MS = 2 * 3600 * 1000

/* o lembrete vai para quem ainda não fez todas as principais (inclusive quem só entrou num grupo) */
export const precisaLembrete = (palpites = {}) => contarPalpites(palpites).principais < PRINCIPAIS

/* "faltam 2 horas" → { titulo, corpo } */
export function mensagemLembrete(palpites = {}) {
  const feitas = contarPalpites(palpites).principais
  const faltam = PRINCIPAIS - feitas
  return {
    titulo: 'Bolão do Oscar: fecha em 2 horas',
    corpo: feitas
      ? `Faltam ${faltam} ${faltam === 1 ? 'categoria principal' : 'categorias principais'}. Os palpites fecham quando a cerimônia começar.`
      : 'Você ainda não fez seus palpites. Eles fecham quando a cerimônia começar.',
  }
}

/* o resultado de uma pessoa (a linha do ranking) → { titulo, corpo } */
export function mensagemResultado(linha, participantes) {
  const pontos = `${linha.pontos} ${linha.pontos === 1 ? 'ponto' : 'pontos'}`
  return {
    titulo: 'Saiu o resultado do bolão 🏆',
    corpo: linha.posicao === 1
      ? `Você ficou em 1º lugar, com ${pontos}!`
      : `Você ficou em ${linha.posicao}º de ${participantes}, com ${pontos}.`,
  }
}

/* ─── os grupos ─── */

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODIGO_GRUPO = /^[A-HJ-NP-Z2-9]{6}$/

/* um código novo; `sorteio` devolve [0, 1) (no servidor, o crypto) */
export function gerarCodigoGrupo(sorteio = Math.random) {
  let codigo = ''
  for (let i = 0; i < 6; i += 1) codigo += LETRAS[Math.floor(sorteio() * LETRAS.length) % LETRAS.length]
  return codigo
}

/* o que a pessoa digitou ou veio no link → o código, ou null */
export function lerCodigoGrupo(texto) {
  const codigo = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  return CODIGO_GRUPO.test(codigo) ? codigo : null
}

/* o nome do grupo: sem espaço sobrando, até 40 letras */
export const limparNomeGrupo = (nome) => String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 40)

/* o link para chamar os amigos */
export const linkDoGrupo = (origem, ano, codigo) => `${origem}/bolao/${ano}?grupo=${codigo}`
