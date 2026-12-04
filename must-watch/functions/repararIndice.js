/*
 * Reparo do índice dos dubladores (passo 1 da rotina semanal, depois da limpeza dos soltos).
 *
 * Dois desencontros entre dublagens/{obra} (a fonte de verdade) e dubladores/{id}.obras:
 *   - "para revisar": o dublador está na obra, mas a entrada do índice aponta para OUTRO ator
 *     (ator trocado ou transferido; a entrada certa ficou para trás ou foi gravada ao lado);
 *   - "faltando": o par obra + ator + dublador está na obra e não tem entrada no índice.
 * O reparo cria as entradas que faltam e só então apaga as que apontam para o ator errado:
 * a obra nunca some da página do dublador. A entrada nova sai dos dados que existem:
 *   - a obra (título, pôster, ano): da entrada errada do mesmo dublador, ou do índice do ator;
 *   - o ator (nome, personagem): de atoresDublados/{ator} — só os poucos que faltam são lidos;
 *   - a foto do ator: a da entrada errada ou, sem ela, a que o mesmo ator já tem no índice de
 *     outro dublador (fotosDosAtores, sem leitura a mais) — atoresDublados/ não guarda foto;
 *   - o dublador (foto, estúdio, temporadas…): da lista da obra.
 * Sem `adicionadoEm` novo (a obra não é nova para quem segue o dublador: não vira aviso).
 * A função espelharVinculos leva tudo para vinculos/ e para a página de cada estúdio.
 */
const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}
const CAMPOS_OBRA = ['chave', 'tipo', 'id', 'titulo', 'poster', 'ano']
const texto = (v, max) => (v ? String(v).trim().slice(0, max) : null)

// os nomes de estúdio de quem está na lista (por temporada, quando há mais de um)
const estudiosDaLista = (d) => (Array.isArray(d?.estudios) && d.estudios.length > 1
  ? d.estudios.map((e) => (typeof e === 'string' ? e : e?.nome)).filter(Boolean)
  : null)

/*
 * O que fazer, sem gravar nada:
 *   criar:  [{ dubladorId, chaveIndice, chave, atorId, d, base }]  (base: a entrada errada, se houver)
 *   apagar: [{ dubladorId, chaveIndice }]                           (as que apontam para o ator errado)
 * Uma entrada errada só sai quando o dublador fica com outra entrada da mesma obra.
 */
function planoDeReparo(docsDubladores = [], { revisar = [], ausentes = [] } = {}) {
  const obrasDe = new Map(docsDubladores.map((d) => [d.id, dadosDe(d).obras || {}]))
  const errada = new Map(revisar.map((r) => [`${r.dubladorId}|${r.chave}`, r]))
  const criar = ausentes.filter(Boolean).map((a) => {
    const r = errada.get(`${a.dubladorId}|${a.chave}`)
    return { ...a, chaveIndice: `${a.chave}|${a.atorId}`, base: r ? obrasDe.get(a.dubladorId)?.[r.chaveIndice] || null : null }
  })
  // fica com a obra: já tinha outra entrada certa, ou vai ganhar uma agora
  const ficaCom = new Set(criar.map((c) => `${c.dubladorId}|${c.chave}`))
  const erradas = new Set(revisar.map((r) => `${r.dubladorId}|${r.chaveIndice}`))
  const precisa = new Set(revisar.map((r) => r.dubladorId)) // só os dubladores com entrada errada
  for (const id of precisa) {
    for (const [chaveIndice, e] of Object.entries(obrasDe.get(id) || {})) {
      if (e?.chave && !erradas.has(`${id}|${chaveIndice}`)) ficaCom.add(`${id}|${e.chave}`)
    }
  }
  const apagar = revisar
    .filter((r) => ficaCom.has(`${r.dubladorId}|${r.chave}`))
    .map((r) => ({ dubladorId: r.dubladorId, chaveIndice: r.chaveIndice }))
  return { criar, apagar }
}

/*
 * atorId → a foto do ator que mais aparece no índice dos dubladores (a foto do TMDB, gravada na
 * importação). Usa os documentos já lidos: nenhuma leitura a mais.
 */
function fotosDosAtores(docsDubladores = []) {
  const contagem = new Map() // atorId → Map(foto → vezes)
  for (const d of docsDubladores) {
    for (const e of Object.values(dadosDe(d).obras || {})) {
      if (!e?.atorFoto || e.atorId == null) continue
      const id = String(e.atorId)
      const fotos = contagem.get(id) || new Map()
      fotos.set(e.atorFoto, (fotos.get(e.atorFoto) || 0) + 1)
      contagem.set(id, fotos)
    }
  }
  return new Map([...contagem].map(([id, fotos]) => [id, [...fotos].sort((a, b) => b[1] - a[1])[0][0]]))
}

/*
 * As entradas novas, prontas para gravar. atoresDublados: Map(atorId → documento) só dos atores
 * de `criar`. A que não tem de onde tirar a obra fica de fora (conta em semDados).
 */
