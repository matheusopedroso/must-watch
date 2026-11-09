/*
 * Busca por personagem ("quem dubla o Goku?"): de cada dublador (dubladores/{id}.obras, que já
 * guarda o personagem de cada papel) para os personagens. Montado pela rotina semanal (rotina.js)
 * com os documentos de dubladores/ que ela JÁ leu: nenhuma leitura a mais (só a do documento
 * principal anterior, para apagar partes que sobraram); 1 gravação por parte, por semana.
 *
 *   indices/personagens      → { versao: 1, atualizadoEm, partes: N, total }
 *   indices/personagens-0…   → { versao: 1, itens: JSON, obras: JSON, vozes: JSON, extras? }
 *   indices/personagens-N-1… → as continuações da parte N quando ela não cabe em 1 MB (extras: quantas)
 *     itens = [["Homer Simpson", "s456", 0, "Dan Castellaneta"], …]  (personagem, obra curta, voz, ator)
 *     obras = { "s456": ["Os Simpsons", "/poster.jpg", "1989"] }       (só as da parte)
 *     vozes = [["7339", "Carlos Alberto"], …]                           (só as da parte; o índice acima aponta aqui)
 *
 * Cada papel vai para a parte de CADA palavra do nome do personagem (pelas 2 primeiras letras):
 * "Homer Simpson" está nas partes de "ho" e de "si" — a busca por "Simpson" acha. O app lê só a
 * parte das 2 primeiras letras da primeira palavra buscada (src/utils/personagens.js faz igual).
 * Partes pequenas de propósito (~200 KB): é o que o celular baixa a cada busca nova.
 */
const { chaveCurta, hashTexto } = require('./vozes')

const ALVO_BYTES = 200_000
// o que cabe num documento de parte (o Firestore aceita até 1 MiB, com folga para os outros campos)
const LIMITE_DOC_PARTE = 900_000
// palavras que não identificam o personagem (e encheriam a parte delas)
const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'the', 'of', 'el', 'la', 'le', 'mr', 'mrs', 'dr', 'sr', 'sra'])
// papéis que não são personagem (o próprio ator, figuração)
const NAO_PERSONAGEM = /^(ele|ela|eles|elas|si) mesm[oa]s?$|^(self|himself|herself|themselves)$|^vozes adicionais$|^voz$|^varias vozes$/

/* "Homer Simpson (voz)" / "HÓMER  SIMPSON" → "homer simpson" (o mesmo de src/utils/personagens.js) */
const normalizarNome = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

const palavrasDoNome = (nome) => [...new Set(normalizarNome(nome).split(' ').filter((p) => p.length >= 2 && !PARADAS.has(p)))]
const prefixo = (palavra) => palavra.slice(0, 2)
const parteDoPrefixo = (pre, partes) => (partes > 1 ? hashTexto(pre) % partes : 0)

/* o nome como aparece: sem "(voz)", sem espaços sobrando */
const limparPersonagem = (texto) => String(texto || '').replace(/\s*\((voz|voice|uncredited|não creditado)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim()

function montarPersonagens(docsDubladores = [], agora = Date.now(), alvo = ALVO_BYTES, limite = LIMITE_DOC_PARTE) {
  const papeis = []          // { nome, curta, vozId, vozNome, ator, prefixos }
  const obras = {}           // curta → [titulo, poster, ano]
  const vistos = new Set()
  for (const d of docsDubladores) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const vozNome = String(dados.nome || '').trim()
    if (!vozNome || dados.desativado) continue
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      const nome = limparPersonagem(e?.personagem)
      const curta = chaveCurta(e?.chave)
      const norm = normalizarNome(nome)
      if (!nome || !curta || !norm || NAO_PERSONAGEM.test(norm)) continue
      const chave = `${norm}|${curta}|${d.id}`
      if (vistos.has(chave)) continue
      vistos.add(chave)
      const prefixos = [...new Set(palavrasDoNome(nome).map(prefixo))]
      if (!prefixos.length) continue
      obras[curta] ||= [String(e.titulo || ''), e.poster || null, e.ano ? String(e.ano).slice(0, 4) : null]
      papeis.push({ nome: nome.slice(0, 120), curta, vozId: String(d.id), vozNome, ator: String(e.atorNome || '').slice(0, 120), prefixos })
    }
  }

  // quantas partes: o tamanho de tudo (contando a repetição por palavra) dividido pelo alvo
  const bytesPapel = (p) => p.nome.length + p.curta.length + p.ator.length + 16
  const total = papeis.reduce((s, p) => s + bytesPapel(p) * p.prefixos.length, 0) + Object.keys(obras).length * 60
  const partes = Math.max(1, Math.ceil(total / alvo))

  // os papéis de cada parte (a parte de cada palavra do nome)
  const porParte = Array.from({ length: partes }, () => [])
  for (const p of papeis) {
    for (const n of new Set(p.prefixos.map((pre) => parteDoPrefixo(pre, partes)))) porParte[n].push(p)
  }
  // uma parte que passa do limite do Firestore (1 MB): um prefixo muito comum ("ma", "ca") não se
  // divide pelo hash, então ela segue em continuações (personagens-45-1, -2…) e diz quantas tem
  const blocos = porParte.map((lista) => emBlocos(lista, obras, limite))
  return {
    principal: {
      versao: 1, atualizadoEm: agora, partes, total: papeis.length,
      // as continuações que existem (para a próxima semana apagar as que sobrarem)
      continuacoes: blocos.flatMap((b, n) => b.slice(1).map((_, k) => `${n}-${k + 1}`)),
    },
    partes: blocos.map((b) => (b.length > 1 ? { ...b[0], extras: b.length - 1 } : b[0])),
    continuacoes: blocos.map((b) => b.slice(1)),
  }
}

