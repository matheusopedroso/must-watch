/*
 * Importação de dublagem da Dublagem Wiki — lógica compartilhada entre o
 * modal (manual, com prévia) e a importação automática ao abrir um título.
 */
import { nomeDaFicha } from '@/utils/personagemDublado'
import { buscarAtores } from '@/services/tmdb/busca'
import { origemDaPessoa } from '@/services/tmdb/pessoas'
import { carregarApelidosDublagem, carregarPessoasDesativadas } from '@/repositorios/pessoas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { listaFinal, mesmoDublador, observacaoJunta, unirTemporadas } from '@/utils/listaImportacao'
import { papelDe } from '@/utils/papelDublador'
import { corrigirNome } from '@/utils/corrigirNome'
import { buscarPaginasWiki, fonteDaPagina, obterWikitexto, paginasQueExistem, urlDaPagina } from '@/services/dublagemWiki/api'
import { tituloDaPaginaWiki } from '@/utils/fontes'
import { fonteDublanet } from '@/utils/fichaDublanet'
import { interpretarTextoSimples, pareceWikitexto } from '@/services/dublagemWiki/textoSimples'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem, lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'
import { lembrarNomeLatino } from '@/services/nomesLatinos'
import { nomeLatino } from '@/utils/nomeLatino'
import { destinoDeNomeDesativado, dubladorDoApp, sugestaoDeMesmaPessoa } from '@/utils/dubladorParecido'
import { pessoaDaBusca } from '@/utils/pessoasDaBusca'
import { idDaPendencia } from '@/utils/pendenciasDublagem'
import { atorLocalDaLinha, ehIdLocal, idLocalDe } from '@/utils/pessoaLocal'
import { dublanetForaAgora, marcarDublanetFora, marcarDublanetNoAr } from '@/services/estadoDublanet'
import { hora } from '@/utils/datas'
export { atorLocalDaLinha }
import { avaliarPagina, casarLinha, comoCasou, linhasSeguras, completarNomesDoElenco as completarNomes, ordenarCandidatas, tituloDaPagina, titulosProvaveis } from '@/utils/correspondenciaWiki'

// a lista final de cada ator e a ficha somada: regra pura (utils/listaImportacao.js); daqui seguem exportadas
export { entradasDaImportacao, estudiosUsados, listaFinal, mesmoDublador } from '@/utils/listaImportacao'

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
const apelidos = () => (apelidosPromessa ||= carregarApelidosDublagem().catch(() => ({})))
export const esquecerApelidosEmCache = () => { apelidosPromessa = null }

// nascido fora do Brasil (quando o TMDB informa) = provavelmente um homônimo estrangeiro
const BRASIL = /bra[sz]il|rio de janeiro|s[aã]o paulo|minas gerais|bahia|paran[aá]|pernambuco|cear[aá]|rio grande do sul|santa catarina|goi[aá]s|esp[ií]rito santo|bras[ií]lia|\b(rj|sp|mg|ba|pr|pe|ce|rs|sc|go|es|df)\b/i
async function confirmarDublador(pessoaId) {
  const origem = await origemDaPessoa(pessoaId)
  if (!origem?.localNascimento) return true // sem dado: aceita (muitos dubladores não têm)
  return BRASIL.test(origem.localNascimento)
}

/*
 * Os dubladores que o app já tem (a mesma lista da tela de Dubladores, guardada no aparelho por
 * 1 dia: sem leitura a mais). Fora do app (testes, script) volta vazia.
 */
async function dubladoresDoApp() {
  try {
    const { useDubladoresStore } = await import('@/stores/dubladores')
    return await useDubladoresStore().carregar()
  } catch {
    return []
  }
}

