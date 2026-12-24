/*
 * O "Completar com o DubLanet" no SERVIDOR (dez/2026): quando o DubLanet volta, o vigia (vigiaDublanet.js)
 * completa sozinho as obras da fila "Esperando o DubLanet" — o admin nem sempre está disponível quando o site
 * volta (ele cai muito).
 *
 * A decisão é a MESMA do navegador (services/importacaoEmLote.js → completarObraPeloDublanet): o motor da
 * importação (utils/motorDeImportacao.js), a obra montada pela mesma regra (utils/midiaParaImportacao.js),
 * as mesmas linhas seguras e a mesma gravação dos editores e das pendências (editores.js → gravacoesDoEditor).
 * Daqui só saem as peças do servidor: o TMDB, o cadastro (pela borda quando é aberto) e a ficha do tópico.
 *
 * Orçamento (pedido do admin, 11/12/2026): até 30% da franquia grátis do dia — 15 mil leituras e 6 mil
 * gravações (com o espelho de cada dublador, que o servidor faz depois: utils/franquiaDiaria.js).
 *
 * FASE 2 (esta): só SIMULA — decide e conta o que gravaria; nada é gravado. A fase 3 liga a gravação,
 * primeiro em 1 obra. Testes em tests/completar-dublanet-servidor.test.mjs.
 */
const g = require('./gerado/dublagem.cjs')
const { gravacoesDoEditor } = require('./editores')

const TMDB_API = 'https://api.themoviedb.org/3'
const ORCAMENTO = { leituras: 15000, gravacoes: 6000 } // 30% de 50 mil e de 20 mil

/* a lista de um ator gravada na obra, como o app lê (stores/dublagens.js → listaDe; sem "Por identificar") */
function listaDe(valor) {
  const lista = Array.isArray(valor?.lista)
    ? valor.lista.filter((d) => d?.nome).map((d) => (d.estudio ? { ...d, estudio: g.limparNomeEstudio(d.estudio) } : d))
    : valor?.nome ? [{ id: valor.id || null, nome: valor.nome, foto: valor.foto || null, estudio: null, temporadas: [] }] : []
  return lista.filter((d) => !g.naoEhNomeDePessoa(d.nome))
}

/* as peças do servidor para o motor (a descrição de cada uma em utils/motorDeImportacao.js) */
function ioDoServidor({ tmdb, indiceAberto, lerDoc }) {
  const cache = new Map()
  const umaVez = (chave, f) => (cache.has(chave) ? cache.get(chave) : (cache.set(chave, f().catch(() => null)), cache.get(chave)))
  return {
    async buscarAtores(nome) {
      const d = await umaVez(`busca:${nome}`, () => tmdb('search/person', { query: nome, include_adult: 'false' }))
      // só quem atua (o ator fora do elenco, motor → atorForaDoElenco): o diretor de mesmo nome não é o ator da ficha
      return (d?.results || []).filter((p) => !p.known_for_department || p.known_for_department === 'Acting')
        .map((p) => ({ id: p.id, nome: p.name, foto: p.profile_path || null }))
    },
    async origemDaPessoa(id) {
      const p = await umaVez(`pessoa:${id}`, () => tmdb(`person/${id}`))
      return p ? { nome: p.name || '', foto: p.profile_path || null, localNascimento: p.place_of_birth || null, outrosNomes: p.also_known_as || [] } : null
    },
    // índices abertos: pela borda (cópia de 1 h) antes do Firestore (bordaServidor.js)
    desativadas: () => umaVez('desativadas', async () => (await indiceAberto('pessoasDesativadas'))?.pessoas || {}),
    apelidos: () => umaVez('apelidos', async () => (await lerDoc('indices/apelidosDublagem'))?.pessoas || {}),
    // o índice de estúdios: os apelidos (estúdio que mudou de nome ou foi juntado), 1 leitura por rodada
    indiceEstudios: () => umaVez('estudios', () => lerDoc('indices/estudios')),
    dubladoresDoApp: () => umaVez('busca', async () => {
      const principal = await indiceAberto(g.idParteBusca(0))
      const total = Math.max(1, Number(principal?.partes) || 1)
      const extras = await Promise.all(Array.from({ length: total - 1 }, (_, i) => indiceAberto(g.idParteBusca(i + 1))))
      return [principal, ...extras].flatMap((d) => g.lerIndiceBusca(d))
    }),
  }
}

