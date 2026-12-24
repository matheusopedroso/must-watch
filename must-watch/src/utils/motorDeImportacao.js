/*
 * O MOTOR da importação (dez/2026): ler a fonte, casar com o elenco, achar cada dublador e decidir o que
 * entra — o mesmo código no app (services/importarDublagem.js) e no servidor (functions/completarDublanet.js:
 * o "Completar com o DubLanet" automático). Tudo o que é rede ou banco entra por `io`:
 *
 *   io.buscarAtores(nome)       → [{ id, nome, foto }]          pessoas do TMDB com o nome (por popularidade)
 *   io.origemDaPessoa(id)       → { localNascimento, outrosNomes } a pessoa no TMDB (confere se é dublador brasileiro)
 *   io.desativadas()            → { [pessoaId]: true }           cadastros desativados (homônimos, nomes errados)
 *   io.apelidos()               → { [nomeNormalizado]: { id, local, nome, separado } }  correções aprendidas
 *   io.dubladoresDoApp()        → [entradas do índice da Busca]  os dubladores que o app já tem
 *   io.resolverImagens(linhas)  (opcional) as fotos dos personagens da wiki
 *   io.aoAcharNomesLatinos(elenco) (opcional) o app guarda o nome latino achado do elenco
 *
 * Por quê: o servidor precisa decidir EXATAMENTE como o navegador (as mesmas linhas seguras, as mesmas
 * pessoas) — copiar o código faria os dois se separarem com o tempo. Testes em tests/motor-importacao.test.mjs.
 */
