import { chaveDoPar } from '@/utils/dubladorParecido'
import { dubladorExpandido } from '@/utils/indiceCompacto'
import { cacheDiario } from '@/utils/cacheDiario'
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'
import { limparAmostras } from '@/utils/amostrasVoz'
import { REDES, limparPerfilDublagem } from '@/utils/perfilDublagem'
import { origemBiografiaValida } from '@/utils/origemDublagem'
import { CAMPOS_ORIGEM, codigoWikidata, limparLinks, limparOrigens } from '@/utils/origemPessoa'
import { dividirIndiceBusca, idParteBusca, marcaDeFalecimento, montarIndiceBusca, lerIndiceBusca } from '@/utils/indiceBusca'
import { PREFIXO_FOTO_WIKI } from '@/utils/fotoDaWiki'

/*
 * Firebase — pessoas: complemento local (pessoas/{id}) e índice leve de pessoas sem TMDB.
 */
/* ------------------------------------------------------------------
 * Complemento local de pessoas: pessoas/{id}
 *   id = id do TMDB ("1234") ou id local ("mw-nome") para quem não tem TMDB.
 *   { nome?, foto?, biografia?, origemBiografia? ('manual' | 'gerada' | 'wiki'), localNascimento?, nascimento?, falecimento?, atualizadoEm }
 *   perfilDublagem?: o perfil profissional da Dublagem Wiki (utils/perfilDublagem.js)
 * Para quem tem TMDB, cada campo só aparece quando o TMDB não tem aquele dado.
 * ------------------------------------------------------------------ */
// creditoFoto: autor e licença da foto do Wikimedia Commons ("Fulano · CC BY-SA 4.0"), que a licença exige mostrar
const CAMPOS_PESSOA = ['nome', 'foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento', 'situacao', 'creditoFoto']
const LIMITES_PESSOA = { nome: 120, foto: 500, biografia: 5000, localNascimento: 160, nascimento: 10, falecimento: 10, situacao: 12, creditoFoto: 200 }
// campos em que o dado local prevalece sobre o TMDB ("Usar: Meu")
const CAMPOS_SOBREPOR = ['nome', 'foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento', 'situacao']

function lerComplementoPessoa(dados) {
  const saida = {}
  for (const campo of CAMPOS_PESSOA) {
    if (typeof dados?.[campo] === 'string' && dados[campo].trim()) saida[campo] = dados[campo]
  }
  if (!['ativo', 'aposentado', 'falecido'].includes(saida.situacao)) delete saida.situacao
  const sobrepor = Array.isArray(dados?.sobrepor) ? dados.sobrepor.filter((c) => CAMPOS_SOBREPOR.includes(c)) : []
  if (sobrepor.length) saida.sobrepor = sobrepor
  // star talent: celebridade convidada para dublar (não é dublador de carreira)
  if (dados?.starTalent === true) saida.starTalent = true
  // de onde veio a biografia (o crédito na página da pessoa depende disso)
  const origem = origemBiografiaValida(dados?.origemBiografia)
  if (origem && saida.biografia) saida.origemBiografia = origem
  // Wikidata: o código (para a rotina de falecimentos) e os links da página; de onde veio cada dado
  const wikidata = codigoWikidata(dados?.wikidata)
  if (wikidata) saida.wikidata = wikidata
  const links = limparLinks(dados?.links)
  if (Object.keys(links).length) saida.links = links
  const origens = limparOrigens(dados?.origens)
  for (const c of Object.keys(origens)) if (!saida[c]) delete origens[c]
  if (Object.keys(origens).length) saida.origens = origens
  // amostras de voz (YouTube, utils/amostrasVoz.js): pequenas, vêm junto
  const amostras = limparAmostras(dados?.amostras)
  if (amostras.length) saida.amostras = amostras
  // perfil profissional (Dublagem Wiki): pequeno, vem junto — mostrar não custa leitura
  const perfilDublagem = limparPerfilDublagem(dados?.perfilDublagem)
  if (perfilDublagem) saida.perfilDublagem = perfilDublagem
  return saida
}

