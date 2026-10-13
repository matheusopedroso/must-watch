/*
 * Importação de dublagem da Dublagem Wiki — lógica compartilhada entre o
 * modal (manual, com prévia) e a importação automática ao abrir um título.
 */
import { buscarAtores } from '@/services/tmdb/busca'
import { origemDaPessoa } from '@/services/tmdb/pessoas'
import { carregarApelidosDublagemFirebase, carregarPessoasDesativadasFirebase } from '@/services/firebase/pessoas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { corrigirNome } from '@/utils/corrigirNome'
import { buscarPaginasWiki, fonteDaPagina, obterWikitexto } from '@/services/dublagemWiki/api'
import { interpretarTextoSimples, pareceWikitexto } from '@/services/dublagemWiki/textoSimples'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem, lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'

export const mesmoDublador = (a, b) =>
  (a.id && b.id && Number(a.id) === Number(b.id)) || normalizarNome(a.nome) === normalizarNome(b.nome)

const unir = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y)

const numerosTemporadas = (midia) => (midia?.temporadasDetalhes || []).map((t) => t.numero)

// Procura o dublador no TMDB; só aceita quando o nome bate exatamente
/*
 * Liga o nome da wiki a uma pessoa do TMDB com o mesmo nome. Pessoas desativadas
 * (homônimos: ex. o ator Mário Tupinambá, pai do dublador de mesmo nome) nunca são
 * escolhidas — o dublador fica como pessoa do app (sem TMDB).
 * A lista de desativadas é lida uma vez e fica em cache.
 */
/*
 * Apelidos aprendidos (indices/apelidosDublagem): lidos uma vez por sessão.
 */
let apelidosPromessa = null
const apelidos = () => (apelidosPromessa ||= carregarApelidosDublagemFirebase().catch(() => ({})))
export const esquecerApelidosEmCache = () => { apelidosPromessa = null }

// nascido fora do Brasil (quando o TMDB informa) = provavelmente um homônimo estrangeiro
const BRASIL = /bra[sz]il|rio de janeiro|s[aã]o paulo|minas gerais|bahia|paran[aá]|pernambuco|cear[aá]|rio grande do sul|santa catarina|goi[aá]s|esp[ií]rito santo|bras[ií]lia|\b(rj|sp|mg|ba|pr|pe|ce|rs|sc|go|es|df)\b/i
async function confirmarDublador(pessoaId) {
  const origem = await origemDaPessoa(pessoaId)
  if (!origem?.localNascimento) return true // sem dado: aceita (muitos dubladores não têm)
  return BRASIL.test(origem.localNascimento)
}

async function dubladorNoTmdb({ nome: nomeLido, estudio, estudios, temporadas, observacao, versoes }, validas) {
  const nome = corrigirNome(nomeLido) // grafias erradas/apelidos → nome certo (src/dados/correcoesDeNomes.js)
  const alvo = normalizarNome(nome)
  const [achados, desativadas, aprendidos] = await Promise.all([
    buscarAtores(nome),
    carregarPessoasDesativadasFirebase().catch(() => ({})),
    apelidos(),
  ])
  let base = null
  // 1) você já corrigiu este nome antes: vai direto para a pessoa certa
  const apelido = aprendidos[alvo]
  if (apelido?.nome) base = { id: apelido.id || null, local: apelido.local || null, nome: apelido.nome, foto: null }
  // 2) mesmo nome no TMDB, que não seja homônimo desativado nem nascido fora do Brasil
  if (!base) {
    for (const p of achados.filter((x) => normalizarNome(x.nome) === alvo && !desativadas[String(x.id)])) {
      if (await confirmarDublador(p.id)) { base = { id: p.id, nome: p.nome, foto: p.foto }; break }
    }
  }
  // 3) sem confirmação: pessoa do app (sem TMDB)
  base ||= { id: null, nome, foto: null }
  return { ...base, estudio: estudio || null, estudios: estudios || null, temporadas: (temporadas || []).filter((t) => validas.includes(t)), observacao: observacao || null, versoes: versoes || [] }
}

/*
 * Lê o wikitexto (ou uma ficha em texto simples, "Ator: Dublador") e monta as linhas da prévia.
 * existentesDe(atorId) devolve os dubladores já cadastrados para o ator.
 * Cada linha: { id, linha, ator, dubladores, existentes, novos, situacao, marcada }
 *   situacao: novo | soma (completa o atual) | igual | sem-ator
 */
