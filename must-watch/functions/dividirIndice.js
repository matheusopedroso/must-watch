/*
 * Passo 3 do índice em partes (plano claude/plano-indice-dublador-em-partes.md): dividir o índice de UM
 * dublador grande — dubladores/{id}.obras → dubladores/{id}/partes/{0..N-1}.
 *
 * Tudo num lote só (atômico): as N partes (todas, mesmo vazias), o principal { partes: N, obras: apagar } e o
 * registro indices/partesDosDubladores.dubladores.{id} = N. O principal só é trocado se não mudou desde a
 * leitura (lastUpdateTime): alguém gravou no meio → nada é gravado, rode de novo.
 *
 * Depois do lote, os gatilhos (vinculos.js): o do principal não faz nada (as obras mudaram de lugar, não
 * saíram); os das partes regravam os mesmos pares nos estúdios. Nenhuma exclusão.
 *
 * Custo: 1 leitura (o principal) + 1 lote de N+2 gravações; os gatilhos: N leituras do principal + ~1 por
 * estúdio tocado, e algumas dezenas de gravações nos resumos dos estúdios.
 * Uso: scripts/dividirIndice.cjs (workflow "Dividir índice do dublador"). Testes em tests/dividir-indice.test.mjs.
 */
const {
  partesDoIndice, partesPara, parteDaObra, juntarPartes, dubladorExpandido, REGISTRO_DE_PARTES,
} = require('./gerado/dublagem.cjs')

const { isDeepStrictEqual } = require('node:util')

const MINIMO_DE_ENTRADAS = 1000 // abaixo disso não vale dividir (1 parte só)

// tamanho como o Firestore conta (vinculos.js): texto = bytes + 1, número 8, mapa = nome + 1 + valor, +32 do documento
const { tamanhoDoc } = require('./vinculos')

/*
 * O plano, sem gravar: dados = o principal como está no banco (enxuto, como gravado).
 * → { ok: true, n, total, partes: [{ obras, atualizadoEm }], principalBytes, partesBytes, original }
 *   | { ok: false, motivo }
 */
function planoDeDivisao(dados, agora = Date.now(), { minimo = MINIMO_DE_ENTRADAS } = {}) {
  if (!dados || typeof dados !== 'object') return { ok: false, motivo: 'o dublador não existe' }
  if (partesDoIndice(dados)) return { ok: false, motivo: `já é dividido em ${partesDoIndice(dados)} partes` }
  const obras = dados.obras && typeof dados.obras === 'object' ? dados.obras : {}
  const total = Object.keys(obras).length
  if (total < minimo) return { ok: false, motivo: `só ${total} entradas (o mínimo para dividir é ${minimo})` }
  const n = partesPara(total)
  if (n < 2) return { ok: false, motivo: `${total} entradas cabem numa parte só` }
  const partes = Array.from({ length: n }, () => ({ obras: {}, atualizadoEm: agora }))
  for (const [chave, entrada] of Object.entries(obras)) partes[parteDaObra(chave, n)].obras[chave] = entrada
  const { obras: _obras, ...perfil } = dados
  // a volta tem de ser exata: o índice juntado das partes é o de hoje
  const junto = juntarPartes({ ...perfil, partes: n }, partes)
  delete junto.partes
  if (!isDeepStrictEqual(dubladorExpandido(junto), dubladorExpandido(dados))) {
    return { ok: false, motivo: 'as partes não voltam ao índice de hoje (nada gravado)' }
  }
  return {
    ok: true, n, total, partes,
    principalBytes: tamanhoDoc({ ...perfil, partes: n }),
    partesBytes: partes.map((p) => tamanhoDoc(p)),
    originalBytes: tamanhoDoc(dados),
  }
}

/*
 * Lê o principal, monta o plano e (com gravar) grava o lote.
 * → { ok, motivo?, id, nome, n, total, entradasPorParte, partesBytes, principalBytes, originalBytes, gravado }
 */
