/*
 * "O que eu quero ver hoje?" — o decide-por-mim da Início.
 *
 * A pessoa responde três coisas (tempo, companhia, pegada) e o app escolhe. A escolha sai
 * primeiro do que ela JÁ separou (Quero ver, listas) e só depois do TMDB: recomendar um título
 * que ela mesma salvou é melhor palpite do que qualquer catálogo, e é de graça.
 *
 * ─── Por que isto não é uma chamada de IA ─────────────────────────────────────
 * O que um modelo acrescentaria aqui é entender texto solto ("algo tipo Succession, mas mais
 * leve") e escrever o porquê numa frase. O resto — filtrar por duração, por classificação, por
 * gênero, e saber o que ela já viu e o que ela avalia bem — são dados que o app já tem na mão.
 * Pagar por pedido para refazer essa conta seria caro pelo mesmo resultado.
 *
 * O encaixe para a IA depois é `escolherHoje`: ela recebe candidatos e devolve escolhas com
 * motivo. Trocar quem ordena (ou quem escreve o motivo) não mexe na tela.
 *
 * ─── O motivo ────────────────────────────────────────────────────────────────
 * Toda escolha vem com uma frase do PORQUÊ, e ela sai dos dados da pessoa — "está no seu Quero
 * ver", "da sua lista Clássicos", "você avalia bem Drama". Uma indicação sem motivo é um
 * sorteio; com motivo, é uma conversa.
 *
 * Testes em tests/quero-ver-hoje.test.mjs.
 */

import { diaLocal } from '@/utils/limiteSorteio'
import { MONETIZACAO_STREAMING, nosMeusStreamings } from '@/utils/provedores'
import { jaLancou } from '@/utils/proximoEpisodio'

/* ─── as perguntas ────────────────────────────────────────────────────────── */

export const PERGUNTAS = [
  {
    id: 'tempo',
    titulo: 'Quanto tempo você tem?',
    opcoes: [
      { id: 'pouco', rotulo: 'Pouco', dica: 'Até 1h40' },
      { id: 'sessao', rotulo: 'Uma sessão', dica: 'Até 2h20' },
      { id: 'aberto', rotulo: 'A noite toda', dica: 'Tanto faz a duração' },
    ],
  },
  {
    id: 'companhia',
    titulo: 'Com quem?',
    opcoes: [
      { id: 'sozinho', rotulo: 'Sozinho' },
      { id: 'dois', rotulo: 'A dois', dica: 'Mais romance e comédia' },
      { id: 'familia', rotulo: 'Em família', dica: 'Classificação livre ou 10 anos' },
    ],
  },
  {
    id: 'pegada',
    titulo: 'Que pegada?',
    opcoes: [
      { id: 'leve', rotulo: 'Leve' },
      { id: 'tenso', rotulo: 'Tenso' },
      { id: 'emocionante', rotulo: 'De chorar' },
      { id: 'qualquer', rotulo: 'Me surpreenda' },
    ],
  },
]

export const RESPOSTA_PADRAO = { tempo: 'sessao', companhia: 'sozinho', pegada: 'qualquer' }

/* a resposta completa? (a tela só deixa buscar quando as três estão escolhidas) */
export const respostaCompleta = (r) => PERGUNTAS.every(
  (p) => p.opcoes.some((o) => o.id === r?.[p.id]),
)

/* ─── o vocabulário de gêneros (os mesmos ids de utils/inicio.js) ──────────── */

const G = {
  acao: 28, aventura: 12, animacao: 16, comedia: 35, crime: 80, documentario: 99,
  drama: 18, familia: 10751, fantasia: 14, terror: 27, misterio: 9648, romance: 10749,
  ficcao: 878, suspense: 53, guerra: 10752,
}

/*
 * O que cada pegada PUXA e o que ela EMPURRA para longe.
 *
 * "leve" é a MESMA definição do momento "Leve" da Início (utils/inicio.js): comédia, animação,
 * família e romance, sem terror, suspense, crime e guerra. Duas definições de "leve" no mesmo
 * app seriam duas respostas diferentes para a mesma palavra — e aventura entrando aqui fez o
 * motor chamar Mad Max de "clima leve" na primeira medição.
 */