function montarEntradas(criar, atoresDublados = new Map(), agora = Date.now(), fotos = new Map()) {
  const prontas = []
  let semDados = 0
  for (const c of criar) {
    const ator = atoresDublados.get(String(c.atorId)) || {}
    const daObra = ator.obras?.[c.chave] || null
    const fonteObra = daObra || c.base
    if (!fonteObra) { semDados++; continue }
    const obra = Object.fromEntries(CAMPOS_OBRA.map((k) => [k, fonteObra[k] ?? null]))
    obra.chave = c.chave
    const d = c.d || {}
    prontas.push({
      dubladorId: c.dubladorId,
      chaveIndice: c.chaveIndice,
      nome: texto(d.nome, 120),
      entrada: {
        ...obra,
        atorId: /^\d+$/.test(String(c.atorId)) ? Number(c.atorId) : String(c.atorId),
        atorNome: texto(ator.nome, 120),
        atorFoto: texto((c.base && String(c.base.atorId) === String(c.atorId) ? c.base.atorFoto : null) || fotos.get(String(c.atorId)), 300),
        personagem: texto(daObra?.personagem, 200),
        dubladorFoto: texto(d.foto, 300),
        estudio: texto(d.estudio, 120),
        estudios: estudiosDaLista(d),
        temporadas: Array.isArray(d.temporadas) ? d.temporadas : [],
        observacao: texto(d.observacao, 80),
        origem: d.origem || c.base?.origem || null,
        atualizadoEm: agora,
        // a data em que a obra entrou para ele continua a da entrada antiga (sem aviso de "novo")
        ...(c.base?.adicionadoEm ? { adicionadoEm: c.base.adicionadoEm } : {}),
      },
    })
  }
  return { prontas, semDados }
}

// cópia dos documentos com o reparo (para o resto da rotina usar os dados certos)
function comReparo(docsDubladores, prontas, apagar) {
  const mexidos = new Set([...prontas.map((p) => p.dubladorId), ...apagar.map((a) => a.dubladorId)])
  const lista = docsDubladores.map((d) => {
    if (!mexidos.has(d.id)) return d
    const dados = dadosDe(d)
    const obras = { ...(dados.obras || {}) }
    for (const a of apagar) if (a.dubladorId === d.id) delete obras[a.chaveIndice]
    for (const p of prontas) if (p.dubladorId === d.id) obras[p.chaveIndice] = p.entrada
    return { id: d.id, data: () => ({ ...dados, obras }) }
  })
  // dublador que ainda não tinha documento
  for (const p of prontas) {
    if (lista.some((d) => d.id === p.dubladorId)) continue
    const obras = Object.fromEntries(prontas.filter((x) => x.dubladorId === p.dubladorId).map((x) => [x.chaveIndice, x.entrada]))
    lista.push({ id: p.dubladorId, data: () => ({ nome: p.nome, obras }) })
  }
  return lista
}

/* Lê só os atores necessários e monta o reparo, sem gravar. → { criadas, apagadas, semDados, leituras, prontas, apagaveis } */
async function prepararReparo(db, docsDubladores, encontrados, agora = Date.now()) {
  const { criar, apagar } = planoDeReparo(docsDubladores, encontrados)
  const ids = [...new Set(criar.map((c) => String(c.atorId)))]
  const atores = new Map()
  if (ids.length) {
    const docs = await db.getAll(...ids.map((id) => db.collection('atoresDublados').doc(id)))
    for (const d of docs) if (d.exists) atores.set(d.id, d.data())
  }
  const { prontas, semDados } = montarEntradas(criar, atores, agora, fotosDosAtores(docsDubladores))
  // entrada errada cuja certa não pôde ser criada: fica (a obra não pode sumir da página dele)
  const criadas = new Set(prontas.map((p) => `${p.dubladorId}|${p.entrada.chave}`))
  const semEntradaCerta = new Set(criar.map((c) => `${c.dubladorId}|${c.chave}`).filter((k) => !criadas.has(k)))
  const apagaveis = apagar.filter((a) => !semEntradaCerta.has(`${a.dubladorId}|${a.chaveIndice.split('|')[0]}`))
  return { criadas: prontas.length, apagadas: apagaveis.length, semDados, leituras: ids.length, prontas, apagaveis }
}

/* Grava: primeiro as entradas que faltam, depois apaga as do ator errado. → { falhas } */
// partesDe(id): quantas partes o dublador tem (0 = não dividido; indiceDublador.js) — a entrada vai para onde mora
async function gravarReparo(db, { prontas = [], apagaveis = [] }, partesDe = () => 0) {
  const { atualizacoesPorDocumento } = require('./indiceDublador')
  const { rotearGravacoesDoDublador } = require('./gerado/dublagem.cjs')
  const { FieldPath, FieldValue } = require('firebase-admin/firestore')
  let falhas = 0
  const vigiar = (p) => p.catch(() => { falhas++ })
  const escritor = db.bulkWriter()
  const { entradaParaGravar } = require('./gerado/dublagem.cjs')
  const apagar = () => FieldValue.delete()
  // set com merge: cria o documento de quem ainda não tinha; a obra vai enxuta e a foto do
  // dublador fica no documento (src/utils/indiceCompacto.js)
  for (const p of prontas) {
    const foto = p.entrada?.dubladorFoto
    const gravacao = [`dubladores/${p.dubladorId}`, {
      ...(p.nome ? { nome: p.nome } : {}),
      ...(foto ? { foto } : {}),
      obras: { [p.chaveIndice]: entradaParaGravar(p.entrada, apagar) },
    }]
    for (const [caminho, valor] of rotearGravacoesDoDublador([gravacao], partesDe)) vigiar(escritor.set(db.doc(caminho), valor, { merge: true }))
  }
  await escritor.flush()
  for (const a of apagaveis) {
    const docs = atualizacoesPorDocumento(db, a.dubladorId, [a], partesDe(String(a.dubladorId)), (x) => [new FieldPath('obras', x.chaveIndice), FieldValue.delete()])
    for (const { ref, pares } of docs) vigiar(escritor.update(ref, ...pares))
  }
  await escritor.close()
  return { falhas }
}

module.exports = { planoDeReparo, montarEntradas, comReparo, prepararReparo, gravarReparo, fotosDosAtores }