import { nomeDaFicha } from '@/utils/personagemDublado'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { mesmoDublador, observacaoJunta, unirTemporadas, listaFinal } from '@/utils/listaImportacao'
import { papelDe } from '@/utils/papelDublador'
import { corrigirNome } from '@/utils/corrigirNome'
import { limparNomeDePessoa, naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { classeDoNome, partesDoNome, personagensDaObra } from '@/utils/classificarNome'
import { semLixoDeModelo } from '@/utils/nomeEstudio'
import { estudioCanonico, lerApelidosEstudios, lerIndiceEstudios } from '@/utils/indiceEstudios'
import { fonteDublanet } from '@/utils/fichaDublanet'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem, lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'
import { destinoDeNomeDesativado, dubladorDoApp, sugestaoDeMesmaPessoa } from '@/utils/dubladorParecido'
import { pessoaDaBusca } from '@/utils/pessoasDaBusca'
import { idDaPendencia } from '@/utils/pendenciasDublagem'
import { atorLocalDaLinha, ehIdDePersonagem, ehIdLocal, ehLinhaSoDePersonagem, idDePersonagem, idLocalDe, personagemDaLinha } from '@/utils/pessoaLocal'
import { elencoDe, lerECasar, numerosTemporadas, totalDeTemporadas } from '@/utils/lerECasar'
import { casarLinha, comoCasou, linhasSeguras, linhasForaDoElencoSeguras, provadaPeloElenco, completarNomesDoElenco as completarNomes } from '@/utils/correspondenciaWiki'
import * as indice from '@/utils/indiceDublanet'

export function criarMotorDeImportacao(io) {
/*
 * O nome atual de cada estúdio (estúdio que mudou de nome ou foi juntado: utils/indiceEstudios.js → apelidos).
 * io.indiceEstudios(): o documento indices/estudios (o app já tem; o lote lê 1 vez por rodada). Sem ele, só limpa.
 */
let estudiosConhecidos = null
async function nomeAtualDoEstudio(nome) {
  if (!semLixoDeModelo(nome)) return null
  estudiosConhecidos ||= Promise.resolve(io.indiceEstudios?.())
    // o documento do índice (servidor) ou { estudios, apelidos } (o app, com a lista já carregada)
    .then((doc) => ({ apelidos: lerApelidosEstudios(doc), nomes: new Map((Array.isArray(doc?.estudios) ? doc.estudios : lerIndiceEstudios(doc)).map((e) => [e.id, e.nome])) }))
    .catch(() => ({ apelidos: {}, nomes: new Map() }))
  const { apelidos, nomes } = await estudiosConhecidos
  return estudioCanonico(nome, apelidos, nomes)
}
const nomesAtuais = async (lista) => (lista?.length ? (await Promise.all(lista.map(nomeAtualDoEstudio))).filter(Boolean) : null)
// nascido fora do Brasil (quando o TMDB informa) = provavelmente um homônimo estrangeiro
const BRASIL = /bra[sz]il|rio de janeiro|s[aã]o paulo|minas gerais|bahia|paran[aá]|pernambuco|cear[aá]|rio grande do sul|santa catarina|goi[aá]s|esp[ií]rito santo|bras[ií]lia|\b(rj|sp|mg|ba|pr|pe|ce|rs|sc|go|es|df)\b/i
async function confirmarDublador(pessoaId) {
  const origem = await io.origemDaPessoa(pessoaId)
  if (!origem?.localNascimento) return true // sem dado: aceita (muitos dubladores não têm)
  return BRASIL.test(origem.localNascimento)
}

/*
 * Os dubladores que o app já tem (a mesma lista da tela de Dubladores, guardada no aparelho por
 * 1 dia: sem leitura a mais). Fora do app (testes, script) volta vazia.
 */
async function dubladoresDoApp() {
  try {
    return (await io.dubladoresDoApp()) || []
  } catch {
    return []
  }
}

async function dubladorNoTmdb({ nome: nomeLido, estudio, estudios, temporadas, observacao, papel, imagem, versoes, divididoDe = null }, validas, { personagens = null, forcar = false } = {}) {
  // o nome limpo antes de tudo (utils/nomeDePessoa.js → limparNomeDePessoa: "Fulano,", "Fulano (ep. 1-2)", "JosÃ©");
  // o que nem assim é nome de pessoa ("1.07", "Locuções") fica de fora, como o nome desativado
  const nome = corrigirNome(limparNomeDePessoa(nomeLido)) // grafias erradas/apelidos → nome certo (src/dados/correcoesDeNomes.js)
  if (naoEhNomeDePessoa(nome)) return { id: null, local: null, nome: nome || String(nomeLido || ''), foto: null, desativado: true, motivoFora: classeDoNome(nome || String(nomeLido || '')).motivo || 'não é nome de pessoa' }
  const alvo = normalizarNome(nome)
  const [desativadas, aprendidos, doApp] = await Promise.all([
    Promise.resolve(io.desativadas()).catch(() => ({})),
    Promise.resolve(io.apelidos()).catch(() => ({})),
    dubladoresDoApp(),
  ])
  let base = null
  let conhecida = false // o TMDB ou o app já conhece (classeDoNome: vence a palavra de papel)
  // 1) você já corrigiu este nome antes: vai direto para a pessoa certa
  //    (à parte: é outra pessoa — não junta com o parecido abaixo e procura no TMDB pelo nome)
  const apelido = aprendidos[alvo]
  const separado = apelido?.separado === true
  if (apelido?.nome && !separado) { base = { id: apelido.id || null, local: apelido.local || null, nome: apelido.nome, foto: null }; conhecida = true }
  // 2) já é dublador no app, com o nome igual ou com uma letra de diferença ("Mauro Rams"):
  //    vai para o que tem mais títulos, em vez de criar uma pessoa nova com o nome errado
  //    (utils/dubladorParecido.js; o TMDB nem é consultado)
  if (!base && !separado) {
    const doAppAchado = dubladorDoApp(nome, doApp, (id) => Boolean(desativadas[String(id)]))
    if (doAppAchado) {
      const p = pessoaDaBusca(doAppAchado)
      base = { id: p.id, local: p.local, nome: p.nome, foto: p.foto }
      conhecida = Boolean(p.id) || Number(doAppAchado.obras) >= 2
    }
  }
  // 3) mesmo nome no TMDB, que não seja homônimo desativado nem nascido fora do Brasil
  const achados = base ? [] : await io.buscarAtores(nome)
  if (!base) {
    for (const p of achados.filter((x) => normalizarNome(x.nome) === alvo && !desativadas[String(x.id)])) {
      if (await confirmarDublador(p.id)) { base = { id: p.id, nome: p.nome, foto: p.foto }; conhecida = true; break }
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
  /*
   * Papel, crédito técnico, personagem da obra ou título ("Taxista", "Locução", "Agumon", "O Gênio da Bola"):
   * fica de fora, com o motivo, a menos que o TMDB ou o app já conheçam a pessoa (utils/classificarNome.js).
   * Uma palavra só, sem cadastro: entra com o selo "confira".
   */
  const classe = classeDoNome(base?.nome || nome, { conhecida: conhecida || Boolean(base?.id), personagens })
  // forcar: o admin tocou em "É pessoa" na prévia (o nome fica aprendido)
  if (!forcar && (classe.classe === 'papel' || classe.classe === 'lixo')) return { id: null, local: null, nome, foto: null, desativado: true, motivoFora: classe.motivo }
  const confira = !forcar && classe.classe === 'duvida'
  base ||= { id: null, nome, foto: null }
  // a prévia mostra quando o nome da wiki era outro ("escrito Mauro Rams na wiki")
  const corrigidoDe = divididoDe || (normalizarNome(base.nome) !== normalizarNome(nomeLido) ? nomeLido : null)
  return { ...base, corrigidoDe, sugestao, confira, estudio: await nomeAtualDoEstudio(estudio), estudios: await nomesAtuais(estudios), temporadas: (temporadas || []).filter((t) => validas.includes(t)), observacao: observacao || null, papel: papel || null, imagem: imagem || null, versoes: versoes || [] }
}



/*
 * Elenco com nome em outro alfabeto (朝倉あき; a wiki escreve "Aki Asakura"): os outros nomes vêm
 * do TMDB (also_known_as), na mesma consulta em cache que confere a origem dos dubladores.
 * Regras em utils/correspondenciaWiki.js.
 */
const completarNomesDoElenco = (linhas, elenco) =>
  completarNomes(linhas, elenco, async (id) => (await io.origemDaPessoa(id))?.outrosNomes)
    // os cartões do elenco passam a mostrar o nome latino sem consultar de novo. Só o nome ACHADO:
    // lista vazia aqui também é consulta que falhou, e gravar '' faria o aparelho nunca mais buscar
    // o app guarda o nome latino achado no aparelho (services/nomesLatinos.js); o servidor não precisa
    .finally(() => io.aoAcharNomesLatinos?.(elenco))

/*
 * Prova barata de que a página é da obra: quantos atores da tabela estão no elenco dela, sem
 * buscar dublador no TMDB (no máximo os outros nomes do elenco em outro alfabeto, acima). Serve
 * para escolher a página (ou a obra) ANTES da prévia completa (montarLinhas procura cada dublador
 * no TMDB — só vale a pena para a escolhida).
 */
async function casadosNaPagina(wikitexto, midia) {
  const lido = interpretarWikitexto(wikitexto, { totalTemporadas: totalDeTemporadas(midia) })
  const elenco = elencoDe(midia)
  await completarNomesDoElenco(lido.linhas, elenco)
  const casamentos = lido.linhas.map((l) => comoCasou(l, elenco).como).filter(Boolean)
  return { casados: casamentos.length, porNome: casamentos.filter((c) => c === 'nome').length, linhas: lido.linhas.length }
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
  const iguais = (await io.buscarAtores(nome)).filter((p) => normalizarNome(p.nome) === alvo)
  if (!iguais.length) return {}
  const p = iguais[0] // a busca do TMDB vem por popularidade: o mais conhecido primeiro
  const ator = { id: p.id, nome: p.nome, foto: p.foto, personagem: linha.personagem || '', foraDoElenco: true }
  return { ator, como: 'nome', jeito: iguais.length > 1 ? 'homonimo' : 'fora-do-elenco', noTmdb: null }
}


/*
 * A linha cujo ator já tem o código do TMDB conhecido por outra fonte (atoresConhecidos: { nome normalizado: tmdbId };
 * o AniList → Wikidata). O nome e a foto vêm do TMDB (origemDaPessoa, 1 consulta em cache). → { ator, como, jeito } ou {}
 */
async function atorConhecido(linha, atoresConhecidos) {
  const id = Number(atoresConhecidos[normalizarNome(String(linha?.original || ''))])
  if (!id) return {}
  const p = await io.origemDaPessoa(id)
  const ator = { id, nome: p?.nome || String(linha.original).trim(), foto: p?.foto || null, personagem: linha.personagem || '', foraDoElenco: true }
  return { ator, como: 'nome', jeito: 'fora-do-elenco', noTmdb: null }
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
 * soPersonagem: a linha que só diz personagem → voz já vem "só o personagem" (personagemAutomatico); false para o
 *   editor, que só grava atores do elenco do TMDB
 */
async function montarLinhas(wikitexto, midia, existentesDe, { escolhas = {}, origem: origemDaFicha = 'ficha', personagemDe = () => null, foraDoElenco = false, soPersonagem = true, atoresConhecidos = null } = {}) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  // ler e casar com o elenco: só regra, a mesma que o corpus de testes confere (utils/lerECasar.js; os
  // nomes latinos do elenco em outro alfabeto vêm do TMDB pelo completarNomesDoElenco daqui)
  const { ehWiki, origem, lido, elenco, casamentos } = await lerECasar(wikitexto, midia, { origem: origemDaFicha, completarNomes: completarNomesDoElenco })
  if (ehWiki && io.resolverImagens) await io.resolverImagens(lido.linhas) // as fotos dos personagens: só o app

  // os personagens da obra: nome de dublador igual a um deles é papel, não pessoa (classificarNome.js)
  const personagens = personagensDaObra(elenco, lido.linhas)
  const linhas = await Promise.all(lido.linhas.map(async (linha, i) => {
    let casou = casamentos[i]
    // não casou, mas o admin já escolheu o ator desta linha antes: vale a escolha (do elenco, ou
    // "só no Must Watch", o ator que o TMDB não tem)
    if (!casou.ator) {
      const lembrada = String(escolhas[idDaPendencia(linha)] ?? '')
      // "só o personagem" antes do "só no Must Watch": o personagem nunca vira ator
      // e a escolha antiga "Só LOCAL" de uma linha que é só personagem (o ator falso mw-tokomon) também
      const escolhido = ehIdDePersonagem(lembrada) || (ehIdLocal(lembrada) && ehLinhaSoDePersonagem(linha)) ? personagemDaLinha(linha)
        : ehIdLocal(lembrada) ? atorLocalDaLinha(linha) : elenco.find((p) => String(p.id) === lembrada)
      if (escolhido) casou = { ator: escolhido, como: 'escolha', jeito: escolhido.soPersonagem ? 'personagem' : 'lembrada', noTmdb: null }
    }
    // nem no elenco nem escolhido: o nome da ficha procurado entre as pessoas do TMDB (o ator que o
    // TMDB não creditou nesta obra). Nome igual → liga a ele; mais de um com o nome → pede conferência
    // a linha que só diz o personagem ("Tokomon: Miriam Ficher") não procura: "Sora" acharia uma pessoa qualquer
    // o ator já CONHECIDO pelo código (o seiyuu do AniList ligado ao TMDB pelo Wikidata: services/anilist.js), antes da
    // busca pelo nome: sem homônimo
    if (!casou.ator && atoresConhecidos && !ehLinhaSoDePersonagem(linha)) casou = await atorConhecido(linha, atoresConhecidos)
    if (!casou.ator && foraDoElenco && !ehLinhaSoDePersonagem(linha)) casou = await atorForaDoElenco(linha)
    // "Só o personagem" automático (22/12/2026): a linha que só diz personagem → voz ("Tokomon: Miriam Ficher") fica no
    // personagem, sem ator. Vale na prévia e nos lotes; o lote só grava quando a página está provada (ano ou atores
    // pelo nome: correspondenciaWiki.js → linhasSeguras, como qualquer linha que não casou pelo nome)
    const automatico = soPersonagem && !casou.ator && ehLinhaSoDePersonagem(linha)
    if (automatico) casou = { ator: personagemDaLinha(linha), como: 'escolha', jeito: 'personagem', noTmdb: null }
    const pronta = await linhaDaPrevia({ id: i, linha, origem, ...casou }, { validas, existentesDe, personagemDe, personagens })
    return automatico ? { ...pronta, personagemAutomatico: true } : pronta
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
  // a ficha com o nome atual de cada estúdio (o que mudou de nome ou foi juntado: utils/indiceEstudios.js)
  for (const v of ficha.versoes) if (v.estudio) v.estudio = await nomeAtualDoEstudio(v.estudio)
  return { linhas, estudios: lido.estudios, adicionais: lido.adicionais, notasAdicionais: lido.notasAdicionais || {}, infobox, ficha: ficha.versoes.length ? ficha : null, porIdentificar, personagens: [...personagens] }
}


/*
 * Uma linha da prévia com o ator já decidido (ou sem ator): os dubladores no TMDB, o que já está
 * cadastrado e a situação. Usada pela montagem acima e pela escolha à mão (escolherAtor).
 */
async function linhaDaPrevia({ id, linha, origem, ator = null, como = null, jeito = null, noTmdb = null }, { validas, existentesDe, personagemDe = () => null, personagens = null }) {
  // sem ator no elenco a prévia não busca os dubladores no TMDB (só ao guardar a pendência)
  const dubladores = ator
    ? await dubladoresNoTmdb(linha, validas, { personagens })
    : unicos(linha.dubladores.map((d) => ({ id: null, nome: corrigirNome(d.nome), foto: null, estudio: d.estudio || null, estudios: d.estudios || null, temporadas: [], observacao: d.observacao || null, papel: d.papel || null, imagem: d.imagem || null, versoes: d.versoes || [] })))
  // o ator agora está no elenco do TMDB, mas uma importação anterior o gravou "só no Must Watch"
  // (mw-nome: o elenco da série vinha cortado): a voz passa para o ator do TMDB e o local sai
  // e o mesmo entre os do app: o ator falso com o nome do personagem (mw-tokomon, de antes do "só o personagem") e o
  // "só o personagem" (mw-personagem-tokomon) que ganhou ator — o id escolhido nunca substitui a si mesmo
  // (a ficha colada "Tokomon: Miriam Ficher" traz o personagem no original)
  const doPersonagem = idDePersonagem(linha.personagem || linha.original)
  const candidatos = !ator ? [] : ehIdLocal(ator.id) && !ehIdDePersonagem(ator.id)
    ? [doPersonagem]
    : [...[linha.original, ator.nome].filter(Boolean).map(idLocalDe), doPersonagem]
  const substitui = [...new Set(candidatos)].filter((id) => id && String(id) !== String(ator?.id) && existentesDe(id).length)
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
function escolherAtor(linhaPrevia, ator, midia, existentesDe, personagemDe) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  // 'local': o ator só do Must Watch (o TMDB não tem no elenco); 'personagem': só o personagem, sem ator
  const escolhido = ator === 'local' ? atorLocalDaLinha(linhaPrevia.linha) : ator === 'personagem' ? personagemDaLinha(linhaPrevia.linha) : ator
  const jeito = ator === 'local' || ator === 'personagem' ? ator : 'manual'
  const casou = escolhido ? { ator: escolhido, como: 'escolha', jeito, noTmdb: null } : {}
  return linhaDaPrevia({ id: linhaPrevia.id, linha: linhaPrevia.linha, origem: linhaPrevia.origem, ...casou }, { validas, existentesDe, personagemDe })
}

/* o elenco da obra para escolher à mão (o principal e o resto, uma vez cada) */
const elencoParaEscolher = (midia) => elencoDe(midia).filter((p, i, todos) => p?.id && todos.findIndex((x) => x.id === p.id) === i)

// duas grafias da mesma pessoa ("Tai Keplmair" e "Tatiane Kelpmair") viram uma só
const unicos = (lidos) => lidos.filter((d, i) => lidos.findIndex((x) => mesmoDublador(x, d)) === i)
/* "A/B", "A e B", "AB" colado: duas pessoas, cada uma com o resto da linha (o nome lido vai no corrigidoDe) */
const dividirNomes = (dubladores = []) => dubladores.flatMap((d) => {
  const partes = partesDoNome(limparNomeDePessoa(d.nome))
  return partes.length ? partes.map((nome) => ({ ...d, nome, divididoDe: d.nome })) : [d]
})

// o que ficou de fora (desativado no app, papel, título…) vai em lidos.desativados: [{ nome, motivo }], para a prévia avisar
async function dubladoresNoTmdb(linha, validas, contexto = {}) {
  const lidos = await Promise.all(dividirNomes(linha.dubladores).map((d) => dubladorNoTmdb(d, validas, contexto)))
  const saida = unicos(lidos.filter((d) => !d.desativado))
  saida.desativados = lidos.filter((d) => d.desativado).map((d) => ({ nome: d.nome, motivo: d.motivoFora || 'desativado no app' }))
  return saida
}


/*
 * A linha sem ator vira pendência (utils/pendenciasDublagem.js): os dubladores dela procurados
 * no TMDB como os das outras, para a rotina gravar a pessoa certa quando o ator aparecer.
 * → a lista pronta para gravar (listaFinal)
 */
async function listaDaPendencia(linhaPrevia, midia, estudioPadrao = null) {
  const validas = midia?.tipo === 'serie' ? numerosTemporadas(midia) : []
  const dubladores = await dubladoresNoTmdb(linhaPrevia.linha, validas)
  return listaFinal({ existentes: [], dubladores, novos: dubladores, origem: linhaPrevia.origem }, estudioPadrao)
}


/*
 * As vozes adicionais da prévia ("Outras vozes"): cada nome vira dublador do mesmo jeito que nas
 * linhas (o do app, o do TMDB confirmado ou pessoa do app), 6 consultas por vez.
 */
// notas: { [nome em minúsculas]: 'ep. 1-2' } (resultado.notasAdicionais): a nota dos episódios vai junto com a voz
async function vozesDaPrevia(nomes = [], origem = 'ficha', notas = {}, { personagens = [] } = {}) {
  const contexto = { personagens: new Set(personagens) }
  const pedidos = dividirNomes(nomes.map((nome) => ({ nome }))).map((d) => ({ ...d, notaDe: d.divididoDe || d.nome }))
  const saida = []
  saida.fora = []
  for (let i = 0; i < pedidos.length; i += 6) {
    const parte = pedidos.slice(i, i + 6)
    const lote = await Promise.all(parte.map((p) => dubladorNoTmdb(p, [], contexto).catch(() => ({ id: null, nome: p.nome, foto: null }))))
    lote.forEach((d, j) => {
      if (d.desativado) { saida.fora.push({ nome: d.nome, motivo: d.motivoFora || 'desativado no app' }); return }
      saida.push({ id: d.id || null, local: d.local || null, nome: d.nome, foto: d.foto || null, corrigidoDe: d.corrigidoDe || null, confira: Boolean(d.confira), origem, nota: notas?.[String(parte[j].notaDe).toLowerCase()] || null })
    })
  }
  return saida
}


// opcoes: as da prévia (escolhas lembradas, soPersonagem, foraDoElenco) para montarLinhas; o lido leva o texto da ficha
async function escolherTopicoDaObra(midia, lidas, existentesDe, personagemDe, opcoes = {}) {
  const { topicos, paraLer, fichas } = lidas
  if (!paraLer.length) return { motivo: topicos.length ? 'varias-versoes' : 'sem-topico', topicos }
  // cada tópico de mesmo nome é lido; o elenco decide (o que já está cadastrado igual também conta;
  // o ano batendo ganha): utils/indiceDublanet.js → escolherTopicoLido
  const lidos = []
  for (const topico of paraLer) {
    const lido = fichas.get(topico.tid)
    const resultado = await montarLinhas(lido.ficha, midia, existentesDe, { ...opcoes, origem: 'dublanet', personagemDe })
    const seguras = indice.linhasSegurasDoTopico(resultado, topico.anoBate, linhasSeguras)
    lidos.push({ fonte: fonteDublanet(topico.tid, lido.titulo || topico.titulo), topico, resultado, seguras, texto: lido.ficha, respostas: lido.respostas || [] })
  }
  const escolha = indice.escolherTopicoLido(lidos)
  if (escolha.lido) return comForaDoElenco(escolha.lido)
  if (escolha.motivo === 'varios-topicos') return { motivo: 'varios-topicos', topicos: lidos.filter((l) => indice.linhasQueBatem(l)).map((l) => l.topico) }
  return paraLer.length === 1 ? comForaDoElenco(lidos[0]) : { motivo: 'nenhum-bateu', topicos: paraLer }

  /*
   * opcoes.foraDoElencoSeguro (o lote do DubLanet, 24/12/2026): com o tópico JÁ escolhido e provado pelo elenco, a
   * ficha é lida de novo procurando no TMDB os atores que não estão no elenco da obra; os seguros
   * (correspondenciaWiki.js → linhasForaDoElencoSeguras) somam às seguras e vão em `foraDoElenco`. A escolha e a prova
   * nunca usam essas linhas (um ator famoso de outra obra faria um tópico errado parecer certo).
   */
  async function comForaDoElenco(lido) {
    if (!opcoes.foraDoElencoSeguro || !lido?.resultado || !provadaPeloElenco(lido.resultado, lido.topico?.anoBate)) return lido
    if (!lido.resultado.linhas?.some((l) => l.situacao === 'sem-ator')) return lido
    const comFora = await montarLinhas(lido.texto, midia, existentesDe, { ...opcoes, origem: 'dublanet', personagemDe, foraDoElenco: true })
    const fora = linhasForaDoElencoSeguras(comFora, lido.resultado, lido.topico?.anoBate, { dubladores: await dubladoresDoApp() })
    return fora.length ? { ...lido, foraDoElenco: fora, seguras: [...(lido.seguras || []), ...fora] } : lido
  }
}

  return {
    dubladorNoTmdb, dubladoresNoTmdb, completarNomesDoElenco, casadosNaPagina, montarLinhas, escolherAtor,
    elencoParaEscolher, listaDaPendencia, vozesDaPrevia, escolherTopicoDaObra,
  }
}