export const PEGADAS = {
  leve: { querem: [G.comedia, G.animacao, G.familia, G.romance], evitam: [G.terror, G.suspense, G.crime, G.guerra] },
  tenso: { querem: [G.suspense, G.terror, G.crime, G.misterio], evitam: [G.familia, G.animacao, G.romance] },
  emocionante: { querem: [G.drama, G.romance], evitam: [G.terror, G.acao] },
  qualquer: { querem: [], evitam: [] },
}

/*
 * O que cada companhia FAVORECE (soma pontos, não obriga) e o que ela TIRA da disputa.
 *   a dois    romance e comédia ganham um empurrão; animação e família saem (programa de casal)
 *   família   terror, guerra e crime saem, por melhor que seja a classificação
 *   sozinho   nada muda: é a pergunta neutra
 * Uma tabela só, usada pelo discover, pela peneira (`cabeHoje`) e pela série em andamento.
 */
export const COMPANHIAS = {
  sozinho: { favorecem: [], evitam: [] },
  dois: { favorecem: [G.romance, G.comedia], evitam: [G.animacao, G.familia] },
  familia: { favorecem: [], evitam: [G.terror, G.guerra, G.crime] },
}

/* tudo o que sai da disputa com esta resposta: a pegada e a companhia somadas */
export function generosForaDeHoje(resposta) {
  return [...new Set([
    ...(PEGADAS[resposta?.pegada]?.evitam || []),
    ...(COMPANHIAS[resposta?.companhia]?.evitam || []),
  ])]
}

/* o teto de duração de cada resposta, em minutos (null = sem teto) */
export const TETO_DE_DURACAO = { pouco: 100, sessao: 140, aberto: null }

/* ─── os parâmetros do TMDB (o `discover` faz o grosso do filtro de graça) ─── */

const FAMILIA = { filme: 'G|PG', serie: 'TV-Y|TV-Y7|TV-G|TV-PG' }

/*
 * Pedir ao TMDB já filtrado é mais barato que trazer tudo e peneirar aqui: menos página para
 * baixar e mais candidato aproveitável por chamada.
 */
export function parametrosDaResposta(resposta, tipo = 'filme', { streamings = [], pais = 'BR' } = {}) {
  const t = tipo === 'serie' ? 'serie' : 'filme'
  const params = { sort_by: 'popularity.desc', 'vote_count.gte': 80, ...filtroDeStreaming(streamings, pais) }

  const teto = TETO_DE_DURACAO[resposta?.tempo]
  // em série, a duração do TMDB é a do EPISÓDIO: um teto de filme não faz sentido lá
  if (teto && t === 'filme') params['with_runtime.lte'] = teto

  // o que sai (pegada + companhia) também sai do que a pegada pede: "leve, a dois" pede comédia e
  // romance, não animação — e pedir e excluir o mesmo gênero na mesma chamada só confunde a leitura
  const fora = generosForaDeHoje(resposta)
  const querem = (PEGADAS[resposta?.pegada]?.querem || []).filter((id) => !fora.includes(id))
  if (querem.length) params.with_genres = querem.join('|')
  if (fora.length) params.without_genres = fora.join(',')

  if (resposta?.companhia === 'familia') {
    params.certification_country = 'US'
    params.certification = FAMILIA[t]
  }
  return params
}

/*
 * "Só nos meus streamings" (o mesmo chip da Início): o próprio discover já filtra, na mesma
 * chamada. Sem streaming marcado (ou com o chip desligado), não muda nada.
 */
export function filtroDeStreaming(streamings = [], pais = 'BR') {
  if (!streamings?.length) return {}
  return {
    with_watch_providers: streamings.join('|'),
    watch_region: pais,
    with_watch_monetization_types: MONETIZACAO_STREAMING,
  }
}

/*
 * A semente do desempate muda com o DIA, não só com o "Trocar": sem a data, quem abria sem
 * mexer em nada recebia os mesmos três títulos todo dia.
 */
export const sementeDoDia = (rodada, agora = Date.now()) => `${diaLocal(agora)}#${rodada}`

