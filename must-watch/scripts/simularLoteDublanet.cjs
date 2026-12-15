/*
 * Simula o LOTE DO DUBLANET (functions/loteDublanet.js, fase 1): as obras com ficha na Dublapédia que ainda não
 * existem no Must Watch. NADA é gravado.
 *   Etapa A (sem o fórum): cada tópico do índice → a obra do TMDB que "dá a volta" → o funil
 *     (versão, sem candidato, ambíguo, já no app, repetido, falta). Custo: ~12 leituras (o índice) + 1 (obrasDubladas).
 *   Etapa B (a amostra): as N obras que faltam mais populares passam pela importação de verdade (a do Completar),
 *     lendo a ficha do tópico pela borda (guardada por 30 dias: a importação de verdade não pede de novo).
 *     O fórum recebe no máximo N pedidos, um a cada 6 s. Custo: N leituras (dublagens/{obra}, quase todas vazias).
 *   node scripts/simularLoteDublanet.cjs [--max 0] [--amostra 30] [--tipo filme|serie]   (--max 0 = o índice inteiro;
 *   --tipo: a amostra só de filmes ou só de séries — as mais populares são quase todas séries)
 *   --guardar-fila: grava a fila do lote automático (admin/loteDublanet: 1 leitura + 1 gravação), sem as obras
 *   que já passaram por ele (scripts/rodadaLoteDublanet.cjs). É o único jeito deste script gravar algo.
 * Workflow: .github/workflows/simular-lote-dublanet.yml. Saída: o resumo da execução e lote-dublanet.json (artefato).
 */
const path = require('node:path')
const fs = require('node:fs')