async function dubladorNoTmdb({ nome: nomeLido, estudio, estudios, temporadas, observacao, papel, imagem, versoes }, validas) {
  const nome = corrigirNome(nomeLido) // grafias erradas/apelidos → nome certo (src/dados/correcoesDeNomes.js)
  const alvo = normalizarNome(nome)
  const [desativadas, aprendidos, doApp] = await Promise.all([
    carregarPessoasDesativadas().catch(() => ({})),
    apelidos(),
    dubladoresDoApp(),
  ])
  let base = null
  // 1) você já corrigiu este nome antes: vai direto para a pessoa certa
  //    (à parte: é outra pessoa — não junta com o parecido abaixo e procura no TMDB pelo nome)
  const apelido = aprendidos[alvo]
  const separado = apelido?.separado === true
  if (apelido?.nome && !separado) base = { id: apelido.id || null, local: apelido.local || null, nome: apelido.nome, foto: null }
  // 2) já é dublador no app, com o nome igual ou com uma letra de diferença ("Mauro Rams"):
  //    vai para o que tem mais títulos, em vez de criar uma pessoa nova com o nome errado
  //    (utils/dubladorParecido.js; o TMDB nem é consultado)
  if (!base && !separado) {
    const doAppAchado = dubladorDoApp(nome, doApp, (id) => Boolean(desativadas[String(id)]))
    if (doAppAchado) {
      const p = pessoaDaBusca(doAppAchado)
      base = { id: p.id, local: p.local, nome: p.nome, foto: p.foto }
    }
  }
  // 3) mesmo nome no TMDB, que não seja homônimo desativado nem nascido fora do Brasil
  const achados = base ? [] : await buscarAtores(nome)
  if (!base) {
    for (const p of achados.filter((x) => normalizarNome(x.nome) === alvo && !desativadas[String(x.id)])) {
      if (await confirmarDublador(p.id)) { base = { id: p.id, nome: p.nome, foto: p.foto }; break }
    }
  }
  // 4) sem confirmação: pessoa do app (sem TMDB) — e, se alguém do app parece a mesma pessoa
  //    escrita de outro jeito ("Gabriela Milani" × "Gaby Milani"), a prévia sugere (não troca sozinha)
  let sugestao = null
  if (!base && !separado) {
    const provavel = sugestaoDeMesmaPessoa(nome, doApp, (id) => Boolean(desativadas[String(id)]))
    if (provavel) {
      const p = pessoaDaBusca(provavel)
      sugestao = { id: p.id, local: p.local, nome: p.nome, foto: p.foto, obras: Number(provavel.obras) || 0 }
    }
  }
  /*
   * Ia virar pessoa nova (sem TMDB) com o mesmo id de um cadastro que o admin DESATIVOU (nome errado,
   * pedaço de célula, duplicado: "Wendel Bezera", "1.07"): não recria. Com alguém do app que parece
   * a mesma pessoa, a voz vai para ela; sem ninguém, o nome fica de fora (desativado: a prévia avisa).
   */
  const destino = base ? null : destinoDeNomeDesativado(nome, desativadas, sugestao)
  if (destino?.fora) return { id: null, local: null, nome, foto: null, desativado: true }
  if (destino?.usar) {
    base = { id: sugestao.id, local: sugestao.local, nome: sugestao.nome, foto: sugestao.foto }
    sugestao = null
  }
  base ||= { id: null, nome, foto: null }
  // a prévia mostra quando o nome da wiki era outro ("escrito Mauro Rams na wiki")
  const corrigidoDe = normalizarNome(base.nome) !== normalizarNome(nomeLido) ? nomeLido : null
  return { ...base, corrigidoDe, sugestao, estudio: estudio || null, estudios: estudios || null, temporadas: (temporadas || []).filter((t) => validas.includes(t)), observacao: observacao || null, papel: papel || null, imagem: imagem || null, versoes: versoes || [] }
}

const totalDeTemporadas = (midia) => Math.max(0, ...(midia?.tipo === 'serie' ? numerosTemporadas(midia) : []))
const elencoDe = (midia) => [...(midia?.elenco || []), ...(midia?.elencoSecundario || [])]

/*
 * Elenco com nome em outro alfabeto (朝倉あき; a wiki escreve "Aki Asakura"): os outros nomes vêm
 * do TMDB (also_known_as), na mesma consulta em cache que confere a origem dos dubladores.
 * Regras em utils/correspondenciaWiki.js.
 */