/* ─── o gosto da pessoa, do que ela já avaliou ─────────────────────────────── */

const NOTA_BOA = 8

/*
 * Os gêneros que a pessoa avalia bem → Map(idDoGênero → peso de 0 a 1). Sai do que ela já
 * pontuou com 8 ou mais; quem nunca avaliou nada simplesmente não tem essa vantagem no placar.
 *
 * `conhecidos` é um Map(chave → mídia) do que o app já tem em memória (listas, Quero ver,
 * cache da sessão): não busca nada para descobrir o gênero de um título avaliado.
 */
export function generosFavoritos(avaliacoesPorChave, conhecidos) {
  const contagem = new Map()
  let total = 0
  for (const [chave, avaliacao] of Object.entries(avaliacoesPorChave || {})) {
    if (!(Number(avaliacao?.nota) >= NOTA_BOA)) continue
    const midia = conhecidos?.get?.(chave) || conhecidos?.[chave]
    for (const id of midia?.generoIds || []) {
      contagem.set(id, (contagem.get(id) || 0) + 1)
      total += 1
    }
  }
  if (!total) return new Map()
  const maior = Math.max(...contagem.values())
  return new Map([...contagem].map(([id, n]) => [id, n / maior]))
}

/* ─── o placar ─────────────────────────────────────────────────────────────── */

export const PESOS = {
  queroVer: 60,      // ela mesma separou: nada supera isso
  lista: 44,
  generoFavorito: 26,
  pegada: 18,
  nota: 16,          // o máximo que a nota do TMDB vale sozinha
  poster: 6,
  repetirGenero: -22, // para as três escolhas não saírem todas do mesmo gênero
  companhia: 10,     // o empurrão de "a dois" (romance, comédia): menor que o da pegada
  ruido: 8,          // o desempate: até quanto o acaso soma
}

/*
 * "Me surpreenda": com os pesos normais, quem tem o Quero ver cheio recebia sempre os mesmos
 * do topo — o Quero ver valia 60 e o acaso, no máximo 8. Pedir surpresa é pedir o contrário:
 * o que ela salvou ainda conta, mas perde a dianteira absoluta, e o acaso passa a mexer de
 * verdade na ordem. Além disso, uma vaga é sempre de fora do que ela salvou (`escolherHoje`).
 */
export const PESOS_SURPRESA = { queroVer: 18, lista: 12, ruido: 24 }
export const pesosDa = (surpresa) => (surpresa ? { ...PESOS, ...PESOS_SURPRESA } : PESOS)

/* a vaga de fora do "Me surpreenda", quando o título não tem um motivo pessoal para mostrar */
export const MOTIVO_DE_FORA = 'Uma surpresa: fora do que você salvou'

/*
 * Espalhado o bastante para desempatar, estável o bastante para testar. O final (fmix32, do
 * MurmurHash3) é o que faz a semente mexer de verdade: sem ele, trocar "dia 12" por "dia 13"
 * mudava só os últimos bits do hash, e os pontos saíam quase iguais — a ordem não mudava.
 */
function ruido(texto, semente, escala = PESOS.ruido) {
  let h = 5381
  const s = `${texto}#${semente}`
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return ((h >>> 0) % 1000) / 1000 * escala // 0 a `escala` pontos
}

/*
 * Quanto este título combina com a resposta — e POR QUÊ. O motivo é sempre o fato mais forte,
 * não uma soma: "está no seu Quero ver" vale mais, para quem lê, do que "nota 7,8".
 */