/*
 * O perfil profissional para gravar com merge: o mapa INTEIRO, com deleteField() em cada campo que
 * não veio — com merge, campo de mapa que fica de fora continua o antigo, e um mapa vazio apagaria
 * tudo (o problema de 27/10 no índice dos dubladores). Sem nada → apaga o campo todo.
 */
const CAMPOS_PERFIL_DUBLAGEM = ['nomeCompleto', 'ocupacoes', 'inicio', 'saida', 'primeiro', 'ultimo', 'locais', 'status', 'empresas', 'familia', 'redes', 'fonte', 'editados']
export function perfilDublagemParaGravar(perfil, apagar) {
  const limpo = limparPerfilDublagem(perfil)
  if (!limpo) return apagar()
  const valor = Object.fromEntries(CAMPOS_PERFIL_DUBLAGEM.map((c) => [c, limpo[c] ?? apagar()]))
  if (limpo.redes) valor.redes = Object.fromEntries(REDES.map((r) => [r.id, limpo.redes[r.id] ?? apagar()]))
  return valor
}

/*
 * Amostras de voz do dublador: grava pelo servidor (functions/amostrasVoz.js), para o admin e o
 * editor (o editor só soma). → a lista gravada
 */
export async function salvarAmostrasVozFirebase(pessoaId, amostras = []) {
  const r = await chamarFuncaoFirebase('salvarAmostrasVoz', { pessoaId: String(pessoaId), amostras })
  return limparAmostras(r?.amostras)
}

/*
 * Índice leve das pessoas sem TMDB: indices/pessoasLocais
 *   { pessoas: { "mw-nome": { n: nome, f: foto|null } }, atualizadoEm }
 * A busca lê só este documento (uma vez, com cache em memória), em vez das
 * coleções pessoas/ e dubladores/ inteiras. É mantido em toda gravação de
 * dublagem e de complemento de pessoa sem TMDB.
 * A montagem completa (lê as coleções pessoas/ e dubladores/ inteiras) só acontece no
 * admin, pelo botão "Atualizar índices". Na Busca, sem índice completo, usa o que houver
 * no documento — nunca varre as coleções (antes, cada sessão sem índice lia milhares).
 * `completo: true` só é gravado pela montagem: as gravações do dia a dia (dublagem,
 * complemento) usam merge e podem criar o documento com poucas pessoas — sem essa
 * marca, a busca acharia que o índice já estava pronto e nunca o montaria inteiro.
 */
/*
 * Cache em duas camadas, como os outros índices do app: memória dentro da sessão e uma cópia
 * no aparelho que vale o dia inteiro (utils/cacheDiario.js). Antes era só memória por 10
 * minutos, então toda recarga da página pagava a leitura de novo na primeira busca.
 */
const CACHE_INDICE_LOCAIS = 10 * 60 * 1000
let indiceLocais = null // { em, pessoas } | null
let indiceLocaisEmVoo = null
const copiaLocais = cacheDiario('mustwatch:indice-pessoas-locais')

const refIndiceLocais = (contexto) => contexto.firestore.doc(contexto.db, 'indices', 'pessoasLocais')

// Atualiza o cache em memória depois de uma gravação (sem nova leitura)
export function juntarNoIndiceLocais(entradas) {
  if (!indiceLocais) return
  for (const [id, valor] of Object.entries(entradas)) {
    indiceLocais.pessoas[id] = { ...(indiceLocais.pessoas[id] || {}), ...valor }
  }
}

// Tira pessoas do cache em memória depois de uma exclusão (sem nova leitura)
export function tirarDoIndiceLocais(ids = []) {
  if (!indiceLocais) return
  for (const id of ids) delete indiceLocais.pessoas[id]
}