const arg = (nome, padrao) => {
  const i = process.argv.indexOf(`--${nome}`)
  const n = Number(i >= 0 ? process.argv[i + 1] : padrao)
  return Number.isFinite(n) && n >= 0 ? n : padrao
}

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore } = doFunctions('firebase-admin/firestore')
  const max = arg('max', 0)
  const nAmostra = Math.min(arg('amostra', 30), 100)
  const iTipo = process.argv.indexOf('--tipo')
  const tipoAmostra = ['filme', 'serie'].includes(process.argv[iTipo + 1]) && iTipo >= 0 ? process.argv[iTipo + 1] : ''
  const chaveTmdb = (process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1] || '').trim()
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { lerIndiceDublanet } = require(path.join(__dirname, '..', 'functions', 'vigiaDublanet.js'))
  const { contextoDoServidor, ORCAMENTO } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { resolverTopicos, amostraDoLote } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))

  // o TMDB: com o ano do tópico primeiro (o nome comum traz dezenas); nada com o ano → sem ele
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
  let pedidosTmdb = 0
  const tmdb = async (caminho, params) => {
    const url = new URL(`https://api.themoviedb.org/3/${caminho}`)
    url.searchParams.set('api_key', chaveTmdb)
    url.searchParams.set('language', 'pt-BR')
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      pedidosTmdb++
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(() => null)
      if (r?.ok) return r.json()
      if (r && r.status !== 429 && r.status < 500) throw new Error(`TMDB ${r.status}`)
      await dormir(1000 * (tentativa + 1))
    }
    throw new Error('TMDB sem resposta')
  }
  const tmdbBusca = async (tipo, consulta, ano) => {
    const caminho = tipo === 'serie' ? 'search/tv' : 'search/movie'
    const base = { query: consulta, include_adult: 'false' }
    if (ano) {
      const comAno = await tmdb(caminho, { ...base, [tipo === 'serie' ? 'first_air_date_year' : 'year']: ano })
      if (comAno?.results?.length) return comAno.results
    }
    return (await tmdb(caminho, base))?.results || []
  }

  // Etapa A
  const todas = await lerIndiceDublanet(db)
  const entradas = max ? todas.slice(0, max) : todas
  const dubladas = g.lerObrasDubladas((await db.doc('indices/obrasDubladas').get()).data())
  console.log(`Índice do DubLanet: ${todas.length} tópicos (simulando ${entradas.length}). Obras com dublagem no app: ${dubladas.size}.`)
  const inicio = Date.now()
  // a volta olha o índice inteiro (o "Manhunt" × "Último Ato (Manhunt)" precisa ver os dois), mesmo com --max
  const decisoes = await resolverTopicos(entradas, {
    tmdbBusca,
    indice: todas,
    concorrencia: 8,
    aoAndar: (n) => { if (n % 500 === 0) console.log(`  ${n}/${entradas.length} tópicos · ${pedidosTmdb} pedidos ao TMDB · ${Math.round((Date.now() - inicio) / 1000)} s`) },
  })
  const funil = g.funilDoLote(decisoes, dubladas)
  const segundos = Math.round((Date.now() - inicio) / 1000)
  console.log(`\n== Etapa A: ${funil.total} tópicos em ${segundos} s (${pedidosTmdb} pedidos ao TMDB) ==`)
  for (const [balde, n] of Object.entries(funil.porBalde)) console.log(`  ${balde}: ${n}`)
  console.log(`  (dos ambíguos, ${funil.candidatasAmbiguas} obras candidatas vão para a fila: a importação decide pelo elenco)`)

  if (process.argv.includes('--guardar-fila')) {
    // as versões (15/12/2026): os tópicos de versão → as obras, que vão na FRENTE da fila (utils/loteDublanet.js)
    const deVersao = todas.filter(g.ehTopicoDeVersao)
    const grupos = g.gruposDeVersoes(await resolverTopicos(deVersao, { tmdbBusca, indice: todas, concorrencia: 8, versoes: true }), dubladas)
    console.log(`\nAs versões: ${deVersao.length} tópicos → ${grupos.obras.length} obras (${grupos.faltam} faltam no app, ${grupos.noApp} já nele).`)
    const ref = db.doc('admin/loteDublanet')
    const atual = (await ref.get()).data() || {}
    const tentadas = new Set(String(atual.tentadas || '').split(/\s+/).filter(Boolean))
    const fila = g.montarFilaComVersoes(funil.faltam, grupos, tentadas)
    const n = fila ? fila.split(' ').length : 0
    await ref.set({ fila, montadaEm: Date.now(), naMontagem: n, funil: funil.porBalde }, { merge: true })
    await db.doc('admin/lote').set({ naFila: n, montadaEm: Date.now() }, { merge: true }) // o resumo do painel
    console.log(`\nFila do lote guardada: ${n} obras (${tentadas.size} já tentadas ficaram de fora).`)
  }

  // Etapa B
  const paraAmostra = tipoAmostra ? funil.faltam.filter((f) => f.chave.startsWith(`${tipoAmostra}:`)) : funil.faltam
  console.log(`\n== Etapa B: as ${Math.min(nAmostra, paraAmostra.length)} obras que faltam mais populares${tipoAmostra ? ` (só ${tipoAmostra}s)` : ''}, pela importação de verdade ==`)
  const ctx = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
  const amostra = await amostraDoLote(ctx, paraAmostra, { max: nAmostra, lerObra: async (chave) => (await db.doc(`dublagens/${chave}`).get()).data() || null })
  for (const a of amostra) console.log(`  ${a.obra} [${a.chave}] ← tópico ${a.tid}: ${a.status}${a.vozes ? ` (${a.vozes} vozes, ${a.custo} gravações)` : ''}${a.motivo ? ` · ${a.motivo}` : ''}${a.erro ? ` · ${a.erro}` : ''}`)
  const lentas = amostra.filter((a) => a.status === 'dublanet-fora').length
  const caiu = lentas >= 3 && amostra.slice(-3).every((a) => a.status === 'dublanet-fora')
  const valida = amostra.filter((a) => a.status !== 'dublanet-fora' && a.status !== 'erro')
  // a projeção vale para o tipo da amostra (os filmes e as séries têm tamanhos bem diferentes)
  const p = g.projecaoDoLote(valida, paraAmostra.length, ORCAMENTO.gravacoes)
  const pct = (x) => `${Math.round(x * 100)}%`
  const linhasProjecao = [
    `Amostra: ${p.lidas} obras lidas${lentas ? ` (${lentas} fichas puladas: o DubLanet demorou demais)` : ''}${caiu ? ' — parou depois de 3 seguidas' : ''}; importariam ${p.importariam} (${pct(p.taxa)}).`,
    `Por obra importada: ~${p.vozesPorObra.toFixed(1)} vozes, ~${p.custoPorObra.toFixed(0)} gravações (com o espelho e os estúdios).`,
    `Projeção para as ${paraAmostra.length} que faltam${tipoAmostra ? ` (${tipoAmostra}s)` : ''}: ~${p.obrasPrevistas} obras, ~${p.vozesPrevistas} vozes, ~${p.custoTotal} gravações → ~${p.dias} dias a ${ORCAMENTO.gravacoes}/dia (30%).`,
  ]
  console.log(`\n${linhasProjecao.join('\n')}`)

  fs.writeFileSync('lote-dublanet.json', JSON.stringify({ geradoEm: new Date().toISOString(), funil: { ...funil, faltam: undefined }, faltam: funil.faltam, amostra, projecao: p }, null, 1))
  if (process.env.GITHUB_STEP_SUMMARY) {
    const nomes = { portugal: 'De Portugal (fica de fora)', versao: 'Com versão (o admin escolhe)', 'sem-candidato': 'Sem obra no TMDB que dê a volta', ambiguo: 'Ambíguo (mais de uma obra)', 'ja-no-app': 'Já tem dublagem no app', repetido: 'Repetido (outro tópico, mesma obra)', falta: '**Falta no app**' }
    const secoes = { 32: 'Filmes', 35: 'Séries', 36: 'Novelas', 33: 'Animações', 34: 'Animes', 45: 'Anim. brasileiras' }
    const foruns = Object.keys(funil.porForum).sort()
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## Lote do DubLanet: simulação (nada gravado)', '',
      `Índice: **${todas.length}** tópicos (simulados: ${entradas.length}) · obras com dublagem no app: **${dubladas.size}** · ${segundos} s, ${pedidosTmdb} pedidos ao TMDB`, '',
      `| Balde | Total | ${foruns.map((f) => secoes[f] || f).join(' | ')} |`,
      `|---|---:|${foruns.map(() => '---:').join('|')}|`,
      ...Object.entries(funil.porBalde).map(([b, n]) => `| ${nomes[b]} | ${n} | ${foruns.map((f) => funil.porForum[f][b] || 0).join(' | ')} |`), '',
      '### Projeção', '', ...linhasProjecao.map((l) => `- ${l}`), '',
      '### Amostra (as mais populares que faltam)', '',
      ...amostra.map((a) => `- ${a.obra} \`${a.chave}\` ← [tópico ${a.tid}](https://www.dublanet.com.br/comunidade/showthread.php?tid=${a.tid}): **${a.status}**${a.vozes ? ` (${a.vozes} vozes, ${a.custo} gravações)` : ''}${a.motivo ? ` · ${a.motivo}` : ''}`), '',
      '### Exemplos de cada balde', '',
      ...Object.entries(funil.exemplos).flatMap(([b, lista]) => (lista.length ? [`**${nomes[b]}**`, ...lista.map((e) => `- ${e}`), ''] : [])),
    ].join('\n'))
  }
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
