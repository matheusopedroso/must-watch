import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { lerIndiceAberto } from './indicesAbertos.js'
import { indicePublico } from '@/utils/dadosPublicos'
import { apagarCopia, modoTesteAtivo } from '@/services/modoTeste'
import { chaveCurta, lerObrasDubladas, lerVozes, montarVozesDasObras, partesNecessarias } from '@/utils/vozes'
import { cacheDiario } from '@/utils/cacheDiario'
import { tipoDeVoz } from '@/utils/amostrasVoz'
import { chaveDeNome, creditosDoNome, parteDoNome } from '@/utils/creditosFicha'
import { contagensDoIndice, montarIndiceEstudios } from '@/utils/indiceEstudios'

/*
 * Admin → "Atualizar índices": lê dubladores/ e pessoas/ UMA vez cada e monta os
 * índices de leitura a partir dos mesmos documentos:
 *   - indices/dubladoresBusca  (Busca e tela de Dubladores)
 *   - indices/pessoasLocais     (pessoas sem TMDB na Busca)
 *   - indices/vozesDasObras     (Retrospectiva: quem dublou cada obra, utils/vozes.js)
 *   - indices/estudios          (a lista de estúdios num documento, utils/indiceEstudios.js)
 * O servidor também gera o índice da Busca todo domingo (functions/indices.js); este botão
 * serve para atualizar na hora, depois de uma importação grande.
 * As páginas de estúdio (estudiosObras/{slug}) são mantidas pelo servidor a cada gravação.
 * Devolve { dubladores, buscaBytes, locais, vozes, leituras }.
 */
export async function gerarIndicesDeLeituraFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getDocs } = contexto.firestore
  const [dubladoresSnap, pessoasSnap, estudiosSnap, indiceAtual] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'pessoas')),
    getDocs(collection(contexto.db, 'estudios')),
    // os títulos e vozes de cada estúdio são da rotina de domingo: o índice novo guarda os de agora
    contexto.firestore.getDoc(contexto.firestore.doc(contexto.db, 'indices', 'estudios')).catch(() => null),
  ])
  // só o admin gera: o módulo de pessoas fica fora da abertura (main.js lê os planos daqui)
  const { gerarIndiceBuscaDubladoresFirebase, gerarIndicePessoasLocaisFirebase, listaDeDubladores } = await import('./pessoas.js')
  // o índice dividido em partes conta as obras delas (indiceDoDublador.js)
  const { docsComPartes } = await import('./indiceDoDublador.js')
  const docsDubladores = await docsComPartes(contexto, dubladoresSnap.docs)
  // o "Em memória" (tela de Dubladores): quem faleceu, pelos complementos já lidos
  const lista = listaDeDubladores(docsDubladores, new Map(pessoasSnap.docs.map((d) => [d.id, d.data()])))
  const busca = await gerarIndiceBuscaDubladoresFirebase(lista)
  const locais = await gerarIndicePessoasLocaisFirebase({ pessoas: pessoasSnap.docs, dubladores: docsDubladores })
  const vozes = await gravarVozesDasObras(contexto, docsDubladores)
  const contagens = indiceAtual?.exists() ? contagensDoIndice(indiceAtual.data()) : {}
  const indiceEstudios = montarIndiceEstudios(estudiosSnap.docs.map((d) => ({ id: d.id, dados: d.data() })), Date.now(), contagens)
  await contexto.firestore.setDoc(contexto.firestore.doc(contexto.db, 'indices', 'estudios'), indiceEstudios)
  return {
    dubladores: busca.total, buscaBytes: busca.bytes, locais, vozes, estudios: indiceEstudios.total,
    leituras: docsDubladores.length + pessoasSnap.docs.length + estudiosSnap.docs.length + 1,
  }
}

// o mesmo índice que a rotina de domingo grava (functions/vozes.js), na hora
async function gravarVozesDasObras(contexto, docsDubladores) {
  const { doc, setDoc } = contexto.firestore
  const r = montarVozesDasObras(docsDubladores)
  await Promise.all([
    setDoc(doc(contexto.db, 'indices', 'vozesDasObras'), r.principal),
    ...r.extras.map((p, i) => setDoc(doc(contexto.db, 'indices', `vozesDasObras-${i + 1}`), p)),
    setDoc(doc(contexto.db, 'indices', 'obrasDubladas'), r.dubladas),
  ])
  // o selo "Dublado" deste aparelho já usa o índice novo (sem esperar o dia virar)
  cacheObrasDubladas.guardar(r.dubladas)
  return { obras: r.obras, dubladores: r.dubladores, bytes: r.bytes, partes: r.principal.partes }
}

