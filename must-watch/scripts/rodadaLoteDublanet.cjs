/*
 * RODADA do lote automático do DubLanet (workflow "Lote do DubLanet (automático)", algumas vezes ao dia):
 * as próximas obras da fila (admin/loteDublanet, montada por simularLoteDublanet.cjs --guardar-fila) passam
 * pela importação do Completar e são gravadas (functions/loteDublanet.js → gravarPlano), sem pressa:
 *   - para sem gravar nada se: a fila está pausada (pausado: true), o freio está ligado, a conta do mês passou
 *     de R$ 30, o orçamento do dia acabou (o lote: 10 mil gravações; o app todo: 15 mil) ou o fórum está lento;
 *   - a obra que não cabe no que sobra do orçamento fica para a próxima rodada;
 *   - no máximo --max-obras por rodada (padrão 15: um lote pequeno de cada vez);
 *   - a ficha que não responde vai para o fim da fila (na 3ª rodada, sai como "ficha lenta");
 *     o fórum caiu no meio (3 fichas seguidas sem resposta): para;
 *   - o andamento vai para o documento a cada 10 obras e SEMPRE no fim (mesmo com erro).
 * O resumo pequeno (admin/lote: o cartão do painel lê só ele) vai junto; a pausa do painel (admin/lote.pausado)
 * vale como a da fila.
 * Leituras: a fila (1) + por obra (dublagens/{obra}, quem já existe). O fórum: um pedido a cada 6 s.
 *   node scripts/rodadaLoteDublanet.cjs [--max-minutos 30] [--max-obras 15]
 */
const path = require('node:path')
const fs = require('node:fs')

const SALVAR_A_CADA = 10
const ORCAMENTO_MINIMO = 200 // menos que isso: nem começa (uma série média passa disso)
const ULTIMAS_DO_CARD = 10 // as últimas importadas no card do painel (admin/lote.ultimas)