// lidos: { pessoas: [docs], dubladores: [docs] } já lidos por quem chama (evita reler as coleções)
async function montarIndiceLocais(contexto, lidos = null) {
  const { collection, getDocs, setDoc } = contexto.firestore
  const [pessoasSnap, dubladoresSnap] = lidos
    ? [lidos.pessoas, lidos.dubladores]
    : await Promise.all([
      getDocs(collection(contexto.db, 'pessoas')).then((s) => s.docs),
      getDocs(collection(contexto.db, 'dubladores')).then((s) => s.docs),
    ])
  const pessoas = {}
  const adicionar = (docSnap) => {
    if (!docSnap.id.startsWith('mw-')) return
    const dados = docSnap.data() || {}
    const nome = String(dados.nome || '').trim()
    const atual = pessoas[docSnap.id] || {}
    pessoas[docSnap.id] = {
      n: (atual.n || nome).slice(0, 120),
      f: atual.f || (typeof dados.foto === 'string' && dados.foto ? dados.foto.slice(0, 500) : null),
    }
  }
  pessoasSnap.forEach(adicionar)   // complemento primeiro: nome/foto corrigidos à mão ganham
  dubladoresSnap.forEach(adicionar)
  for (const [id, p] of Object.entries(pessoas)) if (!p.n) delete pessoas[id]
  // 1 MB por documento: com muitas pessoas, as fotos (links longos) saem do índice
  // (a Busca mostra a pessoa sem foto; só acontece com milhares de pessoas locais)
  if (JSON.stringify(pessoas).length > 900_000) for (const p of Object.values(pessoas)) p.f = null
  await setDoc(refIndiceLocais(contexto), { pessoas, completo: true, atualizadoEm: Date.now() })
  return pessoas
}

/* Admin → "Atualizar índices": monta o índice de pessoas locais (devolve quantas) */
export async function gerarIndicePessoasLocaisFirebase(lidos = null) {
  if (!firebaseConfigurado) return 0
  const contexto = await obterContextoFirestore()
  if (!contexto) return 0
  const pessoas = await montarIndiceLocais(contexto, lidos)
  indiceLocais = { em: Date.now(), pessoas }
  copiaLocais.guardar(pessoas) // acabou de ser montado: a cópia do aparelho já nasce nova
  return Object.keys(pessoas).length
}

async function carregarIndiceLocais() {
  if (indiceLocais && Date.now() - indiceLocais.em < CACHE_INDICE_LOCAIS) return indiceLocais.pessoas
  const doAparelho = copiaLocais.ler()
  if (doAparelho) {
    indiceLocais = { em: Date.now(), pessoas: doAparelho }
    return doAparelho
  }
  if (indiceLocaisEmVoo) return indiceLocaisEmVoo
  indiceLocaisEmVoo = (async () => {
    const contexto = await obterContextoFirestore()
    if (!contexto) return {}
    const snap = await contexto.firestore.getDoc(refIndiceLocais(contexto))
    const dados = snap.exists() ? snap.data() : null
    // sem varredura aqui: incompleto ou ausente, usa o que houver (o admin completa)
    const pessoas = dados?.pessoas && typeof dados.pessoas === 'object' ? dados.pessoas : {}
    indiceLocais = { em: Date.now(), pessoas }
    // índice ainda vazio não vira cópia: o que o admin montar hoje precisa valer hoje
    if (Object.keys(pessoas).length) copiaLocais.guardar(pessoas)
    return pessoas
  })().finally(() => { indiceLocaisEmVoo = null })
  return indiceLocaisEmVoo
}

// o índice de busca das pessoas locais, refeito só quando a lista muda (memória da sessão)
let buscaLocais = null
async function indiceDeBuscaLocais(pessoas) {
  if (buscaLocais?.de === pessoas) return buscaLocais.indice
  const { criarBuscaDeNomes } = await import('@/utils/buscaNomes')
  const lista = Object.entries(pessoas || {})
    .map(([id, p]) => ({ id, local: id, nome: String(p?.n || '').trim(), foto: p?.f || null }))
    .filter((p) => p.nome)
  buscaLocais = { de: pessoas, indice: criarBuscaDeNomes(lista) }
  return buscaLocais.indice
}