export function pontuar(midia, resposta, contexto = {}, { semente = '', motivoPadrao = 'Uma aposta para hoje', surpresa = false } = {}) {
  const pesos = pesosDa(surpresa)
  const generos = new Set(midia?.generoIds || [])
  const motivos = []
  let pontos = ruido(midia?.chave || '', semente, pesos.ruido)

  if (contexto.queroVer?.has?.(midia.chave)) {
    pontos += pesos.queroVer
    motivos.push({ peso: 4, texto: 'Está no seu Quero ver' })
  }
  const lista = contexto.emListas?.get?.(midia.chave)
  if (lista) {
    pontos += pesos.lista
    motivos.push({ peso: 3, texto: `Da sua lista ${lista}` })
  }

  const favoritos = contexto.generosFavoritos
  if (favoritos?.size) {
    let melhor = 0
    let nomeDoMelhor = null
    for (const id of generos) {
      const peso = favoritos.get(id) || 0
      if (peso > melhor) { melhor = peso; nomeDoMelhor = nomeDoGenero(id) }
    }
    if (melhor > 0) {
      pontos += pesos.generoFavorito * melhor
      if (nomeDoMelhor) motivos.push({ peso: 2, texto: `Você avalia bem ${nomeDoMelhor}` })
    }
  }

  const pegada = PEGADAS[resposta?.pegada]
  if (pegada?.querem.some((id) => generos.has(id))) {
    pontos += pesos.pegada
    motivos.push({ peso: 1, texto: textoDaPegada(resposta?.pegada) })
  }

  const companhia = COMPANHIAS[resposta?.companhia]
  if (companhia?.favorecem.some((id) => generos.has(id))) {
    pontos += pesos.companhia
    motivos.push({ peso: 1, texto: TEXTO_DA_COMPANHIA[resposta?.companhia] || 'Combina com quem vai ver junto' })
  }

  const nota = Number(midia?.nota) || 0
  if (nota > 0) {
    pontos += Math.max(0, (nota - 5) / 5) * pesos.nota
    if (nota >= 7.5) motivos.push({ peso: 1, texto: `Nota ${String(nota).replace('.', ',')} no TMDB` })
  }
  if (midia?.poster) pontos += pesos.poster

  motivos.sort((a, b) => b.peso - a.peso)
  /*
   * Sem nenhum fato da pessoa, o motivo é o de quem perguntou. Numa busca por frase quem chama
   * manda "Besteirol · Anos 2000" — dizer "uma aposta para hoje" para quem acabou de escrever
   * o que queria é não responder a pergunta.
   */
  /* pessoal = vem dos dados DELA (Quero ver, lista, gênero que ela avalia bem); nota e pegada não contam */
  return { pontos, motivo: motivos[0]?.texto || motivoPadrao, motivos: motivos.map((m) => m.texto), pessoal: motivos.some((m) => m.peso >= 2) }
}

/* os mesmos nomes do CATALOGO_GENEROS; aqui como dado solto, para o util não depender da store */
export const NOMES_DE_GENERO = {
  [G.acao]: 'Ação', [G.aventura]: 'Aventura', [G.animacao]: 'Animação', [G.comedia]: 'Comédia',
  [G.crime]: 'Crime', [G.documentario]: 'Documentário', [G.drama]: 'Drama', [G.familia]: 'Família',
  [G.fantasia]: 'Fantasia', [G.terror]: 'Terror', [G.misterio]: 'Mistério', [G.romance]: 'Romance',
  [G.ficcao]: 'Ficção científica', [G.suspense]: 'Suspense', [G.guerra]: 'Guerra',
}
const nomeDoGenero = (id) => NOMES_DE_GENERO[id] || null

const TEXTO_DA_PEGADA = {
  leve: 'Do clima leve que você pediu',
  tenso: 'Tenso, como você pediu',
  emocionante: 'Para se emocionar, como você pediu',
}
const textoDaPegada = (p) => TEXTO_DA_PEGADA[p] || 'Combina com o que você pediu'
const TEXTO_DA_COMPANHIA = { dois: 'Bom para ver a dois' }

/* ─── quem entra na disputa ────────────────────────────────────────────────── */

/*
 * Título que não pode ser oferecido hoje: já visto, escondido pela pessoa, sem pôster (cartão
 * vazio não convida ninguém), longo demais para o tempo que ela tem, contra a pegada que ela
 * pediu, ou já oferecido nesta mesma conversa (é o que faz o "Trocar" trocar de verdade).
 *
 * A pegada ELIMINA, não só desconta — e vale inclusive para o que ela mesma separou. Quem
 * pediu "leve, em família" não quer ver terror só porque o terror está no Quero ver dela; essa
 * era a resposta errada que a primeira medição devolveu.
 *
 * Duração desconhecida NÃO elimina: a maior parte dos candidatos vem do `discover`, que não
 * manda duração — e o TMDB já aplicou o teto do lado dele. O que a pessoa salvou não tem
 * duração nem onde assistir; esses são conferidos antes de aparecer (`escolherConferindo`),
 * e o que foi conferido chega em `contexto.extras` (chave → { duracao, provedores }).
 */
