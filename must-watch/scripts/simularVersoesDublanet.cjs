/*
 * Simula AS VERSÕES DO DUBLANET (15/12/2026): os tópicos "Título - 1ª Dublagem", "- Redublagem", "- Versão Netflix"…,
 * que o lote e o Completar deixam de fora (com versão, o admin escolhe). Mede o que trariam como 2ª dublagem. NADA
 * é gravado.
 *   Etapa A (sem o fórum): cada tópico de versão → a obra do TMDB pela volta da versão (utils/loteDublanet.js →
 *     decidirTopicoDeVersao) → as obras com versões, já no app ou faltando. Custo: ~12 leituras (o índice) + 1.
 *   Etapa B (a amostra): as N obras mais populares (metade faltando no app, metade já nele): TODOS os tópicos de
 *     cada uma (as versões e o sem versão) passam pela leitura de verdade da ficha e pelo casamento com o elenco
 *     (o motor da importação), um por um, sem escolher. Mostra por versão: o estúdio, o ano, as linhas e as que
 *     casam com segurança; e quantos atores têm voz em mais de uma versão (a 2ª dublagem de verdade).
 *     O fórum recebe no máximo os tópicos da amostra, um a cada 6 s (a borda guarda a ficha por 90 dias).
 *     Custo: 1 leitura por obra já no app (dublagens/{obra}).
 *   node scripts/simularVersoesDublanet.cjs [--amostra 16]
 * Workflow: .github/workflows/simular-versoes-dublanet.yml. Saída: o resumo e versoes-dublanet.json (artefato).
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
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  const nAmostra = Math.min(arg('amostra', 16), 40)
  const chaveTmdb = (process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1] || '').trim()
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { lerIndiceDublanet } = require(path.join(__dirname, '..', 'functions', 'vigiaDublanet.js'))
  const { contextoDoServidor, listaDe } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { resolverTopicos } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))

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

  // --ano filme:639,serie:95: o ANO DA DUBLAGEM que cada voz ganharia no índice do dublador, se a obra fosse regravada
  // como está hoje (a mesma montarGravacoesDublagem da gravação real; docs/superpowers/specs/2026-12-18-ano-da-dublagem-design.md).
  // Nada é gravado: 1 leitura por obra (+ o TMDB). Confere a regra contra documentos de verdade antes da migração.
  // --wiki "A Primeira Noite de um Homem": o wikitexto da página da Dublagem Wiki (para ver um erro de leitura)
  const iWiki = process.argv.indexOf('--wiki')
  if (iWiki >= 0) {
    const pagina = String(process.argv[iWiki + 1] || '')
    const url = `https://dublagem.fandom.com/api.php?action=parse&page=${encodeURIComponent(pagina)}&prop=wikitext&format=json&formatversion=2&redirects=1`
    const json = await (await fetch(url, { headers: { 'User-Agent': 'MustWatch/1.0 (mustwatch.com.br)' } })).json()
    // chaves trocadas por ‹ › (o log do GitHub esconde as chaves duplas)
    console.log(`\n===== wiki: ${pagina} =====\n${String(json?.parse?.wikitext || JSON.stringify(json).slice(0, 500)).replace(/{/g, '‹').replace(/}/g, '›')}\n===== fim wiki =====`)
    return
  }

  // --ficha 2574,25179: o texto da ficha de cada tópico como o app recebe (pela cópia da borda) — para ver um erro de leitura
  const iFicha = process.argv.indexOf('--ficha')
  if (iFicha >= 0) {
    const ctxFicha = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 0 })
    for (const tid of String(process.argv[iFicha + 1] || '').split(',').filter(Boolean)) {
      const lido = await ctxFicha.lerFicha(Number(tid))
      console.log(`\n===== tópico ${tid}: ${lido?.titulo || '?'} =====\n${lido?.ficha || '(sem ficha)'}\n===== fim ${tid} =====`)
    }
    return
  }

  const iAno = process.argv.indexOf('--ano')
  if (iAno >= 0) {
    const ctxAno = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 0 })
    const linhas = ['## O ano da dublagem no índice (nada gravado)', '']
    for (const chave of String(process.argv[iAno + 1] || '').split(',').filter(Boolean)) {
      const midia = await ctxAno.midiaDaObra(chave)
      const dados = (await db.doc(`dublagens/${chave}`).get()).data() || {}
      const versoes = g.normalizarFicha(dados.ficha).versoes
      const entradas = Object.entries(dados.atores || {})
        .filter(([, v]) => listaDe(v).length)
        .map(([id, v]) => ({ ator: { id: /^\d+$/.test(id) ? Number(id) : id, nome: v.nome || id, personagem: v.personagem || null }, lista: listaDe(v), anteriores: listaDe(v) }))
      const obra = { tipo: midia.tipo, id: midia.id, titulo: midia.titulo, poster: midia.poster || null, ano: midia.ano }
      const { gravacoes } = g.montarGravacoesDublagem(chave, entradas, obra, { versoesDaObra: versoes }, { agora: Date.now() })
      const porAno = new Map()
      for (const [caminho, valor] of gravacoes) {
        if (!caminho.startsWith('dubladores/')) continue
        for (const o of Object.values(valor.obras || {})) {
          const ano = typeof o.anoDublagem === 'string' ? o.anoDublagem : '(sem: original ou sem ano)'
          if (!porAno.has(ano)) porAno.set(ano, [])
          porAno.get(ano).push(String(valor.nome || caminho.split('/')[1]))
        }
      }
      linhas.push(`### ${midia.titulo} \`${chave}\` · lançamento ${midia.ano || '?'} · versões: ${versoes.map((v) => `${v.id} ${v.estudio || '?'} ${v.ano || 's/ ano'}`).join(' · ') || 'nenhuma'}`)
      for (const [ano, nomes] of porAno) linhas.push(`- **${ano}**: ${nomes.length} vozes (${nomes.slice(0, 6).join(', ')}${nomes.length > 6 ? '…' : ''})`)
      linhas.push('')
    }
    console.log(linhas.join('\n'))
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, linhas.join('\n'))
    return
  }

  // --plano filme:639,serie:95: o que a importação das versões gravaria em cada obra (planoDaObra em modo versão,
  // cada tópico contra a obra como está hoje), sem gravar: a ficha somada e a lista de alguns atores, com as versões
  const iPlano = process.argv.indexOf('--plano')
  if (iPlano >= 0) {
    const { planoDaObra } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
    const ctxPlano = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
    const linhas = ['## As versões: o plano de cada obra (nada gravado)', '']
    for (const chave of String(process.argv[iPlano + 1] || '').split(',').filter(Boolean)) {
      const midia = await ctxPlano.midiaDaObra(chave)
      const dados = (await db.doc(`dublagens/${chave}`).get()).data() || {}
      const topicos = await ctxPlano.topicosDasVersoes(midia)
      linhas.push(`### ${midia.titulo} \`${chave}\` · ficha gravada: ${g.normalizarFicha(dados.ficha).versoes.map((v) => `${v.id} ${v.estudio || '?'}`).join(', ') || 'nenhuma'} · atores com voz: ${Object.values(dados.atores || {}).filter((v) => listaDe(v).length).length}`, '')
      for (const topico of topicos) {
        const p = await planoDaObra(ctxPlano, { chave, dados }, { topico, midia })
        linhas.push(`- **${topico.titulo}** (${topico.tid}): ${p.status}${p.motivo ? ` · ${p.motivo}` : ''}${p.vozes ? ` · ${p.vozes} vozes · ~${g.custoDasGravacoes(p.caminhos)} gravações` : ''}`)
        // o Firestore recusa undefined em qualquer campo: aponta onde ele está no que seria gravado
        const vazios = []
        const procurar = (v, onde) => {
          if (v === undefined) { vazios.push(onde); return }
          if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) procurar(x, `${onde}.${k}`)
        }
        procurar(p.caminhos, 'caminhos')
        procurar(p.paraGravar, 'paraGravar')
        if (vazios.length) linhas.push(`  - **campos undefined:** ${vazios.slice(0, 12).join(' · ')}`)
        // a gravação A SECO (gravarPlano com o banco real só para ler; os lotes de escrita são conferidos e descartados)
        if (p.status === 'completado') {
          const { gravarPlano } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))
          const seco = {
            doc: (c) => db.doc(c), getAll: (...r) => db.getAll(...r),
            batch: () => ({ set: (ref, v) => procurar(v, ref.path), update: (ref, v) => procurar(v, ref.path), commit: async () => {} }),
          }
          const antes = vazios.length
          try {
            const r = await gravarPlano(seco, FieldValue, p, { versao: true })
            linhas.push(`  - gravação a seco: ${r.gravadas} escritas${r.iguais ? ` (${r.iguais} iguais puladas)` : ''}${r.motivo ? ` · ${r.motivo}` : ''}${vazios.length > antes ? ` · **undefined:** ${vazios.slice(antes, antes + 12).join(' · ')}` : ''}`)
          } catch (erro) { linhas.push(`  - gravação a seco: ERRO ${erro?.message}`) }
        }
        const c = p.paraGravar?.conferido
        if (c) {
          linhas.push(`  - ficha somada: ${(c.ficha?.versoes || []).map((v) => `${v.id} ${v.estudio || '?'}${v.ano ? ` ${v.ano}` : ''}`).join(' · ')}`)
          for (const e of c.entradas.slice(0, 4)) linhas.push(`  - ${e.ator.nome}: ${e.lista.map((d) => `${d.nome} [${(d.versoes || []).join(',') || '-'}]`).join(', ')}`)
        }
      }
      linhas.push('')
    }
    console.log(linhas.join('\n'))
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, linhas.join('\n'))
    return
  }

  // Etapa A
  const todas = await lerIndiceDublanet(db)
  const deVersao = todas.filter(g.ehTopicoDeVersao)
  const dubladas = g.lerObrasDubladas((await db.doc('indices/obrasDubladas').get()).data())
  console.log(`Índice do DubLanet: ${todas.length} tópicos, ${deVersao.length} de versão. Obras com dublagem no app: ${dubladas.size}.`)
  const inicio = Date.now()
  const decisoes = await resolverTopicos(deVersao, {
    tmdbBusca, indice: todas, concorrencia: 8, versoes: true,
    aoAndar: (n) => { if (n % 500 === 0) console.log(`  ${n}/${deVersao.length} · ${pedidosTmdb} pedidos ao TMDB · ${Math.round((Date.now() - inicio) / 1000)} s`) },
  })
  const grupos = g.gruposDeVersoes(decisoes, dubladas)
  const segundos = Math.round((Date.now() - inicio) / 1000)
  const linhasA = [
    `${grupos.topicos} tópicos de versão (${segundos} s, ${pedidosTmdb} pedidos ao TMDB): ${grupos.porBalde.obra} acharam a obra · ${grupos.porBalde['sem-candidato']} sem obra · ${grupos.porBalde.ambiguo} ambíguos · ${grupos.porBalde.portugal} de Portugal.`,
    `Obras: **${grupos.obras.length}** — ${grupos.faltam} faltam no app, ${grupos.noApp} já têm dublagem (ganhariam a 2ª).`,
    `Tópicos de versão por obra: ${Object.entries(grupos.porQuantidade).sort((a, b) => a[0] - b[0]).map(([n, q]) => `${n}: ${q}`).join(' · ')}`,
    `Versões: ${Object.entries(grupos.porRotulo).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([r, n]) => `${r} ${n}`).join(' · ')}`,
  ]
  console.log(`\n== Etapa A ==\n${linhasA.join('\n')}`)

  // Etapa B: metade das que faltam, metade das que já estão no app (as mais populares de cada)
  const metade = Math.ceil(nAmostra / 2)
  const escolhidas = [...grupos.obras.filter((o) => !o.noApp).slice(0, metade), ...grupos.obras.filter((o) => o.noApp).slice(0, nAmostra - metade)]
  console.log(`\n== Etapa B: ${escolhidas.length} obras, todos os tópicos de cada uma ==`)
  const ctx = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
  const amostra = []
  let lentas = 0
  for (const o of escolhidas) {
    const item = { chave: o.chave, obra: o.obra, noApp: o.noApp, versoes: [], atoresEmMaisDeUma: 0, vozesNovas: 0 }
    try {
      const midia = await ctx.midiaDaObra(o.chave)
      const dados = o.noApp ? (await db.doc(`dublagens/${o.chave}`).get()).data() || {} : {}
      const existentesDe = (atorId) => listaDe(dados.atores?.[String(atorId)])
      const personagemDe = (atorId) => dados.atores?.[String(atorId)]?.personagem || null
      const { topicos } = await ctx.topicosDaObra(midia)
      const todosDaObra = g.topicosDoTitulo(todas, { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.data || midia.ano, tipo: midia.tipo, animacao: g.ehAnimacao(midia) }, g.TOPICOS_DA_OBRA_COM_VERSOES)
      const atoresPorVersao = []
      for (const t of todosDaObra.length ? todosDaObra : topicos) {
        let ficha
        try {
          ficha = await ctx.lerFicha(t.tid)
        } catch (erro) {
          lentas++
          item.versoes.push({ tid: t.tid, rotulo: t.versao ? g.rotuloDaVersao(t.versao) : '(sem versão)', erro: String(erro?.message || erro).slice(0, 80) })
          continue
        }
        const r = await ctx.motor.escolherTopicoDaObra(midia, { topicos: [t], paraLer: [t], fichas: new Map([[t.tid, ficha]]) }, existentesDe, personagemDe)
        const linhas = r?.resultado?.linhas || []
        const seguras = r?.seguras || []
        const versaoDaFicha = r?.resultado?.ficha?.versoes?.[0] || {}
        atoresPorVersao.push(new Set(seguras.map((l) => String(l.ator?.id || l.atorId || '')).filter(Boolean)))
        item.versoes.push({
          tid: t.tid, titulo: t.titulo, rotulo: t.versao ? g.rotuloDaVersao(t.versao) : '(sem versão)',
          estudios: r?.resultado?.estudios || [], ano: versaoDaFicha.ano || null, midia: versaoDaFicha.midia || null,
          linhas: linhas.length, seguras: seguras.length,
        })
        item.vozesNovas += seguras.filter((l) => l.situacao === 'novo' || l.situacao === 'soma').length
      }
      const contagem = new Map()
      for (const s of atoresPorVersao) for (const a of s) contagem.set(a, (contagem.get(a) || 0) + 1)
      item.atoresEmMaisDeUma = [...contagem.values()].filter((n) => n > 1).length
      item.atoresComVoz = contagem.size
    } catch (erro) {
      item.erro = String(erro?.message || erro).slice(0, 120)
    }
    amostra.push(item)
    console.log(`  ${item.obra} [${item.chave}]${item.noApp ? ' (já no app)' : ''}: ${item.versoes.map((v) => `${v.rotulo}${v.estudios?.length ? ` ${v.estudios.join('/')}` : ''}${v.ano ? ` ${v.ano}` : ''} ${v.erro ? `ERRO ${v.erro}` : `${v.seguras}/${v.linhas}`}`).join(' | ')} · atores com voz: ${item.atoresComVoz || 0}, em 2+ versões: ${item.atoresEmMaisDeUma}${item.erro ? ` · ${item.erro}` : ''}`)
    if (lentas >= 3 && amostra.length >= 2 && amostra.slice(-2).every((a) => a.versoes.every((v) => v.erro))) { console.log('O DubLanet parou de responder: fim da amostra.'); break }
  }

  // o resumo da amostra
  const lidas = amostra.filter((a) => !a.erro && a.versoes.some((v) => !v.erro))
  const somar = (lista, f) => lista.reduce((s, x) => s + f(x), 0)
  const versoesLidas = lidas.flatMap((a) => a.versoes.filter((v) => !v.erro))
  const linhasB = [
    `${lidas.length} obras lidas, ${versoesLidas.length} tópicos (${versoesLidas.filter((v) => v.rotulo !== '(sem versão)').length} de versão).`,
    `Com estúdio na ficha: ${versoesLidas.filter((v) => v.estudios.length).length}/${versoesLidas.length} · com ano: ${versoesLidas.filter((v) => v.ano).length}/${versoesLidas.length}.`,
    `Linhas casadas com segurança: ${somar(versoesLidas, (v) => v.seguras)} de ${somar(versoesLidas, (v) => v.linhas)} (${versoesLidas.filter((v) => v.seguras).length} tópicos com alguma).`,
    `Atores com voz em 2+ versões (a 2ª dublagem de verdade): ${somar(lidas, (a) => a.atoresEmMaisDeUma)} de ${somar(lidas, (a) => a.atoresComVoz || 0)} atores com voz.`,
    `Faltando no app: ${lidas.filter((a) => !a.noApp).length} obras, ~${Math.round(somar(lidas.filter((a) => !a.noApp), (a) => a.atoresComVoz || 0) / Math.max(1, lidas.filter((a) => !a.noApp).length))} atores com voz por obra · já no app: ${lidas.filter((a) => a.noApp).length}, ~${Math.round(somar(lidas.filter((a) => a.noApp), (a) => a.vozesNovas) / Math.max(1, lidas.filter((a) => a.noApp).length))} vozes novas por obra.`,
  ]
  console.log(`\n${linhasB.join('\n')}`)

  fs.writeFileSync('versoes-dublanet.json', JSON.stringify({ geradoEm: new Date().toISOString(), etapaA: { ...grupos, obras: undefined }, obras: grupos.obras, amostra }, null, 1))
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## As versões do DubLanet: simulação (nada gravado)', '',
      '### Etapa A: os tópicos de versão → as obras', '', ...linhasA.map((l) => `- ${l}`), '',
      '#### As mais populares', '',
      ...grupos.obras.slice(0, 25).map((o) => `- ${o.obra} \`${o.chave}\`${o.noApp ? ' (já no app)' : ''}: ${o.topicos.map((t) => `[${t.rotulo}](https://www.dublanet.com.br/comunidade/showthread.php?tid=${t.tid})`).join(', ')}`), '',
      '### Etapa B: a amostra, cada tópico lido', '', ...linhasB.map((l) => `- ${l}`), '',
      ...amostra.flatMap((a) => [`**${a.obra}** \`${a.chave}\`${a.noApp ? ' (já no app)' : ''} · atores com voz ${a.atoresComVoz || 0}, em 2+ versões ${a.atoresEmMaisDeUma}${a.erro ? ` · ${a.erro}` : ''}`,
        ...a.versoes.map((v) => `- [${v.rotulo}](https://www.dublanet.com.br/comunidade/showthread.php?tid=${v.tid}): ${v.erro ? `erro: ${v.erro}` : `${v.estudios.join(', ') || 'sem estúdio'}${v.ano ? ` · ${v.ano}` : ''}${v.midia ? ` · ${v.midia}` : ''} · ${v.seguras} de ${v.linhas} linhas casadas`}`), '']),
    ].join('\n'))
  }
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