export async function buscarPessoasLocaisFirebase(texto, limite = 8) {
  const busca = String(texto || '').trim()
  if (!firebaseConfigurado || busca.length < 2) return []

  try {
    // se a lista de desativadas falhar, a busca segue sem o filtro (não volta vazia)
    const [pessoas, desativadasAgora, { buscarNomes }] = await Promise.all([
      carregarIndiceLocais(),
      carregarPessoasDesativadasFirebase().catch(() => ({})),
      import('@/utils/buscaNomes'),
    ])
    // tolera erro de digitação e acha pelo começo do nome (utils/buscaNomes.js)
    return buscarNomes(await indiceDeBuscaLocais(pessoas), busca, limite + Object.keys(desativadasAgora).length)
      .filter((p) => !desativadasAgora[p.local])
      .slice(0, limite)
      .map(({ local, nome, foto }) => ({ id: null, local, nome, foto }))
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível buscar pessoas locais:', erro)
    return []
  }
}

/*
 * Dubladores com dados faltando (admin): lê dubladores/ e pessoas/ uma vez cada.
 * "Faltando" = campos que a wiki pode preencher e que o complemento local não tem.
 * Ordena por número de obras: quem aparece mais vem primeiro.
 */
export const CAMPOS_PERFIL_WIKI = ['foto', 'biografia', 'nascimento', 'localNascimento', 'situacao', 'perfilDublagem']

export async function listarDubladoresIncompletosFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const [dubladoresSnap, pessoasSnap] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'pessoas')),
  ])
  const complementos = new Map()
  pessoasSnap.forEach((d) => complementos.set(d.id, lerComplementoPessoa(d.data())))

  const lista = []
  dubladoresSnap.forEach((d) => {
    const dados = dubladorExpandido(d.data() || {}) // o que a compactação de domingo tirou volta
    const complemento = complementos.get(d.id) || {}
    const nome = String(complemento.nome || dados.nome || '').trim()
    if (!nome) return
    const faltando = CAMPOS_PERFIL_WIKI.filter((c) => !complemento[c]) // perfilDublagem: o perfil profissional
    // falecido sem a data: a wiki pode ter ao menos o ano (o "Em memória" mostra)
    if (complemento.situacao === 'falecido' && !complemento.falecimento) faltando.push('falecimento')
    // sem o código do Wikidata: também entra (é ele que traz os links e avisa de falecimento)
    if (!complemento.wikidata) faltando.push('wikidata')
    if (!faltando.length) return
    const obras = dados.obras && typeof dados.obras === 'object' ? Object.keys(dados.obras).length : 0
    lista.push({ id: d.id, nome: nome.slice(0, 120), faltando, obras })
  })
  return lista.sort((a, b) => b.obras - a.obras || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/*
 * Todos os dubladores (tela /dubladores): lê o índice dubladores/ uma vez.
 * Cada item é enxuto porque vai para o cache do navegador:
 *   { id, nome, foto, obras: nº de títulos, titulos: até 3 nomes, estudios: até 3 }
 * Nome e foto corrigidos à mão (pessoas/) são aplicados na tela, só para os visíveis.
 */
export async function listarDubladoresFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'dubladores'))
  return listaDeDubladores(snap.docs)
}

/*
 * Lista resumida dos dubladores a partir dos documentos já lidos de dubladores/.
 * complementos (opcional): Map id → dados de pessoas/{id}, para marcar quem faleceu ("Em memória")
 */
export function listaDeDubladores(docs = [], complementos = null) {
  const lista = []
  docs.forEach((d) => {
    const dados = dubladorExpandido(d.data() || {}) // o que a compactação de domingo tirou volta
    const nome = String(dados.nome || '').trim()
    if (!nome) return
    const entradas = dados.obras && typeof dados.obras === 'object' ? Object.values(dados.obras) : []
    const chaves = new Set()
    const titulos = []
    const estudios = new Set()
    let foto = dados.foto || null // a foto fica no documento; as obras antigas ainda a trazem
    for (const e of entradas) {
      if (!e?.chave || chaves.has(e.chave)) continue
      chaves.add(e.chave)
      if (e.titulo && titulos.length < 3) titulos.push(String(e.titulo).slice(0, 80))
      if (e.estudio && estudios.size < 3) estudios.add(String(e.estudio).slice(0, 60))
      if (!foto && e.dubladorFoto) foto = String(e.dubladorFoto)
    }
    const item = { id: d.id, nome: nome.slice(0, 120), foto, obras: chaves.size, titulos, estudios: [...estudios] }
    const falecido = marcaDeFalecimento(complementos?.get(d.id), dados)
    if (falecido) item.falecido = falecido
    lista.push(item)
  })
  return lista
}

