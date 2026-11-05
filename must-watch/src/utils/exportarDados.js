/*
 * "Baixar meus dados" (Configurações → Conta): o que a pessoa tem no Must Watch em arquivos CSV
 * dentro de um ZIP — abre no Excel e no Google Planilhas, e o letterboxd.csv entra direto no
 * Letterboxd (Settings → Import & Export → Import Your Data). Tudo montado no aparelho, com o que
 * já está nele (as lojas guardam no aparelho e sincronizam com a conta): nenhuma leitura no banco.
 *
 *   arquivosDosDados({ historico, episodios, reacoes, avaliacoes, queroVer, listas, acompanhamento })
 *     → [{ nome, texto }]   (criarZip, utils/zip.js, faz o ZIP)
 *
 * Só regra; testes em tests/exportar-dados.test.mjs.
 */
import { escreverCsv } from './csv.js'
import { dadosDaReacao } from './reacoes.js'
import { sessoesDoItem, vezesQueViu } from './revisoes.js'

const SITE = 'https://mustwatch.com.br'
const TIPO = { filme: 'Filme', serie: 'Série' }

/* "2026-11-05" no fuso do aparelho (vazio sem data) */
export function dataIso(quando) {
  const n = typeof quando === 'string' && !/^\d+$/.test(quando) ? Date.parse(quando) : Number(quando)
  if (!n) return ''
  const d = new Date(n)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const separarChave = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return { tipo, id: Number(id) || id || '' }
}
const linkDo = (tipo, id) => (tipo && id ? `${SITE}/titulo/${tipo}/${id}` : '')

/* chave → { titulo, ano } com tudo que tem nome (histórico, listas, acompanhados) */
function nomesDasChaves({ historico = [], queroVer = [], listas = [], acompanhamento = {} }) {
  const nomes = new Map()
  const guardar = (chave, titulo, ano) => { if (chave && titulo && !nomes.has(chave)) nomes.set(chave, { titulo, ano: ano ?? '' }) }
  for (const i of historico) guardar(i?.chave, i?.titulo, i?.ano)
  for (const i of queroVer) guardar(i?.chave, i?.titulo, i?.ano)
  for (const l of listas) for (const i of l?.itens || []) guardar(i?.chave, i?.titulo, i?.ano)
  for (const [chave, a] of Object.entries(acompanhamento?.acompanhando || {})) if (a?.tipo !== 'temporada' && a?.tipo !== 'dublador') guardar(chave, a?.titulo, null)
  return nomes
}

function csvHistorico(historico) {
  const linhas = [['Tipo', 'Título', 'Ano', 'TMDB', 'IMDb', 'Quando viu', 'Data', 'Vezes', 'Revisões', 'Sua nota (estrelas)', 'Link']]
  for (const i of historico) {
    const { tipo, id } = separarChave(i.chave)
    linhas.push([
      TIPO[tipo] || tipo, i.titulo, i.ano ?? '', id, i.imdb || '',
      i.visto === 'hoje' ? 'Na data' : i.visto === 'antes' ? 'Antes de usar o app' : '',
      dataIso(i.quando), vezesQueViu(i), (i.revisoes || []).map(dataIso).filter(Boolean).join('; '), i.notaUsuario ?? '', linkDo(tipo, id),
    ])
  }
  return escreverCsv(linhas)
}

function csvEpisodios(episodios, reacoes, nomes) {
  const linhas = [['Série', 'TMDB da série', 'Temporada', 'Episódio', 'Data', 'Reação', 'Link']]
  const lista = Object.entries(episodios || {})
    .map(([chave, quando]) => {
      const m = /^(serie:(\d+)):s(\d+)e(\d+)$/.exec(chave)
      return m ? { serie: m[1], id: Number(m[2]), temporada: Number(m[3]), episodio: Number(m[4]), quando, chave } : null
    })
    .filter((e) => e && e.quando)
    .sort((a, b) => a.id - b.id || a.temporada - b.temporada || a.episodio - b.episodio)
  for (const e of lista) {
    linhas.push([
      nomes.get(e.serie)?.titulo || '', e.id, e.temporada, e.episodio, dataIso(e.quando),
      dadosDaReacao(reacoes?.[e.chave])?.rotulo || '', `${SITE}/episodio/${e.id}/${e.temporada}/${e.episodio}`,
    ])
  }
  return escreverCsv(linhas)
}

function csvAvaliacoes(avaliacoes, nomes) {
  const linhas = [['Tipo', 'Título', 'TMDB', 'Nota (0 a 10)', 'Nota da dublagem', 'Tags', 'Texto', 'Tem spoiler', 'Data', 'Link']]
  for (const [chave, a] of Object.entries(avaliacoes || {})) {
    if (!a) continue
    const { tipo, id } = separarChave(chave)
    linhas.push([
      TIPO[tipo] || tipo, nomes.get(chave)?.titulo || '', id, a.nota ?? '', a.notaDublagem ?? '',
      (a.tags || []).join('; '), a.descricao || '', a.spoiler ? 'Sim' : '', dataIso(a.atualizadoEm), linkDo(tipo, id),
    ])
  }
  return escreverCsv(linhas)
}