// as gravações e as leituras do projeto hoje (Cloud Monitoring); null se não deu para ler
async function usoDoDiaDoProjeto(g, agora) {
  try {
    const { serie, tokenDoGoogle } = require(path.join(__dirname, '..', 'functions', 'consumoFirestore.js'))
    const credenciais = process.env.GOOGLE_APPLICATION_CREDENTIALS ? JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8')) : {}
    const projeto = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || credenciais.project_id
    const inicio = g.meiaNoiteDaCota(g.diaDaCota(agora))
    const token = await tokenDoGoogle()
    const periodo = Math.max(60, Math.floor((agora - inicio) / 1000))
    const soma = async (metrica) => (await serie({ projeto, token, metrica, inicio, fim: agora, periodo })).reduce((s, p) => s + p[1], 0)
    const [gravacoes, leituras] = await Promise.all([soma('firestore.googleapis.com/document/write_count'), soma('firestore.googleapis.com/document/read_count')])
    return { gravacoes, leituras }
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
  const valor = (nome, padrao, maximo) => {
    const i = process.argv.indexOf(`--${nome}`)
    return Math.min(Number(i >= 0 ? process.argv[i + 1] : padrao) || padrao, maximo)
  }
  const maxMinutos = valor('max-minutos', 30, 300)
  const maxObras = valor('max-obras', 15, 200)
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldValue } = doFunctions('firebase-admin/firestore')
  const chaveTmdb = (process.env.TMDB_KEY || (String(process.env.ENV_PRODUCAO || '').match(/^VITE_TMDB_KEY=(.*)$/m) || [])[1] || '').trim()
  if (!chaveTmdb) throw new Error('Sem a chave do TMDB (TMDB_KEY ou ENV_PRODUCAO).')
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()
  // o que ESTE script lê e grava, por coleção (scripts/contadorFirestore.cjs): os gatilhos que as gravações disparam
  // (espelharVinculos) contam à parte — workflow "Medir o espelho dos estúdios"
  const contador = require('./contadorFirestore.cjs').instalarContador(db)
  const g = require(path.join(__dirname, '..', 'functions', 'gerado', 'dublagem.cjs'))
  const { contextoDoServidor } = require(path.join(__dirname, '..', 'functions', 'completarDublanet.js'))
  const { travaDeCusto, mensagemDaRodada, processarItemDaFila, FALHAS_SEGUIDAS } = require(path.join(__dirname, '..', 'functions', 'loteDublanet.js'))
  const { lerRegistroDePartes } = require(path.join(__dirname, '..', 'functions', 'indiceDublador.js'))

  const agora = Date.now()
  const resumo = ['## Lote do DubLanet: rodada automática', '']
  const sair = (motivo) => {
    console.log(`Sem rodada: ${motivo}`)
    resumo.push(`**Sem rodada: ${motivo}.** Nada gravado.`)
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n'))
  }
  const ref = db.doc('admin/loteDublanet')
  const refResumo = db.doc('admin/lote')
  const [snapFila, snapResumo] = await Promise.all([ref.get(), refResumo.get()])
  const estado = g.lerFila(snapFila.data() || {}, g.diaDaCota(agora))
  if (estado.pausado || snapResumo.data()?.pausado) return sair('o lote está pausado (no painel do admin)')
  // o admin está importando à mão pela aba do painel (functions/loteManual.js): as duas não mexem na fila juntas
  if (Number(snapFila.data()?.manualAte) > agora) return sair('o admin está importando à mão no painel (a rodada volta na próxima hora)')
  if (!estado.fila.length) return sair('a fila está vazia (monte com o workflow "Simular o Lote do DubLanet", guardar a fila)')
  const trava = await travaDeCusto(db)
  if (trava) return sair(trava)
  const uso = await usoDoDiaDoProjeto(g, agora)
  let orcamento = g.orcamentoDaRodada({ hojeDoLote: estado.hoje.gravacoes, usoDoDia: uso?.gravacoes ?? null })
  console.log(`Fila: ${estado.fila.length} obras · o lote hoje: ${estado.hoje.gravacoes} gravações · o projeto hoje: ${uso ? `${uso.gravacoes} gravações, ${uso.leituras} leituras` : '?'} · orçamento desta rodada: ${orcamento} (até ${maxObras} obras)`)
  if (orcamento < ORCAMENTO_MINIMO) return sair(`o orçamento do dia acabou (sobram ${orcamento} gravações)`)
  if (uso && uso.leituras >= g.LEITURAS_DO_DIA_TODO) return sair(`as leituras do dia chegaram a ${uso.leituras} (o limite das automações: ${g.LEITURAS_DO_DIA_TODO})`)
  const forum = await forumRespondendo()
  if (!forum.ok) return sair(`o DubLanet está lento ou fora (${Math.round(forum.ms / 1000)} s sem resposta)`)

  // enquanto a rodada roda, a importação à mão espera (functions/loteManual.js lê rodandoAte)
  await ref.set({ rodandoAte: agora + maxMinutos * 60_000 }, { merge: true })
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
  const ctx = contextoDoServidor(db, { chaveTmdb, dormir, pausa: 6000 })
  const partesDe = await lerRegistroDePartes(db)
  const fim = agora + maxMinutos * 60_000
  const feitas = []
  const anteriores = Array.isArray(snapResumo.data()?.ultimas) ? snapResumo.data().ultimas : []
  let seguidas = 0
  let parou = ''
  let desdeSalvo = 0
  const salvar = async () => {
    const ultimaRodada = { em: Date.now(), feitas: feitas.length, importadas: feitas.filter((f) => f.status === 'completado').length, parou }
    await ref.set({ ...g.filaParaGravar(estado), ultimaRodada }, { merge: true })
    // o resumo do painel (pequeno): sem o campo pausado, que é do admin
    // as últimas importadas ATRAVESSAM as rodadas (as 10 mais recentes primeiro, com a hora): uma rodada sem
    // importação não apaga a lista do card
    const novas = feitas.filter((f) => f.status === 'completado').reverse().map((f) => ({ chave: f.chave, titulo: f.titulo || '', vozes: f.vozes, em: f.em || Date.now() }))
    const ultimas = [...novas, ...anteriores.filter((u) => !novas.some((n) => n.chave === u.chave))].slice(0, ULTIMAS_DO_CARD)
    await refResumo.set({ naFila: estado.fila.length, hoje: estado.hoje, totais: estado.totais, ultimaRodada, ultimas }, { merge: true })
    desdeSalvo = 0
  }

  try {
  for (const item of [...estado.fila]) {
    if (feitas.length >= maxObras) { parou = `chegou ao máximo da rodada (${maxObras} obras)`; break }
    if (Date.now() > fim) { parou = `o tempo da rodada acabou (${maxMinutos} min)`; break }
    const trava2 = feitas.length && feitas.length % SALVAR_A_CADA === 0 ? await travaDeCusto(db) : null
    if (trava2) { parou = trava2; break }
    // o item: o mesmo motor da importação à mão (functions/loteDublanet.js → processarItemDaFila)
    const r = await processarItemDaFila(ctx, db, FieldValue, estado, item, { partesDe, orcamento })
    if (r.forumFora) {
      // a ficha não respondeu: foi para o fim da fila (na 3ª rodada, sai como ficha lenta); 3 seguidas = o fórum caiu
      if (r.feita) feitas.push(r.feita)
      if (++seguidas >= FALHAS_SEGUIDAS) { parou = 'o DubLanet parou de responder'; break }
      continue
    }
    seguidas = 0
    orcamento -= r.gasto
    if (r.feita) {
      feitas.push(r.feita)
      const f = r.feita
      console.log(`${f.chave} ${f.titulo || ''}${f.versoes ? ' (versões)' : ''}: ${f.status}${f.gravacoes ? ` (${f.vozes} vozes, ~${f.gravacoes} gravações)` : ''}${f.motivo ? ` · ${f.motivo}` : ''}${f.versoes ? ` · ${f.versoes.map((v) => `${v.tid} ${v.status}${v.vozes ? ` ${v.vozes}` : ''}${v.motivo ? ` (${v.motivo})` : ''}`).join(' | ')}` : ''}`)
    }
    if (r.parou) { parou = r.parou; break }
    if (++desdeSalvo >= SALVAR_A_CADA) await salvar()
  }
  if (!parou) parou = estado.fila.length ? '' : 'a fila acabou'
  } finally {
    await salvar() // sempre: o gasto do dia (hoje.gravacoes) não pode se perder
    await ref.set({ rodandoAte: 0 }, { merge: true }) // libera a importação à mão
  }

  const importadas = feitas.filter((f) => f.status === 'completado')
  const linha = `${importadas.length} obras importadas (${importadas.reduce((s, f) => s + f.vozes, 0)} vozes, ~${importadas.reduce((s, f) => s + f.gravacoes, 0)} gravações) · ${feitas.length - importadas.length} não importadas · fila: ${estado.fila.length}${parou ? ` · parou: ${parou}` : ''}`
  console.log(`\n${linha}`)
  const medicao = `Medição do script (sem os gatilhos): ${contador.texto()} · de ${new Date(agora).toISOString()} a ${new Date().toISOString()}`
  console.log(medicao)
  resumo.push(linha, '', medicao, '', ...feitas.map((f) => `- \`${f.chave}\` ${f.titulo || ''}: **${f.status}**${f.vozes ? ` (${f.vozes} vozes)` : ''}${f.motivo ? ` · ${f.motivo}` : ''}`))
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n'))

  // o aviso no celular do admin (só com obra importada; falhar aqui não desfaz nada da rodada)
  const mensagem = mensagemDaRodada(importadas, { naFila: estado.fila.length })
  if (mensagem) {
    try {
      const { avisarAdmins } = require(path.join(__dirname, '..', 'functions', 'avisosAdmin.js'))
      const admins = await avisarAdmins(db, 'dublanet', mensagem)
      console.log(`Aviso no celular: ${admins} admin(s) · ${mensagem.titulo}`)
    } catch (erro) {
      console.log(`O aviso no celular falhou: ${erro?.message || erro}`)
    }
  }
}

principal().catch((erro) => { console.error(erro); process.exitCode = 1 })
