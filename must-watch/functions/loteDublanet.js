/*
 * Lote do DubLanet no SERVIDOR (dez/2026, fase 1 = SIMULAÇÃO): as obras com ficha na Dublapédia que ainda não
 * existem no Must Watch. A regra (o tópico → a obra do TMDB, o funil, a projeção) é utils/loteDublanet.js; aqui
 * ficam as peças do servidor: as buscas no TMDB e a amostra que passa pela importação de verdade (a mesma do
 * Completar: completarDublanet.js → planoDaObra), sem gravar nada.
 *
 *   resolverTopicos(entradas, { tmdbBusca, indice, concorrencia, aoAndar }) → [{ busca, balde, obra?, outras? }]
 *     indice: o índice inteiro (a volta olha todos os tópicos de mesmo nome, mesmo simulando só uma fatia)
 *     tmdbBusca(tipo, consulta, ano) → resultados do search/movie|tv (o tipo do app: 'filme' | 'serie')
 *   amostraDoLote(ctx, faltam, { max, lerObra }) → [{ chave, titulo, status, vozes, custo, tid, url }]
 *     ctx: completarDublanet.contextoDoServidor · lerObra(chave) → dados de dublagens/{chave} ou null
 *
 *   gravarPlano(db, FieldValue, plano, { partesDe?, agora }) → { gravadas, motivo? }  (fase 2: grava UMA obra nova)
 *   travaDeCusto(db, { limiteMes }) → null (pode) ou o motivo de não gravar
 *
 * Usado por scripts/simularLoteDublanet.cjs (workflow "Simular o Lote do DubLanet") e scripts/loteDublanet.cjs
 * (workflow "Lote do DubLanet": importa as obras pedidas, uma por uma).
 */
const g = require('./gerado/dublagem.cjs')
const { planoDaObra, listaDe } = require('./completarDublanet')
const { gravacoesDoEditor } = require('./editores')

// obra nova: o gatilho dos estúdios (espelharVinculos → estudiosObras) grava o resumo de cada estúdio usado;
// a conta de custoDasGravacoes não vê isso (é um gatilho), então a simulação soma esta margem por obra nova
const EXTRA_OBRA_NOVA = 2

/* até `n` tarefas ao mesmo tempo, na ordem */
async function emParalelo(itens, n, f) {
  const saida = new Array(itens.length)
  let proximo = 0
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++
      saida[i] = await f(itens[i], i)
    }
  }))
  return saida
}

/*
 * versoes: true → os tópicos de VERSÃO também vão ao TMDB, pela volta da versão (utils/loteDublanet.js →
 * decidirTopicoDeVersao): scripts/simularVersoesDublanet.cjs. Sem ela, o tópico de versão sai sem busca.
 */
async function resolverTopicos(entradas, { tmdbBusca, indice = entradas, concorrencia = 8, aoAndar = () => {}, versoes = false } = {}) {
  const rapido = g.indicePorNome(indice) // uma vez: a volta de cada candidato só olha os tópicos de mesmo nome
  const volta = versoes ? g.daAVoltaDaVersao : g.daAVolta
  const decidir = versoes ? g.decidirTopicoDeVersao : g.decidirTopico
  let feitos = 0
  return emParalelo(entradas, concorrencia, async (entrada) => {
    const busca = g.buscaDoTopico(entrada)
    let candidatos = []
    if (!busca.versao || versoes) {
      const pedidos = busca.tipos.flatMap((tipo) => busca.consultas.map((consulta) => ({ tipo, consulta })))
      for (const { tipo, consulta } of pedidos) {
        const resultados = await tmdbBusca(tipo, consulta, busca.ano).catch(() => [])
        candidatos.push(...resultados.slice(0, g.CANDIDATOS_POR_BUSCA).map((r) => g.midiaDoResultado(r, tipo)))
        // já achou quem dá a volta pelo nome principal: as outras buscas só trariam o mesmo
        if (candidatos.some((c) => volta(rapido, c, busca.tid))) break
      }
    }
    const decisao = { busca, ...decidir(rapido, busca, candidatos) }
    aoAndar(++feitos)
    return decisao
  })
}

