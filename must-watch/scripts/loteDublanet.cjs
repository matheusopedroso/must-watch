/*
 * LOTE DO DUBLANET, fase 2 (à mão, poucas obras de cada vez): importa as obras pedidas pela mesma importação
 * do Completar (functions/completarDublanet.js → planoDaObra) e grava com functions/loteDublanet.js → gravarPlano.
 *   node scripts/loteDublanet.cjs --obras serie:4376,filme:603 [--gravar]
 * Sem --gravar: só mostra o que gravaria (as vozes de cada ator), nada é gravado.
 * Antes de cada obra: a trava de custo (o freio ligado ou a conta do mês a partir de R$ 30 → para) e o teto da
 * execução: a soma das gravações previstas não passa do orçamento do dia do lote (ORCAMENTO.gravacoes, 30% da franquia).
 * O fórum: um pedido a cada 6 s. Workflow: .github/workflows/lote-dublanet.yml. Saída: o resumo da execução.
 */
const path = require('node:path')
const fs = require('node:fs')

const MAXIMO_POR_EXECUCAO = 10 // à mão: poucas de cada vez (o automático vem depois, com a fila)

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  const i = process.argv.indexOf('--obras')
  const pedido = String(i >= 0 ? process.argv[i + 1] : '')
  // "fila:5": as 5 primeiras obras SEM versões da fila do lote automático (1 leitura), para ver o que a rodada faria
  const daFila = Number((pedido.match(/^fila:(\d+)$/) || [])[1]) || 0
  let obras = [...new Set(pedido.split(/[\s,]+/).filter((c) => /^(filme|serie):\d+$/.test(c)))]
  const gravar = process.argv.includes('--gravar')
  const completarTudo = process.argv.includes('--completar')
  if (completarTudo && gravar) throw new Error('--completar é só para ver: grave pelo título (Importar de todas as fontes).')
  if (daFila && gravar) throw new Error('"fila:N" é só para ver (sem gravar): grave pela rodada automática.')
  if (!obras.length && !daFila) throw new Error('Diga as obras: --obras serie:4376,filme:603 (ou fila:5)')
  if (!daFila && obras.length > MAXIMO_POR_EXECUCAO) throw new Error(`No máximo ${MAXIMO_POR_EXECUCAO} obras por vez.`)
  const chaveTmdb = (process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1] || '').trim()
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  if (daFila) {
    const fila = g.lerFila((await db.doc('admin/loteDublanet').get()).data() || {}).fila
    obras = fila.filter((f) => !f.versoes).slice(0, Math.min(daFila, MAXIMO_POR_EXECUCAO)).map((f) => f.chave)
  }
  const { contextoDoServidor, planoDaObra, ORCAMENTO } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { gravarPlano, travaDeCusto, EXTRA_OBRA_NOVA } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))
  const { lerRegistroDePartes } = require(path.join(__dirname, '..', 'functions', 'indiceDublador.js'))

  const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
  const ctx = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
  const partesDe = gravar ? await lerRegistroDePartes(db) : null
  const resumo = [`## Lote do DubLanet: ${gravar ? '**gravando**' : 'só mostrando (nada gravado)'}`, '']
  // o estado do freio e da conta (a trava compara em reais: a moeda tem que ser BRL)
  const u = (await db.doc('admin/freio').get()).data()?.ultimo || {}
  const conta = `Conta do mês (último aviso do orçamento): ${u.custo ?? '?'} ${u.moeda || '?'} (desde ${String(u.inicio || '?').slice(0, 10)})`
  resumo.push(conta, '')
  console.log(conta)
  let total = 0
  let previsto = 0
  for (const chave of obras) {
    const trava = await travaDeCusto(db)
    if (trava) { resumo.push(`**Parou antes de ${chave}: ${trava}.**`); console.log(`Parou: ${trava}`); break }
    const dados = (await db.doc(`dublagens/${chave}`).get()).data() || {}
    let plano
    try {
      // --completar: como o "Importar de todas as fontes" do título (completa a obra mesmo com vozes; só para ver)
      plano = await planoDaObra(ctx, { chave, dados }, completarTudo ? { completarTudo: true } : undefined)
    } catch (erro) {
      const msg = erro?.code === 'dublanet-fora' ? `o DubLanet não respondeu: ${erro.message} (tente mais tarde)` : String(erro?.message || erro)
      resumo.push(`### ${chave}: ${msg}`, '')
      console.log(`${chave}: ${msg}`)
      continue
    }
    const custo = plano.status === 'completado' ? g.custoDasGravacoes(plano.caminhos) + EXTRA_OBRA_NOVA : 0
    // o teto da execução: esta obra passaria do orçamento do dia do lote → para aqui (as outras ficam para depois)
    if (previsto + custo > ORCAMENTO.gravacoes) {
      resumo.push(`**Parou em ${plano.titulo || chave}: com ela, a execução passaria de ${ORCAMENTO.gravacoes} gravações (já previstas: ${previsto}).**`)
      console.log(`Parou: teto da execução (${previsto} + ${custo} > ${ORCAMENTO.gravacoes})`)
      break
    }
    previsto += custo
    resumo.push(`### ${plano.titulo || chave} \`${chave}\`: ${plano.status}${plano.vozes ? ` · ${plano.vozes} vozes · ~${custo} gravações` : ''}`)
    if (plano.url) resumo.push(`Fonte: ${plano.url}`)
    if (plano.motivo) resumo.push(`Motivo: ${plano.motivo}`)
    const entradas = plano.paraGravar?.conferido?.entradas || []
    if (entradas.length) {
      resumo.push('', '| Ator | Personagem | Voz |', '|---|---|---|')
      for (const e of entradas) resumo.push(`| ${e.ator.nome} | ${e.ator.personagemBr || e.ator.personagem || ''} | ${e.lista.map((d) => `${d.nome}${d.estudio ? ` (${d.estudio})` : ''}`).join(', ')} |`)
    }
    console.log(`${chave} ${plano.titulo}: ${plano.status}${plano.motivo ? ` (${plano.motivo})` : ''}, ${plano.vozes || 0} vozes, ~${custo} gravações${plano.url ? ` · ${plano.url}` : ''}`)
    // a mesma lista nos registros (o resumo da execução só abre no navegador)
    for (const e of entradas) console.log(`  ${e.ator.nome}${e.ator.foraDoElenco ? ' [FORA DO ELENCO]' : ''} (${e.ator.personagemBr || e.ator.personagem || '?'}) → ${e.lista.map((d) => `${d.nome}${d.estudio ? ` [${d.estudio}]` : ''}`).join(', ')}`)
    // as vozes adicionais que entram junto (utils/loteDublanet.js → vozesSegurasDoLote): a lista final da obra
    const vozesDaObra = plano.paraGravar?.conferido?.vozesAdicionais
    if (vozesDaObra) {
      const linhaVozes = `  Vozes adicionais (${plano.adicionais} novas; ${vozesDaObra.length} na obra): ${vozesDaObra.map((v) => v.nome).join(', ')}`
      console.log(linhaVozes)
      resumo.push('', linhaVozes.trim())
    }
    if (gravar && plano.status === 'completado') {
      const r = await gravarPlano(db, FieldValue, plano, { partesDe })
      total += r.gravadas
      const feito = r.motivo ? `não gravou: ${r.motivo}` : `gravado ✓ (${r.gravadas} documentos)`
      resumo.push('', `**${feito}**`)
      console.log(`  ${feito}`)
    }
    resumo.push('')
  }
  resumo.push(`Previsto: ~${previsto} gravações (com o espelho dos dubladores).`)
  if (gravar) resumo.push(`Total gravado: ${total} documentos. Os gatilhos (espelharVinculos) rodam em seguida: confira no Diagnóstico.`)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n'))
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