/*
 * Uma obra da fila: a mesma decisão do navegador, e o que gravaria (sem gravar).
 *   ctx: { motor, midiaDaObra(chave), topicosDaObra(midia) → { topicos, paraLer }, lerFicha(tid) → { ficha, titulo },
 *          naoMesmaPessoa: { par: true }, agora }
 *   item: { chave, dados } (o documento de dublagens/{obra})
 * → { chave, titulo, status, vozes, divergencias, caminhos, sairDaFila }
 *   status: 'ja-conferida' | 'completa' | 'sem-dublanet' | 'completado'
 * O fórum fora do ar lança o erro com code 'dublanet-fora' (a rodada para; a obra fica na fila).
 *
 * VERSÃO (opcoes.topico, 15/12/2026): um tópico de versão da obra ("- 2ª Dublagem"), sem escolher entre tópicos. A obra
 * pode já ter vozes (de outra dublagem): o ator com voz também entra (utils/loteDublanet.js → linhasSegurasDaVersao),
 * a ficha do tópico SEMPRE soma à gravada (a versão nova, com o estúdio) e cada voz fica ligada a ela. Sem as
 * divergências (outro dublador é o esperado) e sem o "já conferida"/"completa". Sem estúdio na ficha, não grava.
 *   opcoes.midia: a obra já buscada (as versões da mesma obra não buscam de novo)
 *
 * COMPLETAR TUDO (opcoes.completarTudo, 18/12/2026: "Importar de todas as fontes" no título, o admin pede): completa,
 * nunca troca. Lê o tópico mesmo com a obra "completa" ou "já conferida"; só entra quem ainda não tem voz (as linhas
 * seguras são as 'novo') e as vozes adicionais que faltam — essas, sem nenhum ator novo, só com a página provada
 * pelos nomes (3+ atores do elenco batendo: utils/correspondenciaWiki.js → paginaProvadaPeloNome). A gravação confere
 * a base (paraGravar.base = alteradaEm): a obra que mudou depois do plano não é gravada (gravarPlano → completar).
 */