export async function montarLinhas(wikitexto, midia, existentesDe) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  const ehWiki = pareceWikitexto(wikitexto)
  const lido = ehWiki
    ? interpretarWikitexto(wikitexto, { totalTemporadas: Math.max(0, ...validas) })
    : interpretarTextoSimples(wikitexto)

  const elenco = [...(midia?.elenco || []), ...(midia?.elencoSecundario || [])]
  const porNome = new Map(elenco.map((p) => [normalizarNome(p.nome), p]))

  const linhas = await Promise.all(lido.linhas.map(async (linha, i) => {
    const ator = porNome.get(normalizarNome(linha.original))
      || elenco.find((p) => p.personagem && linha.personagem
        && normalizarNome(p.personagem) === normalizarNome(linha.personagem))
      // fichas costumam trazer só o personagem à esquerda ("Homer: Carlos Alberto")
      || (!ehWiki && elenco.find((p) => p.personagem
        && normalizarNome(p.personagem).split(' / ').includes(normalizarNome(linha.original))))
      || null
    // sem ator no elenco não vale a pena buscar os dubladores no TMDB
    const lidos = ator
      ? await Promise.all(linha.dubladores.map((d) => dubladorNoTmdb(d, validas)))
      : linha.dubladores.map((d) => ({ id: null, nome: corrigirNome(d.nome), foto: null, estudio: d.estudio || null, estudios: d.estudios || null, temporadas: [], observacao: d.observacao || null, versoes: d.versoes || [] }))
    // duas grafias da mesma pessoa ("Tai Keplmair" e "Tatiane Kelpmair") viram uma só
    const dubladores = lidos.filter((d, i) => lidos.findIndex((x) => mesmoDublador(x, d)) === i)
    const existentes = ator ? existentesDe(ator.id) : []

    const novos = dubladores.filter((d) => !existentes.some((e) => mesmoDublador(e, d)))
    // quem já está cadastrado mas ganharia estúdio ou temporadas vindos da wiki
    const completa = existentes.some((e) => {
      const d = dubladores.find((x) => mesmoDublador(e, x))
      if (!d) return false
      return (!e.estudio && d.estudio) || (!e.observacao && d.observacao) || (!e.versoes?.length && d.versoes?.length)
        || unir(e.temporadas, d.temporadas).length > (e.temporadas || []).length
    })
    let situacao = 'novo'
    if (!ator) situacao = 'sem-ator'
    else if (existentes.length && !novos.length && !completa) situacao = 'igual'
    else if (existentes.length) situacao = 'soma'

    return { id: i, linha, ator, dubladores, existentes, novos, situacao, origem: ehWiki ? 'wiki' : 'ficha', marcada: situacao === 'novo' || situacao === 'soma' }
  }))

  const infobox = ehWiki ? lerInfoboxObra(wikitexto) : null
  // ficha da dublagem (direção, tradução, mídia): do infobox da wiki ou da ficha colada
  // ficha colada: uma versão (estúdio só quando a ficha cita um)
  const ficha = ehWiki
    ? normalizarFicha(lerFichaDublagem(wikitexto))
    : normalizarFicha({ versoes: [{ ...lido.ficha, estudio: lido.estudios.length === 1 ? lido.estudios[0] : '' }] })
  return { linhas, estudios: lido.estudios, adicionais: lido.adicionais, infobox, ficha: ficha.versoes.length ? ficha : null }
}

/* Lista final de um ator: mantém os existentes (completando o que falta) e soma os novos */
export function listaFinal(linha, estudioPadrao = null) {
  const estudioDe = (d) => d.estudio || estudioPadrao || null
  return [
    ...linha.existentes.map((e) => {
      const d = linha.dubladores.find((x) => mesmoDublador(e, x))
      if (!d) return e
      // o que já foi escrito à mão prevalece; a wiki só completa o que falta
      return {
        ...e,
        estudio: e.estudio || estudioDe(d),
        estudios: e.estudios || d.estudios || null,
        temporadas: unir(e.temporadas, d.temporadas),
        observacao: e.observacao || d.observacao || null,
        versoes: e.versoes?.length ? e.versoes : d.versoes || [], // a versão marcada à mão prevalece
      }
    }),
    // novos levam a origem da importação; os existentes mantêm a deles
    ...linha.novos.map((d) => ({ ...d, estudio: estudioDe(d), temporadas: d.temporadas || [], origem: linha.origem || 'wiki' })),
  ]
}

