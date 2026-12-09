/*
 * Rotina semanal (domingo 4h, função reconstruirEstudiosSemanal) e script
 * reconstruir-estudios.js: UMA leitura de dubladores/ e uma de dublagens/ para tudo:
 *   0. índice dos dubladores enxuto (obras sem campo vazio, foto no documento; compactarIndices.js)
 *   1. limpeza dos vínculos soltos no índice reverso (dubladores/{id}.obras sem par em dublagens/)
 *  1b. estúdio de cada versão no índice (quem dubla na 2ª e na 3ª dublagem é dos dois estúdios;
 *      estudiosVersoes.js): acerta as dublagens antigas e as fichas editadas depois
 *  1c. o nome brasileiro do personagem (da ficha: "Ash Ketchum" para o "Satoshi" do TMDB) no índice
 *      do dublador: página da pessoa e busca por personagem (personagensDublados.js)
 *  1d. a foto dos dubladores só do app (complemento pessoas/{mw-…}) nas obras e no índice deles: a
 *      página abre com a foto, sem passar pelas iniciais (fotosNasDublagens.js)
 *   2. resumo de todos os estúdios (estudiosObras/{slug} + partes), com a equipe (direção e tradução)
 *   3. índice da Busca (indices/dubladoresBusca) e cobertura (indices/cobertura)
 *   4. tamanhos dos documentos + resultado da limpeza (indices/saude)
 *   5. faixa "Com a voz de…" da Início (indices/dublagemDestaques, destaques.js)
 *   6. quem dublou cada obra, para a Retrospectiva (indices/vozesDasObras, vozes.js)
 *   7. quem dirigiu e traduziu cada dublagem, para a página da pessoa (indices/creditosFicha, creditosFicha.js)
 *   8. os vínculos com a wiki e os anos da obra e da página, para a Auditoria (indices/vinculosWiki, vinculosWiki.js)
 *   9. as importadas sozinhas antes do campo `revisao` passam a "automatica" (lista "Para conferir"; revisaoDublagem.js)
 *  10. os personagens e quem os dubla, para a busca por personagem (indices/personagens + partes, personagens.js)
 *  11. as obras com mais de uma dublagem, para a página Redublagens (indices/redublagens, redublagens.js)
 *  12. a lista de estúdios num documento (indices/estudios, utils/indiceEstudios.js): a tela /estudios
 *      lê 1 documento em vez da coleção inteira
 *  13. "Voz oficial de": os atores que cada dublador fez na maioria dos títulos, no próprio documento
 *      dele (dubladores/{id}.vozOficial, vozOficial.js) — só onde mudou
 *  (a cópia de segurança saiu daqui: função própria, domingo às 3h30, antes da rotina — copiaSeguranca.js)
 * Sem `gravar`, só calcula e devolve o relatório.
 */
const { reconstruirEstudios, registrarSaude } = require('./vinculos')
const { lerColecaoEmPartes } = require('./lerEmPartes')
const { docsExpandidos, comPartes } = require('./indiceDublador')
const { partesDosDocs, montarIndiceLigacoes, suspeitosDeCasamento } = require('./gerado/dublagem.cjs')
const { gravarIndiceBusca, calcularCobertura, encontrarOrfaos, semOrfaos, limparOrfaos } = require('./indices')
const { montarDestaquesDublagem, gravarDestaquesDublagem } = require('./destaques')
const { montarVozesDasObras, gravarVozesDasObras, resumoDasVozes } = require('./vozes')
const { montarCreditosFicha, gravarCreditosFicha, resumoDosCreditos, equipeDosEstudios } = require('./creditosFicha')
const { montarVinculosWiki, gravarVinculosWiki } = require('./vinculosWiki')
const { semRevisao, marcarAntigasComoAutomaticas } = require('./revisaoDublagem')
const { montarPersonagens, gravarPersonagens, resumoDosPersonagens } = require('./personagens')
const { montarRedublagens, gravarRedublagens } = require('./redublagens')
const { mudancasDaVozOficial, gravarVozOficial } = require('./vozOficial')
const { prepararReparo, gravarReparo, comReparo } = require('./repararIndice')
const { planoDeCompactacao, comCompactacao, gravarCompactacao } = require('./compactarIndices')
const { montarIndiceEstudios } = require('./gerado/dublagem.cjs')
const { correcoesDeEstudios, resumoDasVersoes, listaDePendentes, gravarPendentes, comCorrecoes, gravarCorrecoes } = require('./estudiosVersoes')
const { correcoesDePersonagens, comPersonagens, gravarPersonagens: gravarPersonagensNoIndice } = require('./personagensDublados')
const { lerFotosLocais, correcoesDeFotos, gravarFotos } = require('./fotosNasDublagens')