export async function carregarPessoaFirebase(pessoaId) {
  if (!firebaseConfigurado || !pessoaId) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'pessoas', String(pessoaId)))
  return snap.exists() ? lerComplementoPessoa(snap.data()) : null
}

/* Vários de uma vez (cartões do elenco): consultas de até 30 ids */
export async function carregarPessoasFirebase(ids = []) {
  const unicos = [...new Set(ids.map(String).filter(Boolean))]
  if (!firebaseConfigurado || !unicos.length) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { collection, documentId, getDocs, limit, query, where } = contexto.firestore
  const resultado = {}
  for (let i = 0; i < unicos.length; i += 30) {
    const bloco = unicos.slice(i, i + 30)
    // o limit deixa a página aberta da pessoa (visitante sem acesso) fazer esta consulta: firestore.rules
    const snap = await getDocs(query(collection(contexto.db, 'pessoas'), where(documentId(), 'in', bloco), limit(bloco.length)))
    snap.forEach((d) => { resultado[d.id] = lerComplementoPessoa(d.data()) })
  }
  return resultado
}

/*
 * Complementos com a foto ainda na Dublagem Wiki (Admin → Sistema → Fotos da wiki): consulta pelo
 * começo do link (índice automático do campo), então só os que faltam copiar contam leitura.
 */
export async function carregarPessoasComFotoDaWikiFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs, query, where } = contexto.firestore
  const snap = await getDocs(query(
    collection(contexto.db, 'pessoas'),
    where('foto', '>=', PREFIXO_FOTO_WIKI),
    where('foto', '<', `${PREFIXO_FOTO_WIKI}\uf8ff`),
  ))
  return snap.docs.map((d) => ({ id: d.id, ...lerComplementoPessoa(d.data()) }))
}

export async function salvarPessoaFirebase(pessoaId, dados = {}) {
  if (!firebaseConfigurado || !pessoaId) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, deleteField } = contexto.firestore
  const valor = { atualizadoEm: Date.now() }
  for (const campo of CAMPOS_PESSOA) {
    const texto = typeof dados[campo] === 'string' ? dados[campo].trim().slice(0, LIMITES_PESSOA[campo]) : ''
    valor[campo] = texto || deleteField() // campo vazio = remove
  }
  // o crédito só vale para a foto do Commons: trocou a foto, o crédito sai junto
  if (typeof valor.foto !== 'string' || !/upload\.wikimedia\.org/.test(valor.foto)) valor.creditoFoto = deleteField()
  if (valor.situacao && typeof valor.situacao === 'string' && !['ativo', 'aposentado', 'falecido'].includes(valor.situacao)) {
    valor.situacao = deleteField()
  }
  const sobrepor = Array.isArray(dados.sobrepor) ? [...new Set(dados.sobrepor.filter((c) => CAMPOS_SOBREPOR.includes(c)))] : []
  valor.sobrepor = sobrepor.length ? sobrepor : deleteField()
  valor.starTalent = dados.starTalent === true ? true : deleteField()
  // origem da biografia (só faz sentido se há biografia)
  const origemBio = typeof valor.biografia === 'string' ? origemBiografiaValida(dados.origemBiografia) : null
  valor.origemBiografia = origemBio || deleteField()
  // Wikidata, links e origens: só mexe quando vieram (quem salva sem eles não apaga o que existe)
  const tem = (campo) => Object.prototype.hasOwnProperty.call(dados, campo)
  if (tem('wikidata')) valor.wikidata = codigoWikidata(dados.wikidata) || deleteField()
  if (tem('links')) {
    const links = limparLinks(dados.links)
    valor.links = Object.keys(links).length ? links : deleteField()
  }
  if (tem('origens')) {
    const origens = limparOrigens(dados.origens)
    // campo a campo: o que ficou vazio (ou sem origem conhecida) perde a origem
    valor.origens = Object.fromEntries(CAMPOS_ORIGEM.map((c) => [c, typeof valor[c] === 'string' && origens[c] ? origens[c] : deleteField()]))
  }
  // o perfil profissional também só quando veio (quem completa pela wiki manda; o modal de edição não)
  if (tem('perfilDublagem')) valor.perfilDublagem = perfilDublagemParaGravar(dados.perfilDublagem, deleteField)
  await setDoc(doc(contexto.db, 'pessoas', String(pessoaId)), valor, { merge: true })
  // pessoa sem TMDB: nome/foto também no índice leve da busca
  if (String(pessoaId).startsWith('mw-')) {
    const entrada = { f: typeof valor.foto === 'string' ? valor.foto : null }
    if (typeof valor.nome === 'string') entrada.n = valor.nome
    try {
      await setDoc(doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: { [String(pessoaId)]: entrada }, atualizadoEm: Date.now() }, { merge: true })
      juntarNoIndiceLocais({ [String(pessoaId)]: entrada })
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível atualizar o índice de pessoas locais:', erro)
    }
  }
  return true
}

