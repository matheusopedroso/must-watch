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
 * Usado por scripts/simularLoteDublanet.cjs (workflow "Simular o Lote do DubLanet").
 */
const g = require('./gerado/dublagem.cjs')
const { planoDaObra } = require('./completarDublanet')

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

async function resolverTopicos(entradas, { tmdbBusca, indice = entradas, concorrencia = 8, aoAndar = () => {} } = {}) {
  const rapido = g.indicePorNome(indice) // uma vez: a volta de cada candidato só olha os tópicos de mesmo nome
  let feitos = 0
  return emParalelo(entradas, concorrencia, async (entrada) => {
    const busca = g.buscaDoTopico(entrada)
    let candidatos = []
    if (!busca.versao) {
      const pedidos = busca.tipos.flatMap((tipo) => busca.consultas.map((consulta) => ({ tipo, consulta })))
      for (const { tipo, consulta } of pedidos) {
        const resultados = await tmdbBusca(tipo, consulta, busca.ano).catch(() => [])
        candidatos.push(...resultados.slice(0, g.CANDIDATOS_POR_BUSCA).map((r) => g.midiaDoResultado(r, tipo)))
        // já achou quem dá a volta pelo nome principal: as outras buscas só trariam o mesmo
        if (candidatos.some((c) => g.daAVolta(rapido, c, busca.tid))) break
      }
    }
    const decisao = { busca, ...g.decidirTopico(rapido, busca, candidatos) }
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

module.exports = { resolverTopicos, amostraDoLote, emParalelo, EXTRA_OBRA_NOVA, FALHAS_SEGUIDAS }
