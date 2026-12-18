/*
 * O Lote do DubLanet À MÃO (16/12/2026: desenho em docs/superpowers/specs/2026-12-16-lote-dublanet-manual-design.md).
 * A aba "Lote do DubLanet" do painel (components/admin/LoteDublanetManual.vue) chama esta função uma vez por obra:
 * ela pega o próximo item da fila do tipo pedido e roda o MESMO motor da rodada automática
 * (loteDublanet.js → processarItemDaFila), com as mesmas travas de custo. O que sai aqui sai da fila; o automático
 * segue de onde parou.
 *
 *   importarDoLoteDublanet({ tipo: 'tudo'|'filme'|'serie'|'versoes', contar?: true })
 *   importarDoLoteDublanet({ chave: 'filme:603' })  — "Importar de todas as fontes" no título (18/12/2026): ESTA obra,
 *     esteja ou não na fila. Com tópicos de versão no DubLanet, todas as versões (1ª, redublagens…); senão o tópico
 *     dela. Completa, nunca troca (processarItemDaFila → completarTudo). Sai da fila, se estava nela.
 *   → { fila: { total, filmes, series, versoes }, hoje: { gravacoes, limite, sobra }, feita?, parou? }
 *
 * A trava com a rodada automática: aqui se marca `manualAte` (agora + 3 min) na fila, e a rodada que o encontrar no
 * futuro não roda; a rodada marca `rodandoAte` enquanto roda, e aqui se recusa. O "pausado" do painel vale só para
 * o automático: importar à mão é pedido explícito do admin.
 * Custo extra por obra: a fila e o resumo (2 leituras, 2 gravações); o índice do DubLanet e o registro das partes
 * ficam guardados na instância por 10 minutos.
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { FieldValue } = require('firebase-admin/firestore')
const { adminRequired } = require('./comum')
const g = require('./gerado/dublagem.cjs')

const MANUAL_POR = 3 * 60 * 1000
const GUARDA = 10 * 60 * 1000
const ULTIMAS_DO_CARD = 10
const ORCAMENTO_MINIMO = 60 // como a rodada: abaixo disso, nem uma obra pequena cabe

// as gravações e as leituras do projeto hoje (Cloud Monitoring); null se não deu para ler (aí vale metade do lote)
async function usoDoDiaDoProjeto(agora) {
  try {
    const { serie, tokenDoGoogle, projetoAtual } = require('./consumoFirestore')
    const inicio = g.meiaNoiteDaCota(g.diaDaCota(agora))
    const token = await tokenDoGoogle()
    const periodo = Math.max(60, Math.floor((agora - inicio) / 1000))
    const soma = async (metrica) => (await serie({ projeto: projetoAtual(), token, metrica, inicio, fim: agora, periodo })).reduce((s, p) => s + p[1], 0)
    const [gravacoes, leituras] = await Promise.all([soma('firestore.googleapis.com/document/write_count'), soma('firestore.googleapis.com/document/read_count')])
    return { gravacoes, leituras }
  } catch {
    return null
  }
}

function registrar(exports, { db, REGION_OPTIONS, TMDB_KEY }) {
  // o contexto do motor (o índice do DubLanet, o TMDB, a borda) e o registro das partes: guardados na instância
  let guardado = null
  async function contexto() {
    if (guardado && Date.now() - guardado.em < GUARDA) return guardado
    const { contextoDoServidor } = require('./completarDublanet')
    const { lerRegistroDePartes } = require('./indiceDublador')
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
    guardado = { em: Date.now(), ctx: contextoDoServidor(db, { chaveTmdb: TMDB_KEY.value(), dormir, pausa: 3000 }), partesDe: await lerRegistroDePartes(db) }
    return guardado
  }

  exports.importarDoLoteDublanet = onCall({ ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
    adminRequired(request, 'Só o admin importa o lote do DubLanet.')
    const tipo = g.TIPOS_DO_MANUAL.includes(request.data?.tipo) ? request.data.tipo : 'tudo'
    const agora = Date.now()
    const ref = db.doc('admin/loteDublanet')
    const refResumo = db.doc('admin/lote')
    const [snapFila, snapResumo] = await Promise.all([ref.get(), refResumo.get()])
    const dados = snapFila.data() || {}
    const estado = g.lerFila(dados, g.diaDaCota(agora))
    const numeros = (sobra = null) => ({
      fila: g.contarFila(estado),
      hoje: { gravacoes: estado.hoje.gravacoes, limite: g.LIMITE_DO_LOTE, ...(sobra == null ? {} : { sobra }) },
    })
    if (request.data?.contar) return numeros(Math.max(0, g.LIMITE_DO_LOTE - estado.hoje.gravacoes))

    const parar = (parou) => ({ ...numeros(), parou })
    if (Number(dados.rodandoAte) > agora) return parar('a rodada automática está rodando agora; tente de novo em alguns minutos')
    const pedida = /^(filme|serie):\d+$/.test(String(request.data?.chave || '')) ? request.data.chave : null
    let item = pedida ? null : g.proximoDaFila(estado, tipo)
    if (!pedida && !item) return parar(tipo === 'tudo' ? 'a fila acabou' : `a fila não tem mais ${{ filme: 'filmes', serie: 'séries', versoes: 'obras com versões' }[tipo]}`)
    const { travaDeCusto, processarItemDaFila } = require('./loteDublanet')
    const trava = await travaDeCusto(db)
    if (trava) return parar(trava)
    const uso = await usoDoDiaDoProjeto(agora)
    if (uso && uso.leituras >= g.LEITURAS_DO_DIA_TODO) return parar(`as leituras do dia chegaram a ${uso.leituras} (o limite das automações: ${g.LEITURAS_DO_DIA_TODO})`)
    const orcamento = g.orcamentoDaRodada({ hojeDoLote: estado.hoje.gravacoes, usoDoDia: uso?.gravacoes ?? null })
    if (orcamento < ORCAMENTO_MINIMO) return parar(`o limite do dia acabou (sobram ${orcamento} gravações); amanhã às 05h a cota volta`)

    // a trava com a rodada automática, antes do trabalho (a obra pode levar uns minutos)
    await ref.set({ manualAte: agora + MANUAL_POR }, { merge: true })
    const { ctx, partesDe } = await contexto()
    let r
    try {
      if (pedida) {
        // a obra pedida no título: com tópicos de versão, todas as versões; senão o tópico dela
        const versoes = (await ctx.topicosDasVersoes(await ctx.midiaDaObra(pedida))).length > 0
        item = { curta: g.chaveCurta(pedida), chave: pedida, tid: null, versoes }
      }
      r = await processarItemDaFila(ctx, db, FieldValue, estado, item, { partesDe, orcamento, completarTudo: Boolean(pedida) })
    } catch (erro) {
      // um erro fora do motor (não deveria): a obra fica na fila e o admin vê o motivo
      throw new HttpsError('internal', `Não deu para importar ${item.chave}: ${String(erro?.message || erro).slice(0, 160)}`)
    }

    // salva a fila e o resumo do card (as últimas importadas atravessam as rodadas, como no automático)
    const feita = r.feita
    const ultimaRodada = { em: Date.now(), feitas: feita ? 1 : 0, importadas: feita?.status === 'completado' ? 1 : 0, parou: r.parou || '', manual: true }
    const anteriores = Array.isArray(snapResumo.data()?.ultimas) ? snapResumo.data().ultimas : []
    const nova = feita?.status === 'completado' ? [{ chave: feita.chave, titulo: feita.titulo || '', vozes: feita.vozes, em: feita.em || Date.now() }] : []
    const ultimas = [...nova, ...anteriores.filter((u) => !nova.some((n) => n.chave === u.chave))].slice(0, ULTIMAS_DO_CARD)
    await Promise.all([
      ref.set({ ...g.filaParaGravar(estado), ultimaRodada, manualAte: Date.now() + MANUAL_POR }, { merge: true }),
      refResumo.set({ naFila: estado.fila.length, hoje: estado.hoje, totais: estado.totais, ultimaRodada, ultimas }, { merge: true }),
    ])
    const saida = numeros(Math.max(0, orcamento - (r.gasto || 0)))
    return {
      ...saida,
      feita: feita ? { chave: feita.chave, tipo: feita.chave.split(':')[0], id: Number(feita.chave.split(':')[1]), titulo: feita.titulo || '', status: feita.status, vozes: feita.vozes || 0, adicionais: feita.adicionais || 0, gravacoes: feita.gravacoes || 0, motivo: feita.motivo || null, emParte: Boolean(feita.emParte), versoes: (feita.versoes || []).map((v) => ({ tid: v.tid, status: v.status, vozes: v.vozes || 0, motivo: v.motivo || null })) } : null,
      ...(r.forumFora ? { adiada: item.chave } : {}),
      ...(r.parou ? { parou: r.parou } : {}),
    }
  })
}

module.exports = { registrar }