export const completarNomesDoElenco = (linhas, elenco) =>
  completarNomes(linhas, elenco, async (id) => (await origemDaPessoa(id))?.outrosNomes)
    // os cartões do elenco passam a mostrar o nome latino sem consultar de novo. Só o nome ACHADO:
    // lista vazia aqui também é consulta que falhou, e gravar '' faria o aparelho nunca mais buscar
    .finally(() => elenco.forEach((p) => {
      const achado = p.outrosNomes ? nomeLatino(p.nome, p.outrosNomes) : null
      if (achado) lembrarNomeLatino(p.id, achado)
    }))

/*
 * Prova barata de que a página é da obra: quantos atores da tabela estão no elenco dela, sem
 * buscar dublador no TMDB (no máximo os outros nomes do elenco em outro alfabeto, acima). Serve
 * para escolher a página (ou a obra) ANTES da prévia completa (montarLinhas procura cada dublador
 * no TMDB — só vale a pena para a escolhida).
 */
export async function casadosNaPagina(wikitexto, midia) {
  const lido = interpretarWikitexto(wikitexto, { totalTemporadas: totalDeTemporadas(midia) })
  const elenco = elencoDe(midia)
  await completarNomesDoElenco(lido.linhas, elenco)
  const casamentos = lido.linhas.map((l) => comoCasou(l, elenco).como).filter(Boolean)
  return { casados: casamentos.length, porNome: casamentos.filter((c) => c === 'nome').length, linhas: lido.linhas.length }
}

/*
 * As fotos dos personagens (coluna "Imagens" da tabela da wiki): os arquivos viram endereços, 1
 * consulta à wiki a cada 50 (não ao banco). Cada dublador fica com a foto do personagem da linha
 * dele (a do Luffy criança vai para o Ma Zink; a do Luffy, para a Carol Valença).
 */
async function resolverImagensDosPersonagens(linhas = []) {
  const arquivos = linhas.flatMap((l) => (l.dubladores || []).map((d) => d.imagemArquivo)).filter(Boolean)
  if (!arquivos.length) return
  const { urlsDasImagensWiki } = await import('@/services/dublagemWiki/api')
  const urls = await urlsDasImagensWiki(arquivos)
  for (const d of linhas.flatMap((l) => l.dubladores || [])) {
    if (d.imagemArquivo && urls.get(d.imagemArquivo)) d.imagem = urls.get(d.imagemArquivo)
    delete d.imagemArquivo
  }
}

/*
 * A linha que não casou com ninguém do elenco do título: o nome do ator procurado entre as pessoas
 * do TMDB (1 consulta por linha, em cache). Só nome de pessoa (2 palavras ou mais: a ficha que
 * traz só o personagem à esquerda, "Homer: Carlos", não procura) e só o nome igual.
 * → { ator, como, jeito } ou {}
 */
async function atorForaDoElenco(linha) {
  const nome = String(linha?.original || '').trim()
  if (nome.split(/\s+/).length < 2) return {}
  const alvo = normalizarNome(nome)
  const iguais = (await buscarAtores(nome)).filter((p) => normalizarNome(p.nome) === alvo)
  if (!iguais.length) return {}
  const p = iguais[0] // a busca do TMDB vem por popularidade: o mais conhecido primeiro
  const ator = { id: p.id, nome: p.nome, foto: p.foto, personagem: linha.personagem || '', foraDoElenco: true }
  return { ator, como: 'nome', jeito: iguais.length > 1 ? 'homonimo' : 'fora-do-elenco', noTmdb: null }
}