export function cabeHoje(midia, resposta, contexto = {}) {
  // sem nome ou sem pôster o cartão não convida ninguém (e o TMDB às vezes manda um dos dois vazio)
  if (!midia?.chave || !midia?.poster || !String(midia?.titulo || '').trim()) return false
  if (contexto.vistos?.has?.(midia.chave)) return false
  if (contexto.jaOferecidos?.has?.(midia.chave)) return false
  if (contexto.ehOculto?.(midia)) return false

  const conferido = contexto.extras?.get?.(midia.chave)
  const teto = TETO_DE_DURACAO[resposta?.tempo]
  const duracao = Number(midia?.duracao) || Number(conferido?.duracao) || 0
  if (teto && midia.tipo === 'filme' && duracao > teto) return false

  // conferido e fora dos streamings da pessoa (inclui "não está em lugar nenhum": provedores null)
  if (contexto.meusStreamings?.size && conferido && 'provedores' in conferido
    && !nosMeusStreamings(conferido.provedores, contexto.meusStreamings)) return false

  const generos = new Set(midia?.generoIds || [])
  return !generosForaDeHoje(resposta).some((id) => generos.has(id))
}

/*
 * As escolhas do dia, da melhor para a menos boa, sem repetir gênero à toa.
 *
 * É AQUI que uma camada de IA entraria: mesma entrada, mesma saída, outra ordenação — a tela
 * não precisa saber qual das duas respondeu.
 */
export function escolherHoje(candidatos, resposta, contexto = {}, { max = 3, semente = '', motivoPadrao, surpresa = false } = {}) {
  const vistos = new Set()
  const avaliados = []
  for (const midia of candidatos || []) {
    if (!cabeHoje(midia, resposta, contexto)) continue
    if (vistos.has(midia.chave)) continue   // o mesmo título pode vir da lista E do discover
    vistos.add(midia.chave)
    avaliados.push({ midia, ...pontuar(midia, resposta, contexto, { semente, motivoPadrao, surpresa }) })
  }
  avaliados.sort((a, b) => b.pontos - a.pontos)

  const escolhidas = []
  const generosUsados = new Set()
  const sobraram = []
  for (const item of avaliados) {
    if (escolhidas.length >= max) break
    const principal = item.midia.generoIds?.[0]
    // repetir gênero não elimina, só manda para o fim da fila: três comédias é uma resposta ruim
    if (principal && generosUsados.has(principal)) { sobraram.push(item); continue }
    if (principal) generosUsados.add(principal)
    escolhidas.push(item)
  }
  for (const item of sobraram) {
    if (escolhidas.length >= max) break
    escolhidas.push(item)
  }
  return surpresa ? comVagaDeFora(escolhidas, avaliados, contexto) : escolhidas
}

/*
 * "Me surpreenda": se tudo o que saiu é coisa que ela mesma salvou, a última vaga vai para o
 * melhor título de fora (o que veio do TMDB). Surpresa feita só do Quero ver não surpreende.
 * Sem nenhum título de fora na disputa, fica como está.
 */
const deFora = (item, contexto) => !contexto.queroVer?.has?.(item.midia.chave) && !contexto.emListas?.has?.(item.midia.chave)
function comVagaDeFora(escolhidas, avaliados, contexto) {
  if (!escolhidas.length || escolhidas.some((i) => deFora(i, contexto))) return escolhidas
  const deForaMelhor = avaliados.find((i) => deFora(i, contexto) && !escolhidas.includes(i))
  if (!deForaMelhor) return escolhidas
  const vaga = deForaMelhor.pessoal ? deForaMelhor : { ...deForaMelhor, motivo: MOTIVO_DE_FORA, motivos: [MOTIVO_DE_FORA] }
  return [...escolhidas.slice(0, -1), vaga]
}