// um documento de parte: os papéis, as obras e as vozes deles (o item aponta a voz pela posição)
function docDaParte(lista, obras) {
  const itens = []
  const obrasDoc = {}
  const vozes = []
  const posVoz = new Map()
  for (const p of lista) {
    if (!posVoz.has(p.vozId)) { posVoz.set(p.vozId, vozes.length); vozes.push([p.vozId, p.vozNome]) }
    itens.push([p.nome, p.curta, posVoz.get(p.vozId), p.ator])
    obrasDoc[p.curta] ||= obras[p.curta]
  }
  return { versao: 1, itens: JSON.stringify(itens), obras: JSON.stringify(obrasDoc), vozes: JSON.stringify(vozes) }
}
const bytesDoDoc = (d) => Buffer.byteLength(d.itens) + Buffer.byteLength(d.obras) + Buffer.byteLength(d.vozes)

// a parte em blocos que cabem no documento (quase sempre um só)
function emBlocos(lista, obras, limite = LIMITE_DOC_PARTE) {
  const inteiro = docDaParte(lista, obras)
  if (bytesDoDoc(inteiro) <= limite) return [inteiro]
  const blocos = []
  let atual = []
  let bytes = 0
  for (const p of lista) {
    // o papel + a obra e a voz que ele pode trazer (estimativa por cima)
    const custo = p.nome.length * 2 + p.ator.length * 2 + p.curta.length * 2 + p.vozNome.length * 2 + 120
    if (atual.length && bytes + custo > limite * 0.8) { blocos.push(docDaParte(atual, obras)); atual = []; bytes = 0 }
    atual.push(p)
    bytes += custo
  }
  if (atual.length) blocos.push(docDaParte(atual, obras))
  return blocos
}

const resumoDosPersonagens = (r) => ({ papeis: r.principal.total, partes: r.principal.partes, continuacoes: r.principal.continuacoes.length, bytes: Math.max(0, ...r.partes.map(bytesDoDoc), ...r.continuacoes.flat().map(bytesDoDoc)) })

async function gravarPersonagens(db, docsDubladores, agora = Date.now()) {
  const r = montarPersonagens(docsDubladores, agora)
  const indices = db.collection('indices')
  const anterior = await indices.doc('personagens').get().then((s) => (s.exists ? s.data() : {})).catch(() => ({}))
  // as partes (e as continuações) primeiro, o principal (que diz quantas são) por último: o app nunca lê parte que falta
  await Promise.all([
    ...r.partes.map((p, i) => indices.doc(`personagens-${i}`).set(p)),
    ...r.continuacoes.flatMap((lista, i) => lista.map((p, k) => indices.doc(`personagens-${i}-${k + 1}`).set(p))),
  ])
  await indices.doc('personagens').set(r.principal)
  // sobrou parte ou continuação da semana passada: apaga
  const antigas = Math.max(0, (Number(anterior.partes) || 0) - r.partes.length)
  const novas = new Set(r.principal.continuacoes)
  const sobras = [
    ...Array.from({ length: antigas }, (_, i) => `personagens-${r.partes.length + i}`),
    ...(Array.isArray(anterior.continuacoes) ? anterior.continuacoes : []).filter((c) => !novas.has(c)).map((c) => `personagens-${c}`),
  ]
  await Promise.all(sobras.map((id) => indices.doc(id).delete()))
  return resumoDosPersonagens(r)
}

module.exports = { LIMITE_DOC_PARTE, montarPersonagens, gravarPersonagens, resumoDosPersonagens, normalizarNome, palavrasDoNome, parteDoPrefixo, limparPersonagem }