async function planoDaObra(ctx, { chave, dados = {} }, { topico = null, midia: midiaPronta = null, completarTudo = false } = {}) {
  const naFila = dados.faltaDublanet === true
  const saida = (r) => ({ chave, vozes: 0, divergencias: 0, caminhos: [], ...r, sairDaFila: naFila })
  if (topico) return planoDaVersao(ctx, { chave, dados }, topico, midiaPronta || await ctx.midiaDaObra(chave), saida)
  if (!completarTudo && Number(dados.dublanetConferido)) return saida({ status: 'ja-conferida', titulo: '' })

  const midia = await ctx.midiaDaObra(chave)
  const existentesDe = (atorId) => listaDe(dados.atores?.[String(atorId)])
  const personagemDe = (atorId) => {
    const nome = dados.atores?.[String(atorId)]?.personagem
    return typeof nome === 'string' && nome.trim() ? nome.trim() : null
  }
  const comVoz = (atorId) => existentesDe(atorId).length > 0
  if (!completarTudo && !g.completudeDaDublagem(midia.elenco || [], comVoz).faltam.length) return saida({ status: 'completa', titulo: midia.titulo })

  // os tópicos e as fichas (o fórum devagar: lerFicha espera entre os pedidos que vão a ele)
  const { topicos, paraLer } = await ctx.topicosDaObra(midia)
  const fichas = new Map()
  for (const topico of paraLer) {
    try {
      fichas.set(topico.tid, await ctx.lerFicha(topico.tid))
    } catch (erro) {
      throw Object.assign(new Error(`o DubLanet não respondeu (${erro?.message || erro})`), { code: 'dublanet-fora' })
    }
  }
  const r = await ctx.motor.escolherTopicoDaObra(midia, { topicos, paraLer, fichas }, existentesDe, personagemDe, { foraDoElencoSeguro: true })
  if (!r?.resultado) return saida({ status: 'sem-dublanet', titulo: midia.titulo, motivo: r?.motivo || null })

  // as divergências (outro dublador para quem já tem voz): vão para a obra e para a Auditoria, como no navegador
  const divergencias = g.divergenciasDoTopico(r.resultado, ctx.naoMesmaPessoa || {}, r.topico?.anoBate)
  const caminhosDivergencia = divergencias.length ? [`dublagens/${chave}`, `auditoriaDublagem/obra:${chave}:dublanet`] : []
  const semNada = () => saida({ status: 'sem-dublanet', titulo: midia.titulo, divergencias: divergencias.length, caminhos: caminhosDivergencia, url: r.fonte?.url || null })
  // sem voz do elenco segura, as vozes adicionais só entram no "completar tudo" com a página provada pelos nomes
  const soAsVozes = !r.seguras?.length
  if (soAsVozes && !(completarTudo && g.paginaProvadaPeloNome(r.resultado))) return semNada()

  const padrao = r.resultado.estudios.length === 1 ? r.resultado.estudios[0] : null
  const nova = !Object.values(dados.atores || {}).some((v) => listaDe(v).length)
  const fichaAtual = dados.ficha && typeof dados.ficha === 'object' ? g.normalizarFicha(dados.ficha) : null
  // as vozes adicionais seguras da mesma ficha (utils/loteDublanet.js → vozesSegurasDoLote), somadas às da obra
  const vozes = await g.vozesSegurasDoLote(r.resultado.adicionais, ctx.motor.dubladorNoTmdb, { atuais: dados.vozesAdicionais, notas: r.resultado.notasAdicionais })
  if (soAsVozes && !vozes.length) return semNada()
  const { entradas, ficha, vozesAdicionais } = g.entradasDaImportacao(r.seguras || [], padrao, nova ? r.resultado.ficha : null, fichaAtual, { vozes, vozesAtuais: dados.vozesAdicionais || [] })
  // como o store do navegador (stores/dublagens.js → definirLote): o nome brasileiro já gravado e o "antes" de cada ator
  const completas = entradas.filter((e) => e.ator?.id).map((e) => {
    const personagemBr = e.ator.personagemBr || personagemDe(e.ator.id)
    return { ...e, ator: personagemBr ? { ...e.ator, personagemBr } : e.ator, anteriores: existentesDe(e.ator.id) }
  })
  const daNova = nova && r.fonte?.url ? { fonte: r.fonte, autoImport: { status: 'importado', pagina: r.fonte.url }, ficha } : {}
  const mais = { revisao: 'automatica', ...(daNova.autoImport ? { autoImport: daNova.autoImport } : {}), ...(naFila ? { faltaDublanet: false } : {}) }
  const conferido = { entradas: completas, ficha: daNova.ficha || null, fonte: daNova.fonte || null, ...(vozes.length ? { vozesAdicionais } : {}) }
  const obra = { tipo: midia.tipo, id: midia.id, titulo: midia.titulo, poster: midia.poster || null, ano: midia.ano }
  const gravacoes = gravacoesDoEditor(chave, conferido, obra, dados, new Set(), null, ctx.agora, mais)
  const estudiosNovos = g.estudiosUsados(r.seguras || [], padrao).filter((n) => !ctx.estudioExiste?.(n))
  return {
    chave, titulo: midia.titulo, status: 'completado', vozes: (r.seguras || []).length, adicionais: vozes.length, divergencias: divergencias.length,
    url: r.fonte?.url || null, sairDaFila: false, // a gravação já tira da fila (faltaDublanet: false)
    caminhos: [...new Set([...gravacoes.map(([c]) => c), ...caminhosDivergencia, ...estudiosNovos.map((n) => `estudios/${g.slugEstudio(n)}`)])],
    // o que gravar de verdade (functions/loteDublanet.js → gravarPlano): a simulação só usa os caminhos
    paraGravar: { conferido, obra, mais, estudiosNovos, ...(completarTudo ? { base: Number(dados.alteradaEm) || 0 } : {}) },
  }
}