/*
 * Lê o wikitexto (ou uma ficha em texto simples, "Ator: Dublador") e monta as linhas da prévia.
 * existentesDe(atorId) devolve os dubladores já cadastrados para o ator.
 * escolhas: { [idDaPendencia]: atorId } — o ator que o admin escolheu à mão numa importação
 * anterior para a linha que não casou (dublagens/{obra}.escolhas; escolherAtor, abaixo).
 * Cada linha: { id, linha, ator, dubladores, existentes, novos, situacao, marcada }
 * porIdentificar: [atorId] — os que a wiki diz "Por identificar" (sem dublador ainda)
 * foraDoElenco: a linha sem ninguém do elenco procura o nome entre as pessoas do TMDB (só a prévia
 *   do modal, que você confere; a escolha do tópico e o lote não: atores famosos de outra obra
 *   fariam um tópico errado parecer certo)
 *   situacao: novo | soma (completa o atual) | igual | sem-ator
 */
export async function montarLinhas(wikitexto, midia, existentesDe, { escolhas = {}, origem: origemDaFicha = 'ficha', personagemDe = () => null, foraDoElenco = false } = {}) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  const ehWiki = pareceWikitexto(wikitexto)
  const lido = ehWiki
    ? interpretarWikitexto(wikitexto, { totalTemporadas: totalDeTemporadas(midia) })
    : interpretarTextoSimples(wikitexto)

  const elenco = elencoDe(midia)
  // o nome latino do elenco em outro alfabeto (朝倉あき → Aki Asakura): a wiki e a ficha do AniList, que
  // escrevem o seiyū em letras latinas (até 60 consultas ao TMDB, em cache; antes, no AniList, só o
  // personagem casava: Dragon Ball, 9 → 17 pelo nome do ator no teste de 09/12/2026)
  if (ehWiki || origemDaFicha === 'anilist') await completarNomesDoElenco([...lido.linhas, ...(lido.porIdentificar || [])], elenco)
  if (ehWiki) await resolverImagensDosPersonagens(lido.linhas)

  const origem = ehWiki ? 'wiki' : origemDaFicha // a ficha colada ou a do DubLanet (pelo link)
  const linhas = await Promise.all(lido.linhas.map(async (linha, i) => {
    // nome (também escrito diferente: "Richard S. Castellano"), depois personagem (utils/correspondenciaWiki.js)
    // fichas costumam trazer só o personagem à esquerda ("Homer: Carlos Alberto"; "Phol" para o
    // "Uncle Phol" do TMDB): as mesmas regras do personagem da wiki (utils/correspondenciaWiki.js)
    let casou = casarLinha(linha, elenco, { ficha: !ehWiki })
    // não casou, mas o admin já escolheu o ator desta linha antes: vale a escolha (do elenco, ou
    // "só no Must Watch", o ator que o TMDB não tem)
    if (!casou.ator) {
      const lembrada = String(escolhas[idDaPendencia(linha)] ?? '')
      const escolhido = ehIdLocal(lembrada) ? atorLocalDaLinha(linha) : elenco.find((p) => String(p.id) === lembrada)
      if (escolhido) casou = { ator: escolhido, como: 'escolha', jeito: 'lembrada', noTmdb: null }
    }
    // nem no elenco nem escolhido: o nome da ficha procurado entre as pessoas do TMDB (o ator que o
    // TMDB não creditou nesta obra). Nome igual → liga a ele; mais de um com o nome → pede conferência
    if (!casou.ator && foraDoElenco) casou = await atorForaDoElenco(linha)
    return linhaDaPrevia({ id: i, linha, origem, ...casou }, { validas, existentesDe, personagemDe })
  }))

  const infobox = ehWiki ? lerInfoboxObra(wikitexto) : null
  // ficha da dublagem (direção, tradução, mídia): do infobox da wiki ou da ficha colada
  // ficha colada: uma versão, com todos os estúdios que ela cita ("Voice Brazil / Gigavoxx" — antes,
  // com mais de um, a ficha ficava sem estúdio). O estúdio de cada dublador continua vindo das
  // temporadas ou da escolha no modal.
  const ficha = ehWiki
    ? normalizarFicha(lerFichaDublagem(wikitexto))
    : normalizarFicha({ versoes: [{ ...lido.ficha, estudio: lido.estudios.join(' / ') }] })
  // "Por identificar" na wiki: os atores do elenco que ainda não têm dublador (e não ganham um
  // nesta importação) ficam marcados — a aba Elenco mostra "dublador não identificado"
  const comDublador = new Set(linhas.filter((l) => l.ator).map((l) => String(l.ator.id)))
  const porIdentificar = [...new Set((lido.porIdentificar || [])
    .map((l) => casarLinha({ ...l, dubladores: [] }, elenco).ator?.id)
    .filter((id) => id && !comDublador.has(String(id)) && !existentesDe(id)?.length)
    .map(String))]
  return { linhas, estudios: lido.estudios, adicionais: lido.adicionais, infobox, ficha: ficha.versoes.length ? ficha : null, porIdentificar }
}