/*
 * Pessoas desativadas (admin): somem das buscas de dublador — útil para
 * homônimos e cadastros duplicados. As dublagens já gravadas continuam iguais.
 *   indices/pessoasDesativadas = { pessoas: { [id]: { n: nome, em: ms } } }
 * Um documento só: a busca lê uma vez por sessão (cache em memória).
 */
const CACHE_DESATIVADAS = 10 * 60 * 1000
let desativadas = null // { em, pessoas }
let desativadasEmVoo = null
const copiaDesativadas = cacheDiario('mustwatch:pessoas-desativadas')
const refDesativadas = (contexto) => contexto.firestore.doc(contexto.db, 'indices', 'pessoasDesativadas')

export async function carregarPessoasDesativadasFirebase({ forcar = false } = {}) {
  if (!firebaseConfigurado) return {}
  if (!forcar && desativadas && Date.now() - desativadas.em < CACHE_DESATIVADAS) return desativadas.pessoas
  if (!forcar) {
    const doAparelho = copiaDesativadas.ler()
    if (doAparelho) {
      desativadas = { em: Date.now(), pessoas: doAparelho }
      return doAparelho
    }
  }
  if (desativadasEmVoo) return desativadasEmVoo
  desativadasEmVoo = (async () => {
    const contexto = await obterContextoFirestore()
    if (!contexto) return {}
    const snap = await contexto.firestore.getDoc(refDesativadas(contexto))
    const pessoas = snap.exists() && snap.data()?.pessoas && typeof snap.data().pessoas === 'object' ? snap.data().pessoas : {}
    desativadas = { em: Date.now(), pessoas }
    // aqui a lista vazia é um estado legítimo (ninguém desativado), e vale guardar
    if (snap.exists()) copiaDesativadas.guardar(pessoas)
    return pessoas
  })().finally(() => { desativadasEmVoo = null })
  return desativadasEmVoo
}

export async function definirPessoaDesativadaFirebase(pessoaId, nome, desativada) {
  const id = String(pessoaId || '')
  if (!firebaseConfigurado || !id) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { setDoc, updateDoc, deleteField, FieldPath } = contexto.firestore
  if (desativada) {
    const entrada = { n: String(nome || '').slice(0, 120), em: Date.now() }
    await setDoc(refDesativadas(contexto), { pessoas: { [id]: entrada } }, { merge: true })
    if (desativadas) desativadas.pessoas = { ...desativadas.pessoas, [id]: entrada }
    copiaDesativadas.guardar(desativadas?.pessoas || { [id]: entrada })
  } else {
    await updateDoc(refDesativadas(contexto), new FieldPath('pessoas', id), deleteField())
    if (desativadas) {
      const { [id]: _removida, ...resto } = desativadas.pessoas
      desativadas.pessoas = resto
      copiaDesativadas.guardar(resto)
    } else {
      copiaDesativadas.esquecer() // sem cópia em memória para corrigir: relê na próxima
    }
  }
  return true
}

