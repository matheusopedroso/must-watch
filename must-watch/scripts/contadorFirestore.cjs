/*
 * Contador de leituras e gravações do Firestore DENTRO de um script (Admin SDK), por coleção. Só conta: não muda
 * nada do que é lido ou gravado. Usado pela rodada do lote (scripts/rodadaLoteDublanet.cjs) para separar o custo do
 * script do custo dos gatilhos (espelharVinculos) — a medição de 18/12/2026 (o lote parava na trava de leituras).
 *   const contador = instalarContador(db)   // antes de ler ou gravar
 *   contador.resumo() → { leituras, gravacoes, porColecao: { 'dublagens': { leituras, gravacoes }, 'dubladores/partes': … } }
 * Como o Firestore cobra: 1 leitura por documento devolvido (consulta vazia: 1); 1 gravação por set/update/create/delete.
 * As classes vêm da própria instância (db.doc().constructor…): não depende de achar o pacote @google-cloud/firestore.
 */

// 'dubladores/123/partes/0' → 'dubladores/partes' (as coleções do caminho, sem os ids)
const colecaoDe = (caminho) => String(caminho || '').split('/').filter((_, i) => i % 2 === 0).join('/') || '?'

function instalarContador(db) {
  const porColecao = {}
  const somar = (colecao, campo, n) => {
    porColecao[colecao] ||= { leituras: 0, gravacoes: 0 }
    porColecao[colecao][campo] += n
  }
  const Documento = db.doc('x/y').constructor
  const Consulta = Object.getPrototypeOf(db.collection('x').constructor.prototype).constructor
  const Lote = db.batch().constructor
  const Banco = db.constructor
  if (Documento.prototype.__contado) return Documento.prototype.__contado

  const get = Documento.prototype.get
  Documento.prototype.get = async function (...args) {
    const snap = await get.apply(this, args)
    somar(colecaoDe(this.path), 'leituras', 1)
    return snap
  }
  const getAll = Banco.prototype.getAll
  Banco.prototype.getAll = async function (...args) {
    const snaps = await getAll.apply(this, args)
    for (const s of snaps) somar(colecaoDe(s.ref?.path), 'leituras', 1)
    return snaps
  }
  const consultar = Consulta.prototype.get
  Consulta.prototype.get = async function (...args) {
    const snap = await consultar.apply(this, args)
    const caminho = this._queryOptions?.parentPath ? `${this._queryOptions.parentPath.relativeName || ''}/${this._queryOptions.collectionId}` : snap.docs[0]?.ref?.path
    somar(colecaoDe(String(caminho || '?').replace(/^\//, '')), 'leituras', Math.max(1, snap.size))
    return snap
  }
  // set/update/create/delete do documento, da transação e do BulkWriter passam todos por um WriteBatch
  for (const metodo of ['set', 'update', 'create', 'delete']) {
    const original = Lote.prototype[metodo]
    if (typeof original !== 'function') continue
    Lote.prototype[metodo] = function (ref, ...resto) {
      somar(colecaoDe(ref?.path), 'gravacoes', 1)
      return original.call(this, ref, ...resto)
    }
  }

  const contador = {
    resumo() {
      const total = (campo) => Object.values(porColecao).reduce((s, c) => s + c[campo], 0)
      return { leituras: total('leituras'), gravacoes: total('gravacoes'), porColecao: JSON.parse(JSON.stringify(porColecao)) }
    },
    // "2310 leituras, 1840 gravações · dubladores 900 L / 820 G · dublagens 15 L / 15 G…" (as maiores primeiro)
    texto() {
      const r = contador.resumo()
      const partes = Object.entries(r.porColecao)
        .sort((a, b) => (b[1].leituras + b[1].gravacoes) - (a[1].leituras + a[1].gravacoes))
        .map(([c, v]) => `${c} ${v.leituras} L / ${v.gravacoes} G`)
      return `${r.leituras} leituras, ${r.gravacoes} gravações · ${partes.join(' · ') || 'nada'}`
    },
  }
  Documento.prototype.__contado = contador
  return contador
}

module.exports = { instalarContador, colecaoDe }