/*
 * Uma linha da prévia com o ator já decidido (ou sem ator): os dubladores no TMDB, o que já está
 * cadastrado e a situação. Usada pela montagem acima e pela escolha à mão (escolherAtor).
 */
async function linhaDaPrevia({ id, linha, origem, ator = null, como = null, jeito = null, noTmdb = null }, { validas, existentesDe, personagemDe = () => null }) {
  // sem ator no elenco a prévia não busca os dubladores no TMDB (só ao guardar a pendência)
  const dubladores = ator
    ? await dubladoresNoTmdb(linha, validas)
    : unicos(linha.dubladores.map((d) => ({ id: null, nome: corrigirNome(d.nome), foto: null, estudio: d.estudio || null, estudios: d.estudios || null, temporadas: [], observacao: d.observacao || null, papel: d.papel || null, imagem: d.imagem || null, versoes: d.versoes || [] })))
  // o ator agora está no elenco do TMDB, mas uma importação anterior o gravou "só no Must Watch"
  // (mw-nome: o elenco da série vinha cortado): a voz passa para o ator do TMDB e o local sai
  const substitui = ator && !ehIdLocal(ator.id)
    ? [...new Set([linha.original, ator.nome].filter(Boolean).map(idLocalDe))].filter((id) => id && existentesDe(id).length)
    : []
  const doLocal = substitui.flatMap((id) => existentesDe(id))
  const doAtor = ator ? existentesDe(ator.id) : []
  const existentes = [...doAtor, ...doLocal.filter((d, i) => !doAtor.some((e) => mesmoDublador(e, d)) && doLocal.findIndex((x) => mesmoDublador(x, d)) === i)]

  const novos = dubladores.filter((d) => !existentes.some((e) => mesmoDublador(e, d)))
  // quem já está cadastrado mas ganharia estúdio ou temporadas vindos da wiki
  const completa = existentes.some((e) => {
    const d = dubladores.find((x) => mesmoDublador(e, x))
    if (!d) return false
    return (!e.estudio && d.estudio) || observacaoJunta(e.observacao, d.observacao) !== (e.observacao || null) || (!papelDe(e) && d.papel) || (!e.imagem && d.imagem) || (!e.versoes?.length && d.versoes?.length)
      || unirTemporadas(e.temporadas, d.temporadas).length > (e.temporadas || []).length
  })
  let situacao = 'novo'
  if (!ator) situacao = 'sem-ator'
  else if (existentes.length && !novos.length && !completa) situacao = 'igual'
  else if (existentes.length) situacao = 'soma'
  // os mesmos dubladores, mas a ficha traz o nome brasileiro do personagem que ainda não está
  // gravado ("Ash Ketchum" para o "Satoshi" do TMDB): a linha completa a atual
  const nomeNovo = ator ? nomeDaFicha(linha, ator) : null
  if (situacao === 'igual' && nomeNovo && nomeNovo !== personagemDe(ator.id)) situacao = 'soma'
  // trocar o local pelo do TMDB é sempre uma mudança
  if (substitui.length && situacao === 'igual') situacao = 'soma'

  // homônimo no TMDB (só fora do elenco): vem desmarcado, para você conferir antes
  return { id, linha, ator, como, jeito, noTmdb, dubladores, desativados: dubladores.desativados || [], existentes, novos, situacao, origem, substitui, marcada: (situacao === 'novo' || situacao === 'soma') && jeito !== 'homonimo' }
}