async function dividirIndice(db, id, { gravar = false, agora = Date.now(), FieldValue } = {}) {
  const ref = db.collection('dubladores').doc(String(id))
  const snap = await ref.get()
  const dados = snap.exists ? snap.data() || {} : null
  const plano = planoDeDivisao(dados, agora)
  const base = { id: String(id), nome: dados?.nome || null, gravado: false }
  if (!plano.ok) return { ...base, ok: false, motivo: plano.motivo }
  const resumo = {
    ...base, ok: true, n: plano.n, total: plano.total,
    entradasPorParte: plano.partes.map((p) => Object.keys(p.obras).length),
    partesBytes: plano.partesBytes, principalBytes: plano.principalBytes, originalBytes: plano.originalBytes,
  }
  if (!gravar) return resumo
  const lote = db.batch()
  plano.partes.forEach((parte, n) => lote.set(ref.collection('partes').doc(String(n)), parte)) // sem merge: a parte inteira
  // só se o principal não mudou desde a leitura (senão o lote inteiro falha e nada muda)
  lote.update(ref, { partes: plano.n, obras: FieldValue.delete(), partesDesde: agora }, { lastUpdateTime: snap.updateTime })
  lote.set(db.doc(`indices/${REGISTRO_DE_PARTES}`), { dubladores: { [String(id)]: plano.n }, atualizadoEm: agora }, { merge: true })
  await lote.commit()
  return { ...resumo, gravado: true }
}

/*
 * A rotina de domingo confere o registro (indices/partesDosDubladores) com os documentos que ela já leu: quem
 * declara partes e não está no registro (ou o contrário) é acertado. 1 leitura; grava só se mudou.
 * docs: os documentos lidos (com o campo `partes` do principal). → { mudou, dubladores }
 */
async function conferirRegistroDePartes(db, docs, { gravar = false, agora = Date.now() } = {}) {
  const certo = {}
  for (const d of docs) {
    const n = partesDoIndice(d.data() || {})
    if (n) certo[String(d.id)] = n
  }
  const ref = db.doc(`indices/${REGISTRO_DE_PARTES}`)
  const atual = (await ref.get()).data()?.dubladores || {}
  const mudou = JSON.stringify(Object.entries(atual).sort()) !== JSON.stringify(Object.entries(certo).sort())
  if (mudou && gravar) await ref.set({ dubladores: certo, atualizadoEm: agora }) // sem merge: o registro inteiro
  return { mudou, dubladores: Object.keys(certo).length }
}

/*
 * A rotina de domingo divide sozinha quem passou de LIMITE_PARA_DIVIDIR entradas (no máximo MAX_POR_ROTINA
 * por domingo; o resto fica para o próximo). Roda no FIM da rotina: os passos anteriores gravam com o
 * partesDe calculado no começo, e um dividido no meio receberia obras no principal.
 * docs: os documentos lidos (o índice já juntado). Cada um é relido na hora (1 leitura) e só é gravado se
 * não mudou desde então. → { divididos: [{ id, nome, total, n }], pulados: [{ id, motivo }], restantes }
 */
const LIMITE_PARA_DIVIDIR = 1500
const MAX_POR_ROTINA = 5

function candidatosParaDividir(docs, limite = LIMITE_PARA_DIVIDIR) {
  return docs
    .map((d) => ({ id: String(d.id), dados: d.data() || {} }))
    .filter(({ dados }) => !partesDoIndice(dados) && Object.keys(dados.obras || {}).length >= limite)
    .map(({ id, dados }) => ({ id, nome: dados.nome || id, total: Object.keys(dados.obras || {}).length }))
    .sort((a, b) => b.total - a.total)
}

async function dividirOsGrandes(db, docs, { gravar = false, agora = Date.now(), FieldValue, limite = LIMITE_PARA_DIVIDIR, max = MAX_POR_ROTINA } = {}) {
  const candidatos = candidatosParaDividir(docs, limite)
  const divididos = []
  const pulados = []
  if (!gravar) return { divididos: candidatos.slice(0, max).map(({ id, nome, total }) => ({ id, nome, total, simulado: true })), pulados, restantes: Math.max(0, candidatos.length - max) }
  for (const c of candidatos.slice(0, max)) {
    try {
      const r = await dividirIndice(db, c.id, { gravar: true, agora, FieldValue })
      if (r.gravado) divididos.push({ id: c.id, nome: r.nome || c.nome, total: r.total, n: r.n })
      else pulados.push({ id: c.id, motivo: r.motivo })
    } catch (erro) {
      // alguém gravou no meio (lastUpdateTime) ou falhou: fica para o próximo domingo, nada mudou
      pulados.push({ id: c.id, motivo: erro?.message || String(erro) })
    }
  }
  return { divididos, pulados, restantes: Math.max(0, candidatos.length - max) }
}

module.exports = { planoDeDivisao, dividirIndice, conferirRegistroDePartes, candidatosParaDividir, dividirOsGrandes, MINIMO_DE_ENTRADAS, LIMITE_PARA_DIVIDIR, MAX_POR_ROTINA }