/* a versão de planoDaObra (acima): um tópico só, a ficha dele sempre somada */
async function planoDaVersao(ctx, { chave, dados }, topico, midia, saida) {
  const existentesDe = (atorId) => listaDe(dados.atores?.[String(atorId)])
  const personagemDe = (atorId) => {
    const nome = dados.atores?.[String(atorId)]?.personagem
    return typeof nome === 'string' && nome.trim() ? nome.trim() : null
  }
  let lido
  try {
    lido = await ctx.lerFicha(topico.tid)
  } catch (erro) {
    throw Object.assign(new Error(`o DubLanet não respondeu (${erro?.message || erro})`), { code: 'dublanet-fora' })
  }
  const r = await ctx.motor.escolherTopicoDaObra(midia, { topicos: [topico], paraLer: [topico], fichas: new Map([[topico.tid, lido]]) }, existentesDe, personagemDe, { foraDoElencoSeguro: true })
  if (!r?.resultado) return saida({ status: 'sem-dublanet', titulo: midia.titulo, motivo: r?.motivo || null })
  const padrao = r.resultado.estudios.length === 1 ? r.resultado.estudios[0] : null
  let fichaVinda = g.normalizarFicha(r.resultado.ficha)
  if (!fichaVinda.versoes.length && padrao) fichaVinda = { versoes: [{ estudio: padrao }] }
  // sem estúdio a versão não se distingue das gravadas: as vozes iriam para a dublagem errada
  if (!fichaVinda.versoes.some((v) => v.estudio) && !padrao) return saida({ status: 'sem-dublanet', titulo: midia.titulo, motivo: 'versão sem estúdio na ficha', url: r.fonte?.url || null })
  const nova = !Object.values(dados.atores || {}).some((v) => listaDe(v).length)
  const fichaAtual = dados.ficha && typeof dados.ficha === 'object' ? g.normalizarFicha(dados.ficha) : null
  // a versão gravada que o tópico é (pelo estúdio ou pelas mesmas vozes) e, nela, sem as divergências (utils/versoesDoDublanet.js)
  const alvo = g.versaoAlvoNaObra(r.resultado.linhas, fichaAtual, fichaVinda)
  fichaVinda = alvo.ficha
  const seguras = g.semDivergenciasNaVersao([...g.linhasSegurasDaVersao(r.resultado, r.topico?.anoBate), ...(r.foraDoElenco || [])], alvo.alvo, fichaAtual)
  const vozes = g.vozesDaVersao(seguras)
  // as vozes adicionais que faltam também contam como novidade (18/12/2026): a versão sem voz nova do elenco ainda
  // completa a obra com elas — as linhas seguras (mesmo as 'igual') provam que o tópico é desta obra
  const vozesExtras = seguras.length ? await g.vozesSegurasDoLote(r.resultado.adicionais, ctx.motor.dubladorNoTmdb, { atuais: dados.vozesAdicionais, notas: r.resultado.notasAdicionais }) : []
  if (!vozes && !vozesExtras.length) {
    // o porquê, para a simulação e o aviso: quantas linhas, quantas seguras, quantas vozes adicionais na ficha
    const linhas = r.resultado.linhas || []
    const detalhe = `${linhas.length} linhas, ${linhas.filter((l) => l.como === 'nome').length} pelo nome, ${seguras.length} seguras, ${(r.resultado.adicionais || []).length} vozes adicionais na ficha`
    return saida({ status: 'sem-dublanet', titulo: midia.titulo, motivo: `nada novo nesta versão (${detalhe})`, url: r.fonte?.url || null })
  }
  const { entradas, ficha, vozesAdicionais } = g.entradasDaImportacao(seguras, padrao, fichaVinda, fichaAtual, { vozes: vozesExtras, vozesAtuais: dados.vozesAdicionais || [] })
  const completas = entradas.filter((e) => e.ator?.id).map((e) => {
    const personagemBr = e.ator.personagemBr || personagemDe(e.ator.id)
    return { ...e, ator: personagemBr ? { ...e.ator, personagemBr } : e.ator, anteriores: existentesDe(e.ator.id) }
  })
  const fonte = nova && r.fonte?.url ? r.fonte : null
  const mais = { revisao: 'automatica', ...(fonte ? { autoImport: { status: 'importado', pagina: r.fonte.url } } : {}), ...(dados.faltaDublanet === true ? { faltaDublanet: false } : {}) }
  const conferido = { entradas: completas, ficha, fonte, ...(vozesExtras.length ? { vozesAdicionais } : {}) }
  const obra = { tipo: midia.tipo, id: midia.id, titulo: midia.titulo, poster: midia.poster || null, ano: midia.ano }
  const gravacoes = gravacoesDoEditor(chave, conferido, obra, dados, new Set(), null, ctx.agora, mais)
  const estudiosNovos = g.estudiosUsados(seguras, padrao).filter((n) => !ctx.estudioExiste?.(n))
  return {
    chave, titulo: midia.titulo, status: 'completado', vozes, adicionais: vozesExtras.length, divergencias: 0, url: r.fonte?.url || null, sairDaFila: false,
    caminhos: [...new Set([...gravacoes.map(([c]) => c), ...estudiosNovos.map((n) => `estudios/${g.slugEstudio(n)}`)])],
    // base: a obra como estava no plano (gravarPlano com versao: não grava se ela mudou nesse meio tempo)
    paraGravar: { conferido, obra, mais, estudiosNovos, base: Number(dados.alteradaEm) || 0 },
  }
}

/*
 * A rodada em SIMULAÇÃO: as obras da fila, uma por uma, até o orçamento da rodada ou o fórum cair.
 *   fila: [{ chave, dados }] (a leitura já foi feita: 1 por obra)
 * → { obras, porStatus, gravacoes, custo, vozes, divergencias, parou, exemplos }
 */