/*
 * O admin escolhe à mão o ator de uma linha que não casou (prévia da importação). ator: do
 * elenco da obra, ou null para desfazer. → a linha nova (a gravação da escolha, para a próxima
 * importação lembrar, é do modal: dublagens/{obra}.escolhas).
 */
export function escolherAtor(linhaPrevia, ator, midia, existentesDe, personagemDe) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  // 'local': o ator só do Must Watch (o TMDB não tem no elenco)
  const escolhido = ator === 'local' ? atorLocalDaLinha(linhaPrevia.linha) : ator
  const casou = escolhido ? { ator: escolhido, como: 'escolha', jeito: ator === 'local' ? 'local' : 'manual', noTmdb: null } : {}
  return linhaDaPrevia({ id: linhaPrevia.id, linha: linhaPrevia.linha, origem: linhaPrevia.origem, ...casou }, { validas, existentesDe, personagemDe })
}

/* o elenco da obra para escolher à mão (o principal e o resto, uma vez cada) */
export const elencoParaEscolher = (midia) => elencoDe(midia).filter((p, i, todos) => p?.id && todos.findIndex((x) => x.id === p.id) === i)

// duas grafias da mesma pessoa ("Tai Keplmair" e "Tatiane Kelpmair") viram uma só
const unicos = (lidos) => lidos.filter((d, i) => lidos.findIndex((x) => mesmoDublador(x, d)) === i)
// os nomes de cadastros desativados (sem ninguém parecido) ficam de fora: lidos.desativados, para a prévia avisar
async function dubladoresNoTmdb(linha, validas) {
  const lidos = await Promise.all(linha.dubladores.map((d) => dubladorNoTmdb(d, validas)))
  const saida = unicos(lidos.filter((d) => !d.desativado))
  saida.desativados = lidos.filter((d) => d.desativado).map((d) => d.nome)
  return saida
}

/*
 * A linha sem ator vira pendência (utils/pendenciasDublagem.js): os dubladores dela procurados
 * no TMDB como os das outras, para a rotina gravar a pessoa certa quando o ator aparecer.
 * → a lista pronta para gravar (listaFinal)
 */
export async function listaDaPendencia(linhaPrevia, midia, estudioPadrao = null) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  const dubladores = await dubladoresNoTmdb(linhaPrevia.linha, validas)
  return listaFinal({ existentes: [], dubladores, novos: dubladores, origem: linhaPrevia.origem }, estudioPadrao)
}

/*
 * As vozes adicionais da prévia ("Outras vozes"): cada nome vira dublador do mesmo jeito que nas
 * linhas (o do app, o do TMDB confirmado ou pessoa do app), 6 consultas por vez.
 */
export async function vozesDaPrevia(nomes = [], origem = 'ficha') {
  const saida = []
  for (let i = 0; i < nomes.length; i += 6) {
    const lote = await Promise.all(nomes.slice(i, i + 6).map((nome) => dubladorNoTmdb({ nome }, []).catch(() => ({ id: null, nome, foto: null }))))
    saida.push(...lote.filter((d) => !d.desativado).map((d) => ({ id: d.id || null, local: d.local || null, nome: d.nome, foto: d.foto || null, corrigidoDe: d.corrigidoDe || null, origem })))
  }
  return saida
}

/* ------------------------------------------------------------------
 * Escolha automática da página
 * ------------------------------------------------------------------ */
/*
 * Ficha da dublagem direto da wiki (botão "Puxar da wiki" no editor da ficha).
 * Usa a página já ligada à obra (fonte da importação); sem ela, procura com as
 * mesmas regras de segurança da importação automática. Devolve { versoes, pagina } ou null.
 */