/* ─── conferir os finalistas ───────────────────────────────────────────────── */

/*
 * Precisa ir ao TMDB antes de ser oferecido? Só o que a pessoa salvou (Quero ver, listas):
 * o que veio do `discover` já passou pelo teto de duração e pelo filtro de streaming do lado
 * do TMDB (`contexto.doTmdb`). E só quando há o que conferir: filme com teto de tempo e sem
 * duração, ou "Meus streamings" ligado.
 */
export function precisaConferir(midia, resposta, contexto = {}) {
  if (!midia?.chave || contexto.doTmdb?.has?.(midia.chave) || contexto.extras?.has?.(midia.chave)) return false
  const semDuracao = Boolean(TETO_DE_DURACAO[resposta?.tempo]) && midia.tipo === 'filme' && !(Number(midia.duracao) > 0)
  return semDuracao || Boolean(contexto.meusStreamings?.size)
}

/* quantos finalistas a mais conferir, para sobrar quem entre no lugar de quem cair */
export const FOLGA_DE_FINALISTAS = 3

/*
 * `escolherHoje`, mas conferindo antes os finalistas que precisam (duração e onde assistir),
 * só eles e no máximo `rodadas` vezes: o resto dos candidatos nunca vai ao TMDB.
 *
 *   conferir(midia) → Promise<{ duracao, provedores }>   (services/tmdb: duracaoEOnde)
 *
 * Quem cai na conferência abre a vaga para o próximo, que é conferido na rodada seguinte.
 * Erro de rede não elimina: o título fica como "não deu para conferir" e segue na disputa.
 * As conferências ficam em `contexto.extras`, então o "Trocar" não repete nenhuma.
 */
export async function escolherConferindo(candidatos, resposta, contexto, opcoes = {}, { conferir, rodadas = 3 } = {}) {
  const extras = contexto.extras || new Map()
  const ctx = { ...contexto, extras }
  const max = opcoes.max ?? 3
  for (let r = 0; r < rodadas; r++) {
    const finalistas = escolherHoje(candidatos, resposta, ctx, { ...opcoes, max: max + FOLGA_DE_FINALISTAS })
    const faltam = finalistas.map((i) => i.midia).filter((m) => precisaConferir(m, resposta, ctx))
    if (!faltam.length || !conferir) break
    const vindos = await Promise.all(faltam.map((m) => Promise.resolve().then(() => conferir(m)).catch(() => null)))
    faltam.forEach((m, i) => extras.set(m.chave, vindos[i] || {}))
  }
  return escolherHoje(candidatos, resposta, ctx, opcoes)
}

/* ─── série em andamento: o próximo episódio ───────────────────────────────── */

/*
 * Para "Pouco tempo", a melhor resposta muitas vezes não é um título novo: é o próximo
 * episódio da série que a pessoa está vendo. Ela já escolheu essa série, o episódio cabe no
 * tempo e não há decisão nenhuma a tomar — é a resposta mais certeira que o app pode dar.
 */
export const TEMPOS_COM_EPISODIO = ['pouco']

/* a série resolvida (services/proximoEpisodio.js) no formato de mídia do app, com o episódio junto */
export function midiaDoEpisodio({ serie, temporada, episodio } = {}) {
  if (!serie?.id || !episodio) return null
  return {
    chave: `serie:${serie.id}`,
    id: serie.id,
    tipo: 'serie',
    titulo: serie.name,
    poster: serie.poster_path || null,
    ano: serie.ano || null,
    generoIds: serie.generoIds || [],
    proximo: { temporada, episodio: episodio.numero, nome: episodio.nome || '', duracao: episodio.duracao ?? null },
  }
}

/* "Episódio 5" é o nome que o TMDB põe quando não tem nome: não diz nada a ninguém */
const nomeDeVerdade = (nome) => Boolean(nome) && !/^Episódio \d+$/i.test(nome)