/*
 * Biografias em lote (admin). Lê os índices dubladores/ e pessoas/ uma vez e devolve
 * quem pode receber texto gerado, com as obras (para montar o texto sem nova leitura):
 *   [{ id, nome, local, biografia, origemBiografia, obras: [{ chave, tipo, titulo, ano, atorNome, personagem, estudio }] }]
 */
export async function listarDubladoresParaDescricaoFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const [dubladoresSnap, pessoasSnap] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'pessoas')),
  ])
  const complementos = new Map()
  pessoasSnap.forEach((d) => complementos.set(d.id, d.data() || {}))
  const lista = []
  dubladoresSnap.forEach((d) => {
    const dados = d.data() || {}
    const complemento = complementos.get(d.id) || {}
    const nome = String(complemento.nome || dados.nome || '').trim()
    const obras = Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})
      .filter((o) => o?.chave && o?.titulo)
      .map((o) => ({
        chave: o.chave, tipo: o.tipo, titulo: o.titulo, ano: o.ano || null,
        atorNome: o.atorNome || null, personagem: o.personagem || null, estudio: o.estudio || null,
      }))
    if (!nome || !obras.length) return
    lista.push({
      id: d.id,
      nome: nome.slice(0, 120),
      local: d.id.startsWith('mw-'),
      biografia: String(complemento.biografia || ''),
      origemBiografia: complemento.origemBiografia || null,
      obras,
    })
  })
  return lista
}

/*
 * Grava biografias geradas: [{ id, texto }]. Passa a valer no lugar da do TMDB
 * (sobrepor) e marca origemBiografia 'gerada'. Lotes de 400 (documentos pequenos).
 */
export async function salvarBiografiasEmLoteFirebase(itens = []) {
  if (!firebaseConfigurado || !itens.length) return 0
  const contexto = await obterContextoFirestore()
  if (!contexto) return 0
  const { doc, writeBatch, arrayUnion } = contexto.firestore
  let gravados = 0
  for (let i = 0; i < itens.length; i += 400) {
    const batch = writeBatch(contexto.db)
    const lote = itens.slice(i, i + 400)
    for (const { id, texto } of lote) {
      batch.set(doc(contexto.db, 'pessoas', String(id)), {
        biografia: String(texto).trim().slice(0, LIMITES_PESSOA.biografia),
        origemBiografia: 'gerada',
        sobrepor: arrayUnion('biografia'),
        atualizadoEm: Date.now(),
      }, { merge: true })
    }
    await batch.commit()
    gravados += lote.length
  }
  return gravados
}

/*
 * Índice de busca de dubladores (indices/dubladoresBusca): um documento só, que todos
 * leem (1 leitura) em vez da coleção inteira. Gerado pelo admin a partir da lista completa.
 * Formato compacto em src/utils/indiceBusca.js (é o documento que mais cresce).
 * Gravado como TEXTO: o Firestore cria uma entrada de índice para cada valor de um mapa
 * (milhares de dubladores passavam do limite de 40 mil) e não aceita lista dentro de lista.
 * Ninguém pesquisa dentro dele, então um texto só resolve as duas coisas.
 * Serve também a tela /dubladores (1 leitura em vez da coleção inteira).
 */