// o fórum lento (mais de 25 s numa ficha) não é o fórum fora: pula a obra e segue; só para depois de FALHAS_SEGUIDAS
const FALHAS_SEGUIDAS = 3
async function amostraDoLote(ctx, faltam, { max = 30, lerObra = async () => null } = {}) {
  const saida = []
  let seguidas = 0
  for (const f of faltam) {
    if (saida.filter((a) => a.status !== 'dublanet-fora').length >= max) break
    const dados = (await lerObra(f.chave)) || {}
    let p
    try {
      p = await planoDaObra(ctx, { chave: f.chave, dados })
      seguidas = 0
    } catch (erro) {
      if (erro?.code === 'dublanet-fora') {
        saida.push({ ...f, status: 'dublanet-fora', vozes: 0, custo: 0 })
        if (++seguidas >= FALHAS_SEGUIDAS) break
        continue
      }
      seguidas = 0 // outro erro (o TMDB, por exemplo): o fórum respondeu ou nem foi chamado
      saida.push({ ...f, status: 'erro', erro: String(erro?.message || erro).slice(0, 120), vozes: 0, custo: 0 })
      continue
    }
    // obra nova sem elenco no TMDB: a completude não tem o que medir e diria "completa"
    const status = p.status === 'completa' && !Object.keys(dados.atores || {}).length ? 'sem-elenco' : p.status
    const custo = status === 'completado' ? g.custoDasGravacoes(p.caminhos) + EXTRA_OBRA_NOVA : 0
    saida.push({ ...f, status, vozes: p.vozes || 0, custo, url: p.url || null, motivo: p.motivo || null })
  }
  return saida
}

/*
 * Grava UMA obra nova do lote, pelo mesmo caminho do editor e das pendências (editores.js → gravacoesDoEditor):
 * quem já existe (dubladores/, atoresDublados/) não é renomeado, os estúdios novos são criados e a obra entra
 * como "automatica" em Para conferir. Sem transação: uma série grande passa das 500 gravações que uma transação
 * aceita. Por isso vai em lotes, com dublagens/{obra} por ÚLTIMO — se cair no meio, a obra não aparece pela
 * metade, e as pessoas já gravadas são regravadas iguais na próxima vez (merge).
 *   plano: o de planoDaObra com status 'completado' (traz paraGravar)
 */
const POR_LOTE = 400
// partesDe(id): quantas partes o índice de cada dublador tem (indiceDublador.js); sem ela, lê o registro (1 leitura) —
// o Admin SDK passa por cima das regras, então quem grava no servidor SEMPRE consulta
async function gravarPlano(db, FieldValue, plano, { partesDe = null, agora = Date.now(), criadoPor = 'lote-dublanet' } = {}) {
  if (plano?.status !== 'completado' || !plano.paraGravar) return { gravadas: 0, motivo: 'nada para gravar' }
  partesDe ||= await require('./indiceDublador').lerRegistroDePartes(db)
  const { conferido, obra, mais, estudiosNovos = [] } = plano.paraGravar
  const chave = plano.chave
  const snapObra = await db.doc(`dublagens/${chave}`).get()
  const atual = snapObra.exists ? snapObra.data() : null
  // alguém importou esta obra depois do plano: o lote não grava por cima (ele só cuida de obra nova)
  if (Object.values(atual?.atores || {}).some((v) => listaDe(v).length)) return { gravadas: 0, motivo: 'a obra já tem vozes' }

  const apagar = FieldValue.delete()
  const previa = gravacoesDoEditor(chave, conferido, obra, atual, new Set(), apagar, agora, mais)
  const refsPessoas = previa.map(([c]) => c).filter((c) => c.startsWith('dubladores/') || c.startsWith('atoresDublados/')).map((c) => db.doc(c))
  const refsEstudios = estudiosNovos.map((n) => [n, db.doc(`estudios/${g.slugEstudio(n)}`)]).filter(([, r]) => r.id)
  const todas = [...refsPessoas, ...refsEstudios.map(([, r]) => r)]
  const existentes = new Set()
  for (let i = 0; i < todas.length; i += 100) {
    for (const s of await db.getAll(...todas.slice(i, i + 100))) if (s.exists) existentes.add(s.ref.path)
  }

  const gravacoes = g.rotearGravacoesDoDublador(gravacoesDoEditor(chave, conferido, obra, atual, existentes, apagar, agora, mais), partesDe)
  const daObra = gravacoes.filter(([c]) => c === `dublagens/${chave}`)
  const ordem = [
    ...refsEstudios.filter(([, r]) => !existentes.has(r.path)).map(([nome, r]) => [r.path, { nome, criadoEm: agora, criadoPor }]),
    ...gravacoes.filter(([c]) => c !== `dublagens/${chave}`),
    ...daObra,
  ]
  for (let i = 0; i < ordem.length; i += POR_LOTE) {
    const batch = db.batch()
    for (const [caminho, valor, opcoes] of ordem.slice(i, i + POR_LOTE)) {
      if (opcoes?.substituirFicha && atual) {
        // como o editor: a ficha troca a anterior inteira e os atores vão por caminho (atores.6384)
        const campos = { ficha: valor.ficha }
        for (const [id, entrada] of Object.entries(valor.atores || {})) campos[`atores.${id}`] = entrada
        if (valor.fonte) campos.fonte = valor.fonte
        batch.update(db.doc(caminho), campos)
      } else {
        batch.set(db.doc(caminho), valor, { merge: true })
      }
    }
    await batch.commit()
  }
  return { gravadas: ordem.length }
}

