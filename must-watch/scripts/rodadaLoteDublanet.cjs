/*
 * RODADA do lote automático do DubLanet (workflow "Lote do DubLanet (automático)", algumas vezes ao dia):
 * as próximas obras da fila (admin/loteDublanet, montada por simularLoteDublanet.cjs --guardar-fila) passam
 * pela importação do Completar e são gravadas (functions/loteDublanet.js → gravarPlano), sem pressa:
 *   - para sem gravar nada se: a fila está pausada (pausado: true), o freio está ligado, a conta do mês passou
 *     de R$ 30, o orçamento do dia acabou (o lote: 6 mil gravações; o app todo: 15 mil) ou o fórum está lento;
 *   - a obra que não cabe no que sobra do orçamento fica para a próxima rodada;
 *   - o fórum caiu no meio (3 fichas seguidas sem resposta): para, e as obras ficam na fila;
 *   - o andamento vai para o documento a cada 10 obras (cai no meio → perde no máximo isso).
 * Leituras: a fila (1) + por obra (dublagens/{obra}, quem já existe). O fórum: um pedido a cada 6 s.
 *   node scripts/rodadaLoteDublanet.cjs [--max-minutos 45]
 */
const path = require('node:path')
const fs = require('node:fs')

const SALVAR_A_CADA = 10
const ORCAMENTO_MINIMO = 200 // menos que isso: nem começa (uma série média passa disso)

async function usoDoDiaDoProjeto(g, agora) {
  try {
    const { serie, tokenDoGoogle } = require(path.join(__dirname, '..', 'functions', 'consumoFirestore.js'))
    const credenciais = process.env.GOOGLE_APPLICATION_CREDENTIALS ? JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8')) : {}
    const projeto = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || credenciais.project_id
    const inicio = g.meiaNoiteDaCota(g.diaDaCota(agora))
    const pontos = await serie({ projeto, token: await tokenDoGoogle(), metrica: 'firestore.googleapis.com/document/write_count', inicio, fim: agora, periodo: Math.max(60, Math.floor((agora - inicio) / 1000)) })
    return pontos.reduce((s, p) => s + p[1], 0)
  } catch (erro) {
    console.log(`(sem o uso do dia pelo Monitoring: ${erro?.message || erro} — a rodada usa só metade do limite do lote)`)
    return null
  }
}

async function forumRespondendo() {
  const inicio = Date.now()
  const r = await fetch('https://www.dublanet.com.br/comunidade/archive/index.php?thread-9666.html', { signal: AbortSignal.timeout(15000) }).catch(() => null)
  return { ok: !!r?.ok, ms: Date.now() - inicio }
}