function csvListas(queroVer, listas) {
  const linhas = [['Lista', 'Posição', 'Tipo', 'Título', 'Ano', 'TMDB', 'Adicionado em', 'Link']]
  const lista = (nome, itens) => (itens || []).forEach((i, n) => {
    const { tipo, id } = separarChave(i.chave)
    linhas.push([nome, n + 1, TIPO[tipo] || tipo, i.titulo, i.ano ?? '', id, dataIso(i.adicionado), linkDo(tipo, id)])
  })
  lista('Quero ver', queroVer)
  for (const l of listas || []) lista(l.nome, l.itens)
  return escreverCsv(linhas)
}

function csvAcompanhando(acompanhamento) {
  const linhas = [['Situação', 'Tipo', 'Título', 'TMDB', 'Temporada', 'Desde']]
  for (const a of Object.values(acompanhamento?.acompanhando || {})) {
    if (!a) continue
    if (a.tipo === 'dublador') linhas.push(['Seguindo a voz', 'Dublador', a.nome || '', a.id, '', dataIso(a.em)])
    else linhas.push(['Acompanhando', a.tipo === 'temporada' ? 'Temporada' : TIPO[a.tipo] || a.tipo, a.titulo || '', a.id, a.temporada ?? '', dataIso(a.em)])
  }
  for (const [chave, p] of Object.entries(acompanhamento?.pausadas || {})) {
    linhas.push(['Pausada', 'Série', p?.titulo || '', separarChave(chave).id, '', dataIso(p?.em)])
  }
  return escreverCsv(linhas)
}

/*
 * Para o Letterboxd (só filmes, que é o que ele tem): o formato de importação dele, com o
 * tmdbID (o casamento certo) e a nota em 0,5–5 — a sua nota de 0 a 10 dividida por 2, senão as estrelas.
 * Cada vez que você viu (utils/revisoes.js) é uma linha com a data — no Letterboxd, uma entrada
 * do diário —, com Rewatch nas revisões; a nota e o texto vão na mais recente. Sem data, uma
 * linha só (entra como visto, fora do diário).
 */
function csvLetterboxd(historico, avaliacoes) {
  const linhas = [['Title', 'Year', 'tmdbID', 'WatchedDate', 'Rating', 'Review', 'Rewatch']]
  for (const i of historico) {
    const { tipo, id } = separarChave(i.chave)
    if (tipo !== 'filme') continue
    const a = avaliacoes?.[i.chave]
    const nota = Number.isFinite(a?.nota) && a.nota > 0 ? a.nota / 2 : Number(i.notaUsuario) || ''
    const dias = [...new Set(sessoesDoItem(i).map(dataIso).filter(Boolean))] // o mesmo dia, uma entrada (como o Letterboxd junta)
    // "já tinha visto" e sem a data da primeira vez: todas as que têm data são revisões
    const primeiraSemData = i.visto === 'antes' && !i.quando && !i.ultimaAssistidaEm && !(i.reproducoesTrakt || []).length
    if (!dias.length) { linhas.push([i.titulo, i.ano ?? '', id, '', nota, a?.descricao || '', 'false']); continue }
    dias.forEach((dia, n) => {
      const ultima = n === dias.length - 1
      linhas.push([i.titulo, i.ano ?? '', id, dia, ultima ? nota : '', ultima ? a?.descricao || '' : '', n > 0 || primeiraSemData ? 'true' : 'false'])
    })
  }
  return escreverCsv(linhas, { bom: false }) // o Letterboxd não espera o BOM
}

const LEIAME = (agora) => `Seus dados do Must Watch — ${dataIso(agora)}

historico.csv     filmes e séries que você viu (com a sua nota e as vezes que viu de novo)
episodios.csv     episódios vistos, com a data e a reação
avaliacoes.csv    suas avaliações: nota, nota da dublagem, tags e texto
listas.csv        o Quero ver e as suas listas, na ordem de cada uma
acompanhando.csv  o que você acompanha, as vozes que segue e as séries pausadas
letterboxd.csv    seus filmes no formato do Letterboxd (cada vez que viu, no diário)
                  (letterboxd.com → Settings → Import & Export → Import Your Data)

Os arquivos abrem no Excel, no Numbers e no Google Planilhas.
${SITE}
`

export function arquivosDosDados(dados = {}, agora = Date.now()) {
  const historico = (dados.historico || []).filter((i) => i?.chave)
  const nomes = nomesDasChaves({ ...dados, historico })
  return [
    { nome: 'LEIA-ME.txt', texto: LEIAME(agora) },
    { nome: 'historico.csv', texto: csvHistorico(historico) },
    { nome: 'episodios.csv', texto: csvEpisodios(dados.episodios, dados.reacoes, nomes) },
    { nome: 'avaliacoes.csv', texto: csvAvaliacoes(dados.avaliacoes, nomes) },
    { nome: 'listas.csv', texto: csvListas(dados.queroVer, dados.listas) },
    { nome: 'acompanhando.csv', texto: csvAcompanhando(dados.acompanhamento) },
    { nome: 'letterboxd.csv', texto: csvLetterboxd(historico, dados.avaliacoes) },
  ]
}

/* o nome do arquivo: must-watch-dados-2026-11-05.zip */
export const nomeDoZip = (agora = Date.now()) => `must-watch-dados-${dataIso(agora)}.zip`