/* Admin → Fila de dublagem → "Pelos testadores": a última contagem (função demandaDeDublagem; utils/demandaDublagem.js) */
export const carregarDemandaDublagemFirebase = () => lerIndice('demandaDublagem')

/* Admin → Auditoria → "Conferir vínculos com a wiki" (rotina de domingo, functions/vinculosWiki.js; utils/vinculosWiki.js) */
export const carregarVinculosWikiFirebase = () => lerIndice('vinculosWiki')

/* Admin → Dublagens: a fila do "Completar versões pela wiki" (rotina de domingo; functions/estudiosVersoes.js) */
export const carregarVersoesPendentesFirebase = () => lerIndice('versoesPendentes')

/*
 * Admin → Dubladores → "Com voz" / "Sem voz": quem tem amostra de voz (indices/amostrasVoz →
 * ids: { [pessoaId]: 'a' (áudio) | 'y' (só YouTube) }). A função salvarAmostrasVoz mantém o índice
 * a cada gravação; a montagem (montarIndiceAmostrasVoz) só lê as pessoas QUE TÊM amostra
 * (orderBy no campo deixa de fora quem não tem: centenas de leituras, não milhares) e grava 1 vez.
 */
export const carregarIndiceAmostrasVozFirebase = () => lerIndice('amostrasVoz')
export async function montarIndiceAmostrasVozFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, query, orderBy, getDocs, doc, setDoc } = contexto.firestore
  // se o Firestore recusar ordenar por um campo de lista (pede índice), lê o cadastro inteiro (1 vez)
  const snap = await getDocs(query(collection(contexto.db, 'pessoas'), orderBy('amostras')))
    .catch(() => getDocs(collection(contexto.db, 'pessoas')))
  const ids = {}
  for (const d of snap.docs) {
    const tipo = tipoDeVoz(d.data()?.amostras)
    if (tipo) ids[d.id] = tipo
  }
  const dados = { ids, completo: true, atualizadoEm: Date.now(), leituras: snap.size }
  await setDoc(doc(contexto.db, 'indices', 'amostrasVoz'), dados)
  return dados
}

// um documento de indices/ gravado pelo servidor (1 leitura; null se ainda não existe).
// Os abertos a todos vêm primeiro da borda (services/firebase/indicesAbertos.js)
async function lerIndice(id) {
  if (!firebaseConfigurado) return null
  if (indicePublico(id)) return lerIndiceAberto(id)
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', id))
  return snap.exists() ? snap.data() : null
}

/*
 * Retrospectiva: quem dublou as obras pedidas (chaves "filme:603"…). Lê o documento principal
 * e só as partes que têm essas obras (quase sempre nenhuma além dele) → { ids, obras }, ou
 * null se o índice ainda não foi gerado. Quem chama guarda só o cruzamento com o histórico.
 */
export async function carregarVozesDasObrasFirebase(chaves = []) {
  const principal = await lerIndice('vozesDasObras')
  if (!principal) return null
  const curtas = chaves.map(chaveCurta).filter(Boolean)
  const partes = partesNecessarias(curtas, Number(principal.partes) || 1).filter((n) => n > 0)
  const extras = await Promise.all(partes.map((n) => lerIndice(`vozesDasObras-${n}`)))
  return lerVozes(principal, extras.filter(Boolean))
}

/*
 * Saídas e chegadas dos streamings (faixa "Saindo do streaming" da Início e os avisos):
 * indices/saindoDoStreaming (rotinas em functions/saindoDoStreaming.js). 1 leitura por aparelho
 * por dia; o cruzamento com o Quero ver e as listas é no aparelho (utils/saindoDoStreaming.js).
 * → { atualizadoEm, itens (saídas), chegadas } ou null.
 */