async function principal() {
  const i = process.argv.indexOf('--max-minutos')
  const maxMinutos = Math.min(Number(i >= 0 ? process.argv[i + 1] : 45) || 45, 300)
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  const chaveTmdb = (process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1] || '').trim()
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { contextoDoServidor, planoDaObra } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { gravarPlano, travaDeCusto, EXTRA_OBRA_NOVA, FALHAS_SEGUIDAS } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))
  const { lerRegistroDePartes } = require(path.join(__dirname, '..', 'functions', 'indiceDublador.js'))

  const agora = Date.now()
  const resumo = ['## Lote do DubLanet: rodada automática', '']
  const sair = (motivo) => {
    console.log(`Sem rodada: ${motivo}`)
    resumo.push(`**Sem rodada: ${motivo}.** Nada gravado.`)
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n'))
  }
  const ref = db.doc('admin/loteDublanet')
  const estado = g.lerFila((await ref.get()).data() || {}, g.diaDaCota(agora))
  if (estado.pausado) return sair('a fila está pausada (admin/loteDublanet.pausado)')
  if (!estado.fila.length) return sair('a fila está vazia (monte com o workflow "Simular o Lote do DubLanet", guardar a fila)')
  const trava = await travaDeCusto(db)
  if (trava) return sair(trava)
  const usoDoDia = await usoDoDiaDoProjeto(g, agora)
  let orcamento = g.orcamentoDaRodada({ hojeDoLote: estado.hoje.gravacoes, usoDoDia })
  console.log(`Fila: ${estado.fila.length} obras · o lote hoje: ${estado.hoje.gravacoes} gravações · o projeto hoje: ${usoDoDia ?? '?'} · orçamento desta rodada: ${orcamento}`)
  if (orcamento < ORCAMENTO_MINIMO) return sair(`o orçamento do dia acabou (sobram ${orcamento} gravações)`)
  const forum = await forumRespondendo()
  if (!forum.ok) return sair(`o DubLanet está lento ou fora (${Math.round(forum.ms / 1000)} s sem resposta)`)

  const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
  const ctx = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
  const partesDe = await lerRegistroDePartes(db)
  const fim = agora + maxMinutos * 60_000
  const feitas = []
  let seguidas = 0
  let parou = ''
  let desdeSalvo = 0
  const salvar = async () => { await ref.set({ ...g.filaParaGravar(estado), ultimaRodada: { em: Date.now(), feitas: feitas.length, parou } }, { merge: true }); desdeSalvo = 0 }

  for (const item of [...estado.fila]) {
    if (Date.now() > fim) { parou = `o tempo da rodada acabou (${maxMinutos} min)`; break }
    const trava2 = feitas.length && feitas.length % SALVAR_A_CADA === 0 ? await travaDeCusto(db) : null
    if (trava2) { parou = trava2; break }
    const dados = (await db.doc(`dublagens/${item.chave}`).get()).data() || {}
    let plano
    try {
      plano = await planoDaObra(ctx, { chave: item.chave, dados })
      seguidas = 0
    } catch (erro) {
      if (erro?.code === 'dublanet-fora') {
        if (++seguidas >= FALHAS_SEGUIDAS) { parou = 'o DubLanet parou de responder'; break }
        continue // fica na fila (a próxima rodada tenta de novo)
      }
      seguidas = 0
      g.anotarNaFila(estado, { curta: item.curta, status: 'erro' })
      feitas.push({ ...item, status: 'erro', motivo: String(erro?.message || erro).slice(0, 100) })
      continue
    }
    let status = plano.status === 'completa' && !Object.keys(dados.atores || {}).length ? 'sem-elenco' : plano.status
    let gravadas = 0
    if (status === 'completado') {
      const custo = g.custoDasGravacoes(plano.caminhos) + EXTRA_OBRA_NOVA
      if (custo > g.LIMITE_DO_LOTE) {
        status = 'grande-demais' // nunca caberia num dia do lote: fica para o admin
      } else if (custo > orcamento) {
        parou = `a próxima obra (${plano.titulo}, ~${custo} gravações) não cabe no que sobra hoje (${orcamento})`
        break
      } else {
        const r = await gravarPlano(db, FieldValue, plano, { partesDe })
        if (r.motivo) status = 'ja-tinha-vozes'
        else { gravadas = custo; orcamento -= custo }
      }
    }
    g.anotarNaFila(estado, { curta: item.curta, status, vozes: plano.vozes || 0, gravacoes: gravadas })
    feitas.push({ ...item, titulo: plano.titulo, status, vozes: plano.vozes || 0, gravacoes: gravadas })
    console.log(`${item.chave} ${plano.titulo || ''}: ${status}${gravadas ? ` (${plano.vozes} vozes, ~${gravadas} gravações)` : ''}`)
    if (++desdeSalvo >= SALVAR_A_CADA) await salvar()
  }
  if (!parou) parou = estado.fila.length ? '' : 'a fila acabou'
  await salvar()

  const importadas = feitas.filter((f) => f.status === 'completado')
  const linha = `${importadas.length} obras importadas (${importadas.reduce((s, f) => s + f.vozes, 0)} vozes, ~${importadas.reduce((s, f) => s + f.gravacoes, 0)} gravações) · ${feitas.length - importadas.length} não importadas · fila: ${estado.fila.length}${parou ? ` · parou: ${parou}` : ''}`
  console.log(`\n${linha}`)
  resumo.push(linha, '', ...feitas.map((f) => `- \`${f.chave}\` ${f.titulo || ''}: **${f.status}**${f.vozes ? ` (${f.vozes} vozes)` : ''}${f.motivo ? ` · ${f.motivo}` : ''}`))
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n'))
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