/*
 * A série em andamento que cabe hoje, ou null. `emAndamento` vem da mais recente para a mais
 * antiga (a mesma ordem do "Continuar assistindo"); a primeira que passar é a resposta.
 *
 * Entra só quem: foi pedido com pouco tempo, não foi oferecido nesta conversa, não está em
 * "Não me mostre", tem episódio JÁ lançado, cabe no tempo e respeita a pegada e a família —
 * as mesmas regras de `cabeHoje`, menos "já visto", que aqui não faz sentido (a série está no
 * histórico justamente porque ela está assistindo).
 */
export function episodioParaHoje(emAndamento, resposta, contexto = {}, hoje = new Date()) {
  if (!TEMPOS_COM_EPISODIO.includes(resposta?.tempo)) return null
  const teto = TETO_DE_DURACAO[resposta?.tempo]
  for (const resolvido of emAndamento || []) {
    const midia = midiaDoEpisodio(resolvido || {})
    if (!midia?.poster || !String(midia.titulo || '').trim()) continue
    if (contexto.jaOferecidos?.has?.(midia.chave) || contexto.ehOculto?.(midia)) continue
    if (!jaLancou(resolvido.episodio.data, hoje)) continue
    if (teto && Number(midia.proximo.duracao) > teto) continue
    const generos = new Set(midia.generoIds)
    if (generosForaDeHoje(resposta).some((id) => generos.has(id))) continue

    const { nome } = midia.proximo
    const motivo = nomeDeVerdade(nome) ? `Continue de onde parou: ${nome}` : 'Continue de onde parou'
    return { midia, pontos: Infinity, motivo, motivos: [motivo] }
  }
  return null
}

/* o episódio vai na frente; o resto completa as vagas, sem repetir a mesma série */
export function comEpisodio(achadas, episodio, max = 3) {
  if (!episodio) return (achadas || []).slice(0, max)
  return [episodio, ...(achadas || []).filter((i) => i.midia.chave !== episodio.midia.chave)].slice(0, max)
}

/* ─── trocar uma escolha só ("Não hoje" / "Já vi") ─────────────────────────── */

/*
 * Quem entra no lugar de uma escolha: o melhor da fila cujo gênero principal ainda não está
 * na tela — a mesma regra de variedade de `escolherHoje`, aplicada a uma vaga só. Se todos
 * repetem, fica o melhor mesmo: repetir gênero é melhor do que deixar a vaga vazia.
 */
export function primeiroDeOutroGenero(fila, naTela = []) {
  const usados = new Set(naTela.map((i) => i?.midia?.generoIds?.[0]).filter(Boolean))
  return (fila || []).find((i) => !usados.has(i.midia.generoIds?.[0])) || fila?.[0] || null
}

/* a lista com `novo` no lugar de `chave` (null tira a vaga), sem mexer na ordem das outras */
export function trocarNaLista(lista, chave, novo) {
  return (lista || []).flatMap((i) => (i.midia.chave === chave ? (novo ? [novo] : []) : [i]))
}

/* ─── lembrar a última resposta (no aparelho) ──────────────────────────────── */

/*
 * A última resposta usada, para o modal já abrir com ela marcada. Guardado no aparelho
 * (localStorage), não na conta: é um atalho de uso, e não vale uma gravação no Firestore.
 * O que vier quebrado ou de uma versão antiga (opção que não existe mais) volta ao padrão,
 * campo por campo.
 */
export const CHAVE_RESPOSTA = 'mustwatch:quero-ver-hoje-resposta'

export function respostaGuardada(salvo) {
  return Object.fromEntries(PERGUNTAS.map((p) => {
    const valor = salvo?.[p.id]
    return [p.id, p.opcoes.some((o) => o.id === valor) ? valor : RESPOSTA_PADRAO[p.id]]
  }))
}

/* ─── a legenda de uma escolha ─────────────────────────────────────────────── */

/* "2014 · Filme", ou, na série em andamento, "Série · T2 · E5 · 47 min" */
export function legendaDaEscolha(midia) {
  const partes = midia?.proximo
    ? ['Série', `T${midia.proximo.temporada} · E${midia.proximo.episodio}`, midia.proximo.duracao ? `${midia.proximo.duracao} min` : null]
    : [midia?.ano, midia?.tipo === 'serie' ? 'Série' : 'Filme']
  return partes.filter(Boolean).join(' · ')
}