const cacheSaindoDoStreaming = cacheDiario('mustwatch:saindo-do-streaming')
let pedidoSaindo = null
/* o admin acabou de gerar de novo: a próxima leitura vem do banco */
export function esquecerSaindoDoStreaming() {
  cacheSaindoDoStreaming.esquecer()
  pedidoSaindo = null
}
export function carregarSaindoDoStreamingFirebase() {
  const guardado = cacheSaindoDoStreaming.ler()
  if (guardado) return Promise.resolve(guardado)
  // as faixas da Início montam juntas: um pedido só por sessão (falhou: tenta de novo na próxima)
  pedidoSaindo ||= lerIndice('saindoDoStreaming')
    .then((doc) => {
      const dados = doc ? { atualizadoEm: Number(doc.atualizadoEm) || 0, itens: doc.itens || {}, chegadas: doc.chegadas || {} } : null
      if (dados) cacheSaindoDoStreaming.guardar(dados)
      return dados
    })
    .catch((erro) => { pedidoSaindo = null; throw erro })
  return pedidoSaindo
}

/*
 * Selo "Dublado" e filtro "Com dublagem" do Descobrir: indices/obrasDubladas (rotina de domingo e
 * "Atualizar índices", utils/vozes.js). 1 leitura por aparelho por dia (guardado no aparelho até
 * virar o dia). → Set das chaves curtas; vazio se ainda não existe.
 */
const cacheObrasDubladas = cacheDiario('mustwatch:obras-dubladas', { maxBytes: 600_000 })
export async function carregarObrasDubladasFirebase() {
  let doc = cacheObrasDubladas.ler()
  if (!doc) {
    doc = await lerIndice('obrasDubladas')
    if (doc) cacheObrasDubladas.guardar(doc)
  }
  return lerObrasDubladas(doc)
}

/*
 * Página da pessoa: "Direção de dublagem" e "Tradução" (indices/creditosFicha, rotina de domingo,
 * functions/creditosFicha.js). Lê o documento principal e, se o nome cair noutra parte, só ela;
 * cada um fica guardado no aparelho até virar o dia (1 ou 2 leituras por aparelho por dia).
 *   → { direcao: [obra], traducao: [obra] } (vazio se o índice ainda não existe)
 */
const docsCreditos = new Map() // memória da sessão (vale também quando o aparelho não guardou)
async function docCreditos(parte) {
  if (docsCreditos.has(parte)) return docsCreditos.get(parte)
  const cache = cacheDiario(`mustwatch:creditos-ficha-${parte}`)
  let doc = cache.ler()
  if (!doc) {
    doc = await lerIndice(parte ? `creditosFicha-${parte}` : 'creditosFicha')
    cache.guardar(doc)
  }
  docsCreditos.set(parte, doc)
  return doc
}
/*
 * A ficha de uma obra foi salva (edição, importação): acerta direção e tradução no índice NA HORA,
 * em vez de esperar o domingo (regras em utils/creditosFichaIndice.js). Numa transação: 1 leitura
 * por parte (hoje 1) e 1 gravação por parte que mudou. Parte que passaria do limite fica para o
 * domingo redividir. Este aparelho esquece o que guardou, para a aba já aparecer certa.
 * → true se gravou
 */
const bytesDe = (texto) => new TextEncoder().encode(String(texto || '')).length
export async function atualizarCreditosFichaFirebase(chave, ficha, obra = {}) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, runTransaction } = contexto.firestore
  const { aplicarFichaNoIndice, idParteCreditos, MAXIMO_PARTE_CREDITOS } = await import('@/utils/creditosFichaIndice')
  const ref = (n) => doc(contexto.db, 'indices', idParteCreditos(n))
  const partes = await runTransaction(contexto.db, async (t) => {
    const principal = await t.get(ref(0))
    if (!principal.exists()) return null // índice ainda não montado: o domingo monta
    const total = Math.max(1, Number(principal.data().partes) || 1)
    const extras = []
    for (let n = 1; n < total; n++) extras.push(await t.get(ref(n)))
    const mudancas = aplicarFichaNoIndice([principal.data(), ...extras.map((e) => (e.exists() ? e.data() : {}))], chave, ficha, obra)
    if (mudancas.some((m) => bytesDe(m.dados.nomes) + bytesDe(m.dados.obras) > MAXIMO_PARTE_CREDITOS)) return null
    for (const m of mudancas) t.set(ref(m.n), m.dados, { merge: true })
    return mudancas.map((m) => m.n)
  })
  for (const n of partes || []) {
    docsCreditos.delete(n)
    cacheDiario(`mustwatch:creditos-ficha-${n}`).esquecer()
  }
  return Boolean(partes)
}