// trava de segurança: muitas sobras de uma vez indica erro de comparação, não sujeira de verdade
const limiteDeLimpeza = (totalIndice) => Math.max(500, Math.round(totalIndice * 0.01))

async function executarRotina(db, { gravar = false, agora = Date.now() } = {}) {
  // em partes, com os documentos leves (lerEmPartes.js): a leitura de uma vez só passou de 1 GiB
  // em 15/11/2026; uma coleção depois da outra, para não somar os dois picos
  const dubladores = await lerColecaoEmPartes(db, 'dubladores')
  const dublagens = await lerColecaoEmPartes(db, 'dublagens')

  // 0. índice enxuto: regrava uma vez só quem ainda tem obra "gorda" (o resto da rotina já usa a versão enxuta)
  const planoCompacto = planoDeCompactacao(dubladores.docs, agora)
  const compactacao = { pendentes: planoCompacto.length, compactados: 0, falhas: 0 }
  if (gravar && planoCompacto.length) Object.assign(compactacao, await gravarCompactacao(db, planoCompacto))
  // e daqui em diante, as obras na forma de sempre (indiceDublador.js: o que a compactação tirou volta)
  // (e quem tem o índice em partes, com as obras delas juntas: indiceDublador.js → comPartes)
  const docsLidos = docsExpandidos(await comPartes(db, comCompactacao(dubladores.docs, planoCompacto)))
  // quantas partes cada dublador tem (dos documentos já lidos, sem leitura): toda gravação no índice abaixo
  // vai para o documento onde a entrada mora — o principal ou a parte (src/utils/indiceCompacto.js)
  const partesDe = partesDosDocs(docsLidos)
  // e o registro que o app e as funções consultam antes de gravar fica igual aos documentos (dividirIndice.js)
  const registroDePartes = await require('./dividirIndice').conferirRegistroDePartes(db, docsLidos, { gravar, agora })

  // 1. vínculos soltos
  const { orfaos, revisar, faltando, exemplosFaltando, ausentes, totalIndice } = encontrarOrfaos(docsLidos, dublagens.docs)
  const limite = limiteDeLimpeza(totalIndice)
  const podeLimpar = orfaos.length > 0 && orfaos.length <= limite
  const limpeza = {
    orfaos: orfaos.length, revisar: revisar.length, faltando, limite, removidos: 0, pulada: orfaos.length > limite,
    exemplos: orfaos.slice(0, 5).map((o) => `${o.dublador || o.dubladorId} → ${o.titulo || o.chave}`),
    exemplosRevisar: revisar.slice(0, 5).map((o) => `${o.dublador || o.dubladorId} → ${o.titulo || o.chave}`),
    exemplosFaltando,
  }
  let docsDubladores = docsLidos
  if (gravar && podeLimpar) {
    const r = await limparOrfaos(db, orfaos, partesDe)
    limpeza.removidos = orfaos.length
    limpeza.falhas = r.falhas
    docsDubladores = semOrfaos(docsLidos, orfaos) // a reconstrução já usa os dados limpos
  }

  /*
   * 1a. reparo: cria as entradas que faltam e tira as que apontam para o ator errado ("para
   * revisar"), nessa ordem — a obra nunca some da página do dublador (repararIndice.js)
   */
  const reparo = await prepararReparo(db, docsDubladores, { revisar, ausentes }, agora)
  const reparoSeguro = reparo.apagadas <= limite // a mesma trava da limpeza
  reparo.falhas = 0
  if (gravar && reparoSeguro && (reparo.criadas || reparo.apagadas)) reparo.falhas = (await gravarReparo(db, reparo, partesDe)).falhas
  if (reparoSeguro) docsDubladores = comReparo(docsDubladores, reparo.prontas, reparo.apagaveis)
  limpeza.reparo = {
    criadas: reparo.criadas, apagadas: reparo.apagadas, semDados: reparo.semDados, falhas: reparo.falhas, pulado: !reparoSeguro,
    exemplos: reparo.prontas.slice(0, 5).map((p) => `${p.nome || p.dubladorId} → ${p.entrada.titulo || p.chaveIndice} (${p.entrada.atorNome || p.entrada.atorId})`),
  }

  // 1b. estúdio de cada versão (só grava as entradas que mudaram)
  const correcoes = correcoesDeEstudios(docsDubladores, dublagens.docs)
  const versoes = { ...resumoDasVersoes(dublagens.docs), corrigidas: correcoes.length, exemplosCorrigidas: correcoes.slice(0, 5).map((c) => `${c.dubladorId} → ${c.chaveIndice}: ${(c.estudios || [c.estudio]).join(', ')}`), falhas: 0 }
  if (correcoes.length) {
    if (gravar) versoes.falhas = (await gravarCorrecoes(db, correcoes, partesDe)).falhas
    docsDubladores = comCorrecoes(docsDubladores, correcoes) // o resumo dos estúdios já sai certo
  }
  // 1c. o personagem no índice: o nome brasileiro, o papel de quem fez outro personagem do mesmo ator
  // e a foto do personagem (só grava as entradas que mudaram)
  const nomes = correcoesDePersonagens(docsDubladores, dublagens.docs)
  const personagensBr = { trocados: nomes.length, exemplos: nomes.slice(0, 5).map((c) => `${c.dubladorId} → ${c.chaveIndice}: ${c.personagem ?? (c.personagemImagem ? 'foto do personagem' : 'sem foto do personagem')}`), falhas: 0 }
  if (nomes.length) {
    if (gravar) personagensBr.falhas = (await gravarPersonagensNoIndice(db, nomes, partesDe)).falhas
    docsDubladores = comPersonagens(docsDubladores, nomes) // a busca por personagem (10) já sai com eles
  }
  // 1d. a foto dos dubladores só do app nas obras e no índice (só grava o que mudou)
  const fotosLocais = { obras: 0, indices: 0, falhas: 0, leituras: 0 }
  try {
    const { fotos, leituras } = await lerFotosLocais(db, dublagens.docs, docsDubladores)
    fotosLocais.leituras = leituras
    const trocas = correcoesDeFotos(dublagens.docs, docsDubladores, fotos)
    Object.assign(fotosLocais, { obras: trocas.obras.length, indices: trocas.indices.length })
    if (gravar && (trocas.obras.length || trocas.indices.length)) fotosLocais.falhas = (await gravarFotos(db, trocas)).falhas
  } catch (erro) {
    fotosLocais.erro = erro?.message || String(erro) // não segura o resto da rotina
  }
  // a fila do "Completar versões pela wiki" (Admin → Dublagens): obras com voz sem versão marcada
  const pendentes = listaDePendentes(dublagens.docs, docsDubladores)
  versoes.fila = pendentes.obras.length
  versoes.semPagina = pendentes.semPagina
  versoes.trocadas = pendentes.trocadas.length // Auditoria → "Versões trocadas"
  if (gravar) await gravarPendentes(db, pendentes, agora)

  // 2. estúdios
  // (com a equipe de cada um: quem mais dirigiu e traduziu ali, das fichas já lidas)
  const estudios = await reconstruirEstudios(db, { gravar, agora, dubladores: { size: dubladores.size, docs: docsDubladores }, equipe: equipeDosEstudios(dublagens.docs) })

  // 3 e 4. índices
  const cobertura = calcularCobertura(dublagens.docs)
  // 3b. o registro de identidades (utils/ligacoesObra.js; plano claude/plano-registro-de-identidades.md): ETAPA DE
  // SIMULAÇÃO — só calcula o índice com as obras já lidas (0 leituras a mais) e relata; ainda não grava
  // indices/ligacoes. Depois de conferir o relatório no Diagnóstico, o passo 3 do plano liga a gravação.
  const { dados: _dadosLigacoes, ...ligacoes } = montarIndiceLigacoes(dublagens.docs)
  // 3c. a conferência das importações antigas (utils/suspeitosDeCasamento.js): os atores com o nome de um parente de
  // outro personagem ("Mãe do Hae Sung"). Só relata (0 leituras, nada gravado); a confirmação é pelo TMDB
  // (scripts/conferirCasamentos.mjs, com a lista do log).
  const suspeitos = suspeitosDeCasamento(dublagens.docs)
  let busca = null
  if (gravar) {
    busca = await gravarIndiceBusca(db, docsDubladores, agora)
    await db.collection('indices').doc('cobertura').set({ ...cobertura, atualizadoEm: agora })
  }
  const saude = gravar ? await registrarSaude(db, estudios, agora, busca.buscaBytes + 64, limpeza) : null

  // 5. dubladores da semana na Início (com os mesmos documentos: sem leitura a mais)
  const destaques = gravar
    ? await gravarDestaquesDublagem(db, docsDubladores, agora)
    : { dubladores: JSON.parse(montarDestaquesDublagem(docsDubladores, agora).dados).length }

  // 6. quem dublou cada obra (Retrospectiva), também com os mesmos documentos
  const vozes = gravar
    ? await gravarVozesDasObras(db, docsDubladores, agora)
    : resumoDasVozes(montarVozesDasObras(docsDubladores, agora))

  // 7. direção e tradução de cada dublagem (página da pessoa), com as mesmas leituras
  const creditosFicha = gravar
    ? await gravarCreditosFicha(db, dublagens.docs, docsDubladores, agora)
    : resumoDosCreditos(montarCreditosFicha(dublagens.docs, docsDubladores, agora))
  // 8. vínculos com a wiki (Auditoria → "Conferir vínculos"), com as mesmas leituras
  const vinculosWiki = gravar
    ? await gravarVinculosWiki(db, dublagens.docs, docsDubladores, agora)
    : (({ total, cortado }) => ({ total, cortado }))(montarVinculosWiki(dublagens.docs, docsDubladores, agora))
  // 9. revisão: as importadas sozinhas antes do campo entram na lista "Para conferir" (uma vez só)
  const revisao = gravar ? await marcarAntigasComoAutomaticas(db, dublagens.docs, agora) : { marcadas: semRevisao(dublagens.docs).length }
  // 10. personagens → quem dubla (Busca), com os mesmos documentos de dubladores
  const personagens = gravar
    ? await gravarPersonagens(db, docsDubladores, agora)
    : resumoDosPersonagens(montarPersonagens(docsDubladores, agora))
  // 11. obras com mais de uma dublagem (página Redublagens), com os mesmos documentos
  const redublagens = gravar
    ? await gravarRedublagens(db, dublagens.docs, docsDubladores, agora)
    : { total: montarRedublagens(dublagens.docs, docsDubladores, agora).total }
  // 12. a lista de estúdios (indices/estudios): lê estudios/ uma vez, e a cópia aproveita a leitura
  const docsEstudios = (await db.collection('estudios').get()).docs
  // com quantos títulos e vozes cada um tem (o resumo do passo 2 já contou): o "N títulos" de /estudios
  const contagens = Object.fromEntries((estudios.estudios || []).map((e) => [e.slug, { obras: e.obras, vozes: e.vozes }]))
  const indiceEstudios = montarIndiceEstudios(docsEstudios.map((d) => ({ id: d.id, dados: d.data() })), agora, contagens)
  if (gravar) await db.collection('indices').doc('estudios').set(indiceEstudios)
  const listaEstudios = { total: indiceEstudios.total }
  // 13. "Voz oficial de" nos documentos dos dubladores (só onde mudou), com os mesmos documentos
  const vozOficial = gravar
    ? await gravarVozOficial(db, docsDubladores)
    : (({ mudancas, comVozOficial, atores }) => ({ dubladores: comVozOficial, atores, gravados: mudancas.length }))(mudancasDaVozOficial(docsDubladores))
  // 14. por último: divide o índice de quem passou de 1.500 entradas (functions/dividirIndice.js). No FIM, porque
  // os passos acima gravaram com o partesDe do começo; os gatilhos das partes atualizam os estúdios depois
  const { FieldValue } = require('firebase-admin/firestore')
  const divisao = await require('./dividirIndice').dividirOsGrandes(db, docsLidos, { gravar, agora, FieldValue })
  if (gravar && (divisao.divididos.length || divisao.pulados.length)) {
    // aparece no admin com a saúde dos documentos (indices/saude)
    await db.collection('indices').doc('saude').set({ divisao: { ...divisao, em: agora } }, { merge: true })
  }
  return { listaEstudios, compactacao, estudios, limpeza, versoes, cobertura, ligacoes, suspeitos, busca, saude, destaques, vozes, creditosFicha, vinculosWiki, revisao, personagens, personagensBr, fotosLocais, redublagens, vozOficial, orfaos, revisar, registroDePartes, divisao, leituras: dubladores.size + dublagens.size + docsEstudios.length + reparo.leituras + fotosLocais.leituras + 1 + (gravar ? divisao.divididos.length + divisao.pulados.length : 0) }
}

module.exports = { executarRotina, limiteDeLimpeza }