/* Estúdios que a importação vai usar (para cadastrar no seletor) */
export const estudiosUsados = (linhas, estudioPadrao = null) =>
  [...new Set(linhas.flatMap((l) => l.novos.flatMap((d) => (d.estudios?.length ? d.estudios.map((e) => e.nome) : [d.estudio || estudioPadrao]))).filter(Boolean))]

/* ------------------------------------------------------------------
 * Escolha automática da página
 * ------------------------------------------------------------------ */
const anoProximo = (a, b) => a && b && Math.abs(Number(a) - Number(b)) <= 1

/*
 * Procura a página da obra e confere se é a certa antes de usar:
 * precisa casar atores com o elenco do TMDB e, de preferência, título original/ano.
 * Devolve { pagina, resultado } ou null quando não encontra com segurança.
 */
/*
 * Ficha da dublagem direto da wiki (botão "Puxar da wiki" no editor da ficha).
 * Usa a página já ligada à obra (fonte da importação); sem ela, procura com as
 * mesmas regras de segurança da importação automática. Devolve { versoes, pagina } ou null.
 */
export async function buscarFichaNaWiki(midia, fonte, existentesDe) {
  let wikitexto = ''
  // título da página: o salvo na fonte ou o que está no link (".../wiki/Título")
  const tituloDaFonte = fonte?.titulo
    || (fonte?.url?.includes('/wiki/') ? decodeURIComponent(fonte.url.split('/wiki/')[1].split(/[?#]/)[0]).replace(/_/g, ' ') : '')
  let pagina = tituloDaFonte ? { titulo: tituloDaFonte, url: fonte.url } : null
  if (pagina) wikitexto = (await obterWikitexto(pagina.titulo)).wikitexto || ''
  if (!wikitexto) {
    const achado = await encontrarPaginaAutomatica(midia, existentesDe)
    if (!achado) return null
    pagina = { titulo: achado.pagina.titulo, url: achado.pagina.url }
    wikitexto = (await obterWikitexto(achado.pagina.titulo)).wikitexto || ''
  }
  const ficha = normalizarFicha(lerFichaDublagem(wikitexto))
  return ficha.versoes.length ? { ...ficha, pagina } : { versoes: [], pagina }
}

export async function encontrarPaginaAutomatica(midia, existentesDe) {
  // títulos brasileiros antigos entram por último: a wiki às vezes usa o nome da época (VHS, TV)
  const termos = [...new Set([midia?.titulo, midia?.tituloOriginal, ...(midia?.titulosAlternativos || [])].filter(Boolean))]
  const candidatas = []
  for (const termo of termos) {
    for (const p of await buscarPaginasWiki(termo)) {
      if (!candidatas.some((c) => c.titulo === p.titulo)) candidatas.push(p)
    }
    if (candidatas.length >= 3) break
  }

  const alvoTitulos = [midia?.titulo, midia?.tituloOriginal, ...(midia?.titulosAlternativos || [])].filter(Boolean).map(normalizarNome)
  let melhor = null
  for (const candidata of candidatas.slice(0, 3)) {
    const pagina = await obterWikitexto(candidata.titulo)
    if (!pagina.wikitexto) continue
    const resultado = await montarLinhas(pagina.wikitexto, midia, existentesDe)
    const casados = resultado.linhas.filter((l) => l.ator).length
    const { tituloOriginal, ano } = resultado.infobox
    const tituloBate = [normalizarNome(pagina.titulo), normalizarNome(tituloOriginal || '')]
      .some((t) => t && alvoTitulos.includes(t))
    const anoBate = anoProximo(ano, midia?.ano)

    // regra de segurança: 3+ atores do elenco, ou 1+ com título/ano conferindo
    const confiavel = casados >= 3 || (casados >= 1 && (tituloBate || anoBate))
    if (!confiavel) continue
    const pontos = casados * 2 + (tituloBate ? 3 : 0) + (anoBate ? 2 : 0)
    if (!melhor || pontos > melhor.pontos) {
      melhor = { pontos, pagina: fonteDaPagina(pagina), resultado }
    }
  }
  return melhor
}