export async function carregarCreditosFichaFirebase(nome) {
  const principal = await docCreditos(0)
  if (!principal) return creditosDoNome(null, nome)
  const parte = parteDoNome(chaveDeNome(nome), Number(principal.partes) || 1)
  return creditosDoNome(parte ? await docCreditos(parte) : principal, nome)
}

/*
 * Busca por personagem (indices/personagens + partes; rotina de domingo, functions/personagens.js):
 * o principal (só diz quantas partes) 1 vez por dia; a parte da busca (~200 KB), na memória da
 * sessão — buscar de novo pelas mesmas letras não lê nada. Sem índice ainda: nenhum resultado.
 * As regras (código só baixa quando alguém busca): utils/personagens.js.
 */
const cachePersonagens = cacheDiario('mustwatch:personagens')
const partesPersonagens = new Map() // "atualizadoEm:parte" → promessa do documento
export async function buscarPersonagensFirebase(texto, max = undefined) {
  if (!firebaseConfigurado) return []
  const { juntarPartes, parteDaBusca, personagensDaBusca } = await import('@/utils/personagens')
  let principal = cachePersonagens.ler()
  if (!principal) {
    principal = await lerIndice('personagens')
    if (principal) cachePersonagens.guardar(principal)
  }
  const alvo = parteDaBusca(texto, Number(principal?.partes) || 0)
  if (!alvo) return []
  const chave = `${principal.atualizadoEm}:${alvo.parte}`
  if (!partesPersonagens.has(chave)) {
    // a parte e, se ela não coube num documento, as continuações dela (personagens-N-1…)
    const lerParte = async () => {
      const doc = await lerIndice(`personagens-${alvo.parte}`)
      const extras = Math.min(20, Number(doc?.extras) || 0)
      if (!extras) return doc
      const resto = await Promise.all(Array.from({ length: extras }, (_, k) => lerIndice(`personagens-${alvo.parte}-${k + 1}`)))
      return juntarPartes([doc, ...resto])
    }
    partesPersonagens.set(chave, lerParte().catch((erro) => { partesPersonagens.delete(chave); throw erro }))
  }
  return personagensDaBusca(await partesPersonagens.get(chave), texto, max)
}

/* Página Redublagens: indices/redublagens (rotina de domingo, functions/redublagens.js), 1 leitura por aparelho por dia */
const cacheRedublagens = cacheDiario('mustwatch:redublagens')
export async function carregarRedublagensFirebase() {
  let doc = cacheRedublagens.ler()
  if (!doc) {
    doc = await lerIndice('redublagens')
    if (doc) cacheRedublagens.guardar(doc)
  }
  return doc
}

// tamanho dos documentos que crescem com o cadastro (reconstrução semanal)
export const carregarSaudeFirebase = () => lerIndice('saude')

// cobertura da base: { obras, filmes, series, obrasWiki, vinculos, comEstudio, porOrigem, dubladores, atualizadoEm }
export const carregarCoberturaFirebase = () => lerIndice('cobertura')

/*
 * Faixa "Com a voz de…" da Início: indices/dublagemDestaques (rotina de domingo, destaques.js).
 * 1 leitura por aparelho por dia (guardado no localStorage até virar o dia); null se ainda não existe.
 * → [{ id, nome, foto, total, obras: [{ chave, tipo, id, titulo, poster, ano, personagem }] }]
 */