export async function buscarFichaNaWiki(midia, fonte, existentesDe) {
  let wikitexto = ''
  // título da página: o salvo na fonte ou o que está no link (".../wiki/Título")
  const tituloDaFonte = fonte?.titulo || tituloDaPaginaWiki(fonte?.url)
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

/*
 * Procura a página da obra e confere se é a certa antes de usar: atores do elenco do TMDB na
 * tabela e, de preferência, título/ano conferindo — e nunca uma página que contradiz os dois
 * (a continuação ou o remake, com elenco em comum). Devolve { pagina, resultado } ou null.
 */
export async function encontrarPaginaAutomatica(midia, existentesDe, personagemDe) {
  const titulos = [...new Set([midia?.titulo, midia?.tituloOriginal, ...(midia?.titulosAlternativos || [])].filter(Boolean))]
  const ano = midia?.ano ? String(midia.ano).slice(0, 4) : null
  const candidatas = []
  const juntar = (lista) => { for (const p of lista) if (!candidatas.some((c) => c.titulo === p.titulo)) candidatas.push(p) }

  // 1. os nomes que a wiki dá quando há obras com o mesmo nome ("Aladdin (2019)"), numa consulta só
  juntar((await paginasQueExistem(titulosProvaveis(titulos, ano, midia?.tipo))).map((titulo) => ({ titulo, url: urlDaPagina(titulo) })))
  const comOAno = (c) => {
    const p = tituloDaPagina(c.titulo)
    return ano && p.ano === ano && avaliarPagina({ titulo: c.titulo }, { titulos }).tituloBate
  }

  // 2. a busca: primeiro com o ano (a versão certa sobe), depois só o título; os outros títulos só
  //    entram se nenhuma tiver o título da obra (os brasileiros antigos por último: a wiki às vezes
  //    usa o nome da época, VHS, TV). Já achou "Título (ano)"? Não precisa buscar.
  if (!candidatas.some(comOAno)) {
    const termos = [...(ano && titulos[0] ? [`${titulos[0]} ${ano}`] : []), ...titulos]
    for (const termo of termos) {
      juntar(await buscarPaginasWiki(termo))
      if (candidatas.some((c) => avaliarPagina({ titulo: c.titulo }, { titulos }).tituloBate)) break
    }
  }

  // título e ano no nome primeiro, depois título igual (a busca às vezes põe a continuação na frente);
  // no máximo 4 leituras. A escolha usa a prova barata (casadosNaPagina); a prévia completa só sai para a escolhida.
  let melhor = null
  for (const candidata of ordenarCandidatas(candidatas, titulos, ano).slice(0, 4)) {
    const pagina = await obterWikitexto(candidata.titulo)
    if (!pagina.wikitexto) continue
    const avaliacao = avaliarPagina({
      titulo: pagina.titulo,
      ...lerInfoboxObra(pagina.wikitexto),
      ...(await casadosNaPagina(pagina.wikitexto, midia)),
    }, { titulos, ano: midia?.ano })
    // regras em utils/correspondenciaWiki.js: elenco + título/ano, e nunca uma continuação ou remake
    if (!avaliacao.confiavel) continue
    if (!melhor || avaliacao.pontos > melhor.pontos) melhor = { pontos: avaliacao.pontos, anoBate: avaliacao.anoBate, pagina }
    if (avaliacao.certeza) break // título e ano conferem: as outras não têm como ganhar
  }
  if (!melhor) return null
  const resultado = await montarLinhas(melhor.pagina.wikitexto, midia, existentesDe, { personagemDe })
  return { pontos: melhor.pontos, anoBate: melhor.anoBate, pagina: fonteDaPagina(melhor.pagina), resultado }
}

// o que a importação automática (e em lote) pode gravar sozinha: regra em utils/correspondenciaWiki.js
export { linhasSeguras }

/*
 * O DubLanet fora do ar (manutenção, lento: o servidor desiste em 25 s): erro com code 'dublanet-fora'.
 * Quem chama grava a wiki e guarda a obra para depois (`faltaDublanet`: services/importacaoEmLote.js e
 * composables/useImportacaoAutomatica.js → a ferramenta "Completar com o DubLanet").
 */
export const erroDublanetFora = (causa) => Object.assign(
  new Error(`o DubLanet não respondeu (${causa?.message || causa || 'sem resposta'})`), { code: 'dublanet-fora', causa },
)

/*
 * A parte que depende do site: os tópicos do título no índice e as fichas deles lidas (pelo servidor).
 * Separada para a importação em lote ler ANTES de gravar a wiki. → { topicos, paraLer, fichas: Map(tid → lido) }
 * Falhou ao ler uma ficha: lança erroDublanetFora.
 */
export async function lerFichasDoDublanet(midia) {
  const [{ carregarIndiceDublanet }, { buscarFichaDublanet }, indice] = await Promise.all([
    import('@/repositorios/indiceDublanet'), import('@/repositorios/dublanet'), import('@/utils/indiceDublanet'),
  ])
  const topicos = indice.topicosDoTitulo(await carregarIndiceDublanet(), {
    titulo: midia?.titulo, tituloOriginal: midia?.tituloOriginal, ano: midia?.data || midia?.ano, tipo: midia?.tipo,
    animacao: indice.ehAnimacao(midia),
  }, 5)
  const paraLer = indice.topicosParaAutomatico(topicos)
  const fichas = new Map()
  // falhou há pouco (services/estadoDublanet.js): não pede ao fórum (nem espera os 25 s de novo a cada título),
  // mas usa as cópias guardadas na borda (o vigia guarda as da fila quando o site volta: functions/vigiaDublanet.js)
  const fora = paraLer.length ? dublanetForaAgora() : null
  if (fora) {
    try {
      for (const topico of paraLer) fichas.set(topico.tid, await buscarFichaDublanet(topico.tid, { soCopia: true }))
      return { topicos, paraLer, fichas, daCopia: true }
    } catch {
      throw erroDublanetFora(`fora do ar desde ${hora(fora.desde)}; tento de novo às ${hora(fora.ate)}`)
    }
  }
  for (const topico of paraLer) {
    try {
      fichas.set(topico.tid, await buscarFichaDublanet(topico.tid))
    } catch (erro) {
      marcarDublanetFora(erro?.message || String(erro))
      throw erroDublanetFora(erro)
    }
  }
  if (paraLer.length) marcarDublanetNoAr()
  return { topicos, paraLer, fichas }
}

/*
 * A 2ª tentativa da importação automática, quando a wiki não tem a dublagem: o tópico do DubLanet
 * pelo índice (utils/indiceDublanet.js), só se for um único e sem versão; lê a ficha (pelo servidor)
 * e casa como no Importar dublagem. → { fonte, topico, resultado, seguras } ou { motivo }
 *   lidas: o que lerFichasDoDublanet já trouxe (a importação em lote lê antes de gravar); sem ele, lê agora
 */
export async function encontrarTopicoAutomatico(midia, existentesDe, personagemDe, lidas = null) {
  const [{ topicos, paraLer, fichas }, indice] = await Promise.all([
    lidas || lerFichasDoDublanet(midia), import('@/utils/indiceDublanet'),
  ])
  if (!paraLer.length) return { motivo: topicos.length ? 'varias-versoes' : 'sem-topico', topicos }
  // cada tópico de mesmo nome é lido; o elenco decide (o que já está cadastrado igual também conta;
  // o ano batendo ganha): utils/indiceDublanet.js → escolherTopicoLido
  const lidos = []
  for (const topico of paraLer) {
    const lido = fichas.get(topico.tid)
    const resultado = await montarLinhas(lido.ficha, midia, existentesDe, { origem: 'dublanet', personagemDe })
    const seguras = indice.linhasSegurasDoTopico(resultado, topico.anoBate, linhasSeguras)
    lidos.push({ fonte: fonteDublanet(topico.tid, lido.titulo || topico.titulo), topico, resultado, seguras })
  }
  const escolha = indice.escolherTopicoLido(lidos)
  if (escolha.lido) return escolha.lido
  if (escolha.motivo === 'varios-topicos') return { motivo: 'varios-topicos', topicos: lidos.filter((l) => indice.linhasQueBatem(l)).map((l) => l.topico) }
  return paraLer.length === 1 ? lidos[0] : { motivo: 'nenhum-bateu', topicos: paraLer }
}