// devolve { total, bytes } (bytes: tamanho do texto gravado; o limite do documento é 1 MB)
export async function gerarIndiceBuscaDubladoresFirebase(lista) {
  if (!firebaseConfigurado || !lista?.length) return { total: 0, bytes: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { total: 0, bytes: 0 }
  const { doc, setDoc } = contexto.firestore
  // divide sozinho ao passar de ~450 KB por parte (utils/indiceBusca.js); setDoc sem merge
  const { principal, extras, maiorParte } = dividirIndiceBusca(montarIndiceBusca(lista))
  await Promise.all([
    setDoc(doc(contexto.db, 'indices', idParteBusca(0)), principal),
    ...extras.map((dados, i) => setDoc(doc(contexto.db, 'indices', idParteBusca(i + 1)), dados)),
  ])
  return { total: lista.length, bytes: maiorParte, partes: principal.partes }
}

export async function carregarIndiceBuscaDubladoresFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', idParteBusca(0)))
  const principal = snap.exists() ? snap.data() : null
  // dividido: as outras partes (1 leitura cada; hoje é uma parte só)
  const total = Math.max(1, Number(principal?.partes) || 1)
  const extras = total > 1
    ? await Promise.all(Array.from({ length: total - 1 }, (_, i) => getDoc(doc(contexto.db, 'indices', idParteBusca(i + 1)))))
    : []
  return [principal, ...extras.map((s) => (s.exists() ? s.data() : null))].flatMap(lerIndiceBusca)
}

/*
 * Apelidos da importação (indices/apelidosDublagem): "nome como vem na wiki" → pessoa certa.
 * Gravado quando o admin troca o dublador de um vínculo, e em Admin → Nomes dos dubladores
 * (utils/nomesDubladores.js); a importação consulta antes de tudo.
 *   pessoas: { nomeNormalizado: { id|null, local|null, nome, de?, separado? } }
 *   de        o nome como veio, para a tela (a chave é normalizada)
 *   separado  é OUTRA pessoa: não junta com o parecido de uma letra; segue para o TMDB pelo nome
 */
export async function carregarApelidosDublagemFirebase() {
  if (!firebaseConfigurado) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'apelidosDublagem'))
  return snap.exists() ? snap.data()?.pessoas || {} : {}
}

export async function salvarApelidoDublagemFirebase(chaveNome, pessoa) {
  if (!firebaseConfigurado || !chaveNome || !pessoa?.nome) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'indices', 'apelidosDublagem'), {
    pessoas: {
      [chaveNome]: {
        id: pessoa.id || null,
        local: pessoa.local || null,
        nome: String(pessoa.nome).slice(0, 120),
        ...(pessoa.de ? { de: String(pessoa.de).slice(0, 120) } : {}),
        ...(pessoa.separado ? { separado: true } : {}),
      },
    },
    atualizadoEm: Date.now(),
  }, { merge: true })
  return true
}

/* tira uma correção (Admin → Nomes dos dubladores): a chave tem espaço, vai por FieldPath */
export async function removerApelidoDublagemFirebase(chaveNome) {
  if (!firebaseConfigurado || !chaveNome) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc, FieldPath, deleteField } = contexto.firestore
  await updateDoc(doc(contexto.db, 'indices', 'apelidosDublagem'), new FieldPath('pessoas', chaveNome), deleteField(), 'atualizadoEm', Date.now())
  return true
}


/*
 * "Não é a mesma pessoa" (filtro Parecidos de Dubladores): os pares que você já conferiu e são
 * pessoas diferentes, para não voltarem à lista. Um documento só (indices/naoMesmaPessoa →
 * pares: { "idA|idB": true }), lido uma vez por sessão; só o admin lê e grava.
 */
let naoMesmaPessoa = null
export async function carregarNaoMesmaPessoaFirebase() {
  if (naoMesmaPessoa) return naoMesmaPessoa
  if (!firebaseConfigurado) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'naoMesmaPessoa'))
  naoMesmaPessoa = (snap.exists() && snap.data()?.pares) || {}
  return naoMesmaPessoa
}
export async function marcarNaoMesmaPessoaFirebase(a, b) {
  if (!firebaseConfigurado || !a || !b) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  const chave = chaveDoPar(a, b)
  await setDoc(doc(contexto.db, 'indices', 'naoMesmaPessoa'), { pares: { [chave]: true }, atualizadoEm: Date.now() }, { merge: true })
  naoMesmaPessoa = { ...(naoMesmaPessoa || {}), [chave]: true }
  return true
}