const CHAVE_DESTAQUES = 'mustwatch:dublagem-destaques'
const diaDeHoje = () => new Date().toDateString()
export function lerDestaquesDublagem(doc) {
  if (!doc || typeof doc.dados !== 'string') return []
  let bruto
  try { bruto = JSON.parse(doc.dados) } catch { return [] }
  return (Array.isArray(bruto) ? bruto : []).map(([id, nome, foto, total, obras]) => ({
    id, nome, foto, total,
    obras: (obras || []).map(([chave, titulo, poster, ano, personagem]) => {
      const [tipo, numero] = String(chave).split(':')
      return { chave, tipo, id: Number(numero), titulo, poster, ano, personagem }
    }),
  }))
}
export async function carregarDestaquesDublagemFirebase() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_DESTAQUES) || 'null')
    if (salvo?.dia === diaDeHoje() && salvo.doc) return lerDestaquesDublagem(salvo.doc)
  } catch { /* sem cópia */ }
  const doc = await lerIndice('dublagemDestaques')
  if (doc) {
    try { localStorage.setItem(CHAVE_DESTAQUES, JSON.stringify({ dia: diaDeHoje(), doc })) } catch { /* sem espaço */ }
  } else if (modoTesteAtivo()) {
    // ainda não gerado: não guarda "não existe" (nem no aparelho, nem na cópia do modo de teste),
    // senão a faixa só apareceria no dia seguinte (ou nunca, no modo de teste)
    await apagarCopia('doc:indices/dublagemDestaques')
  }
  return lerDestaquesDublagem(doc)
}

/*
 * Faixa "Em alta, com a voz de…" da Início: indices/atoresEmAlta (functions/atoresEmAlta.js, todo dia).
 * 1 leitura por aparelho por dia, como os destaques; null/vazio se ainda não existe.
 * → [{ id, nome, foto, vozes: [{ id, nome, foto, obras, titulo, chave }] }]
 */
const CHAVE_EM_ALTA = 'mustwatch:atores-em-alta'
export function lerAtoresEmAlta(doc) {
  if (!doc || typeof doc.dados !== 'string') return []
  let bruto
  try { bruto = JSON.parse(doc.dados) } catch { return [] }
  return (Array.isArray(bruto) ? bruto : []).map(([id, nome, foto, vozes]) => ({
    id, nome, foto,
    vozes: (vozes || []).map(([vozId, vozNome, vozFoto, obras, titulo, chave]) => ({ id: vozId, nome: vozNome, foto: vozFoto, obras, titulo, chave })),
  }))
}
export async function carregarAtoresEmAltaFirebase() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_EM_ALTA) || 'null')
    if (salvo?.dia === diaDeHoje() && salvo.doc) return lerAtoresEmAlta(salvo.doc)
  } catch { /* sem cópia */ }
  const doc = await lerIndice('atoresEmAlta')
  if (doc) {
    try { localStorage.setItem(CHAVE_EM_ALTA, JSON.stringify({ dia: diaDeHoje(), doc })) } catch { /* sem espaço */ }
  }
  return lerAtoresEmAlta(doc)
}

/* ──────────────────────────────────────────────────────────────────────────
 * Matriz de planos (indices/planos): o que cada plano libera, montado pelo admin.
 *
 * Mesma economia dos destaques: UMA leitura por aparelho por dia, guardada no
 * localStorage com a data. Quem nunca viu o documento (ou está sem rede) usa o padrão do
 * código — utils/planos.js devolve o padrão para qualquer coisa que não seja uma matriz boa.
 * O admin que acabou de salvar não espera o dia virar: salvar já atualiza a cópia local.
 * ────────────────────────────────────────────────────────────────────────── */
const CHAVE_PLANOS = 'mustwatch:planos'

/* a cópia que já está no aparelho, sem esperar nada: serve para o primeiro quadro */
export function lerPlanosDoAparelho() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_PLANOS) || 'null')
    return salvo?.doc || null
  } catch {
    return null
  }
}

export async function carregarPlanosFirebase() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_PLANOS) || 'null')
    if (salvo?.dia === diaDeHoje() && salvo.doc) return salvo.doc
  } catch { /* sem cópia */ }

  const doc = await lerIndice('planos')
  if (doc) {
    try { localStorage.setItem(CHAVE_PLANOS, JSON.stringify({ dia: diaDeHoje(), doc })) } catch { /* sem espaço */ }
  }
  return doc
}

/* admin: grava a matriz e já deixa a cópia deste aparelho em dia */
export async function salvarPlanosFirebase(matriz) {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc: documento, setDoc } = contexto.firestore
  const dados = { versao: 1, atualizadoEm: Date.now(), ...matriz }
  await setDoc(documento(contexto.db, 'indices', 'planos'), dados)
  try { localStorage.setItem(CHAVE_PLANOS, JSON.stringify({ dia: diaDeHoje(), doc: dados })) } catch { /* sem espaço */ }
  return dados
}