// pularSemFicha: a simulação manual com o DubLanet fora segue com as obras que têm a ficha guardada na borda
async function simularRodada(ctx, fila, { maximoCusto = ORCAMENTO.gravacoes, pularSemFicha = false } = {}) {
  const porStatus = {}
  let custo = 0
  let gravacoes = 0
  let vozes = 0
  let divergencias = 0
  let parou = null
  const exemplos = []
  let obras = 0
  for (const item of fila) {
    let p
    try {
      p = await planoDaObra(ctx, item)
    } catch (erro) {
      if (erro?.code === 'dublanet-fora' && pularSemFicha) { porStatus['sem-ficha-guardada'] = (porStatus['sem-ficha-guardada'] || 0) + 1; continue }
      if (erro?.code === 'dublanet-fora') { parou = 'dublanet-fora'; break }
      porStatus.erro = (porStatus.erro || 0) + 1
      exemplos.push(`${item.chave}: erro (${erro?.message || erro})`)
      continue
    }
    const caminhos = [...p.caminhos, ...(p.sairDaFila ? [`dublagens/${p.chave}`] : [])]
    const c = g.custoDasGravacoes(caminhos)
    if (custo + c > maximoCusto) { parou = 'orcamento'; break }
    obras++
    custo += c
    gravacoes += caminhos.length
    vozes += p.vozes
    divergencias += p.divergencias
    porStatus[p.status] = (porStatus[p.status] || 0) + 1
    if (exemplos.length < 12) exemplos.push(`${p.titulo || p.chave}: ${p.status}${p.vozes ? ` (${p.vozes} vozes)` : ''}${p.divergencias ? ` · ${p.divergencias} divergências` : ''}`)
  }
  return { obras, porStatus, gravacoes, custo, vozes, divergencias, parou, exemplos }
}

/* as peças de verdade (TMDB, borda, índice do DubLanet, ficha) → o ctx de planoDaObra */
// soCopia: só as fichas guardadas na borda (não incomoda o fórum: a simulação manual)
function contextoDoServidor(db, { chaveTmdb, buscar = (...a) => fetch(...a), agora = Date.now(), dormir, pausa = 6000, soCopia = false }) {
  const { criarLeitor } = require('./bordaServidor')
  const leitor = criarLeitor(db, { buscar })
  const tmdb = async (caminho, params = {}) => {
    const url = new URL(`${TMDB_API}/${caminho}`)
    url.searchParams.set('api_key', chaveTmdb)
    url.searchParams.set('language', 'pt-BR')
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
    const r = await buscar(url, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error(`TMDB ${r.status}`)
    return r.json()
  }
  const lerDoc = async (caminho) => (await db.doc(caminho).get()).data() || null
  const motor = g.criarMotorDeImportacao(ioDoServidor({ tmdb, indiceAberto: (id) => leitor.indice(id), lerDoc }))
  let indice = null
  const { lerIndiceDublanet } = require('./vigiaDublanet')
  const { lerFichaComOrigem } = require('./dublanet')
  return {
    motor,
    agora,
    async midiaDaObra(chave) {
      const [tipo, id] = chave.split(':')
      const serie = tipo === 'serie'
      const d = await tmdb(`${serie ? 'tv' : 'movie'}/${id}`, { append_to_response: serie ? 'credits,aggregate_credits' : 'credits' })
      return { ...g.midiaParaImportacao(d, tipo), poster: d.poster_path || null }
    },
    async topicosDaObra(midia) {
      indice ||= await lerIndiceDublanet(db)
      const topicos = g.topicosDoTitulo(indice, { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.data || midia.ano, tipo: midia.tipo, animacao: g.ehAnimacao(midia) }, 5)
      return { topicos, paraLer: g.topicosParaAutomatico(topicos) }
    },
    // as versões da obra (os tópicos com e sem versão, os de corte fora, na ordem): utils/loteDublanet.js
    async topicosDasVersoes(midia) {
      indice ||= await lerIndiceDublanet(db)
      return g.topicosDaVersaoParaImportar(g.topicosDoTitulo(indice, { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.data || midia.ano, tipo: midia.tipo, animacao: g.ehAnimacao(midia) }, g.TOPICOS_DA_OBRA_COM_VERSOES))
    },
    async lerFicha(tid) {
      const { ficha, daCopia } = await lerFichaComOrigem(tid, soCopia ? { soCopia: true } : {})
      if (!ficha?.ficha) throw new Error('tópico sem ficha')
      if (!daCopia && dormir) await dormir(pausa) // devagar: só o que foi ao fórum espera
      return ficha
    },
    naoMesmaPessoa: {},
  }
}

module.exports = { planoDaObra, simularRodada, contextoDoServidor, ioDoServidor, listaDe, ORCAMENTO }