/*
 * As travas de custo (12/2026: a conta do mês nunca chega perto dos R$ 173 de nov/2026; teto da conta: R$ 40):
 *   o freio ligado, ou o gasto do mês (o último aviso do orçamento, admin/freio) a partir de limiteMes → não grava.
 * → null (pode gravar) ou o motivo (texto)
 */
const LIMITE_MES_DO_LOTE = 30 // R$: a R$ 10 do teto de R$ 40, o lote para (o resto do app segue)
async function travaDeCusto(db, { limiteMes = LIMITE_MES_DO_LOTE } = {}) {
  const freio = (await db.doc('admin/freio').get()).data() || {}
  if (freio.ativo) return `o freio de custo está ligado (${freio.motivo || 'sem motivo'})`
  const u = freio.ultimo || {}
  // o aviso do orçamento deste mês (o começo da conta: "2026-12-01T08:00:00Z"; ano e mês, não só o mês)
  if (!u.inicio || String(u.inicio).slice(0, 7) !== new Date().toISOString().slice(0, 7)) return null
  // o teto é em reais: com a conta em outra moeda, a comparação não vale (melhor parar e conferir)
  if (u.moeda && u.moeda !== 'BRL') return `a conta está em ${u.moeda}, não em reais: confira o limite do lote`
  const custo = Number(u.custo)
  if (custo >= limiteMes) return `a conta do mês chegou a R$ ${custo.toFixed(2)} (o lote para em R$ ${limiteMes})`
  return null
}

/*
 * O aviso no celular depois de uma rodada automática que importou alguma obra (o mesmo tipo "dublanet"
 * dos avisos do fórum: quem desligou um, desligou o outro). Sem obra importada, sem aviso.
 * A tag é sempre a mesma: a rodada seguinte troca a notificação na bandeja em vez de empilhar.
 *   importadas: [{ titulo, vozes }] → { titulo, corpo, link, tag } | null
 */
function mensagemDaRodada(importadas = [], { naFila = 0 } = {}) {
  if (!importadas.length) return null
  const n = importadas.length
  const vozes = importadas.reduce((s, f) => s + (Number(f.vozes) || 0), 0)
  const nomes = importadas.map((f) => String(f.titulo || '').trim()).filter(Boolean)
  const lista = nomes.length > 3 ? `${nomes.slice(0, 2).join(', ')} e mais ${n - 2}` : nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] || ''
  const milhar = (x) => Number(x).toLocaleString('pt-BR')
  return {
    titulo: `Lote do DubLanet: ${n} ${n === 1 ? 'obra importada' : 'obras importadas'}`,
    corpo: `${lista ? `${lista} · ` : ''}${milhar(vozes)} ${vozes === 1 ? 'voz' : 'vozes'} no app · ${milhar(naFila)} na fila`,
    link: '/admin/auditoria?aba=conferir&fonte=dublanet', // a lista do que o lote importou (Para conferir)
    tag: 'lote-dublanet',
  }
}

module.exports = { mensagemDaRodada, resolverTopicos, amostraDoLote, gravarPlano, travaDeCusto, emParalelo, EXTRA_OBRA_NOVA, FALHAS_SEGUIDAS, LIMITE_MES_DO_LOTE }
