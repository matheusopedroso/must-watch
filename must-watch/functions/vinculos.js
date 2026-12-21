/*
 * Os "vínculos": um por "dublador X dublou o ator Y na obra Z", tirados de dubladores/{id}.obras
 * (vinculoDe / vinculosDoDublador). Formato de cada um:
 *     obraChave, tipo, obraId, titulo, poster, ano,
 *     atorId, atorNome, atorFoto, personagem, personagemImagem, observacao,
 *     dubladorId, dubladorNome, dubladorFoto,
 *     estudio, estudios: [slug], estudiosNomes: [nome],
 *     temporadas, origem, atualizadoEm
 *
 * A função espelharVinculos roda a cada gravação de um dublador (importação, edição, transferência,
 * exclusão, scripts) e mantém o resumo de cada estúdio (estudiosObras/{slug}/partes, ver
 * mudancasDosEstudios), que a página do estúdio e o "juntar estúdios" leem.
 *
 * Desde 26/11/2026 os vínculos NÃO são mais gravados na coleção vinculos/ (era 1 gravação por obra
 * mudada, ~25% das gravações da importação, e ninguém mais lia: o juntar estúdios usa o resumo).
 * Os documentos antigos da coleção ficaram parados. E o resumo só é regravado quando a parte dele
 * muda (mesmoNoResumo): trocar a imagem de um personagem, por exemplo, não grava nada no estúdio.
 *
 * As funções puras ficam exportadas para o script de migração e os testes.
 */

// mesmas regras do app (src/services/firebase/estudios.js): nome limpo e slug
function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split(/\||\}\}|\{\{/)[0] // o resto do modelo da wiki: "Delart|direção…", "Álamo}}A Cidade…"
    .replace(/\?(?=\s*(?:[-–]|$))/g, '') // "Double Sound?"
    .replace(/[[\]{}]/g, '')
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')
    .replace(/\s+/g, ' ').trim()
    // trecho de temporada colado no nome ("Tecniart 4ª Temporada" → Tecniart): vira o estúdio de verdade
    .replace(/\s*\((?=[^)]*(?:\d+\s*[ªº°]|temporad|em diante))[^)]*\)\s*$/i, '')
    .replace(/\s*\(\s*T?\d+(?:\s*(?:[-–]|a|e)\s*\d+)*\s*\)\s*$|\s+T?\d+\s*[-–]\s*\d+\s*$/i, '') // "(1-4)", "(T1 a 4)", "1-4"
    .replace(/\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i, '')
    .slice(0, 120)
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}
const slugEstudio = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

// "Delart/Wan Marc" → ["Delart", "Wan Marc"] (a mesma regra de src/utils/nomeEstudio.js → nomesDoEstudio)
function nomesDoEstudio(nome) {
  const pedacos = []
  let atual = ''
  let fundo = 0
  for (const c of String(nome || '')) {
    if (c === '(') fundo++
    if (c === ')') fundo = Math.max(0, fundo - 1)
    if (c === '/' && !fundo) { pedacos.push(atual); atual = ''; continue }
    atual += c
  }
  pedacos.push(atual)
  return pedacos.map(limparNomeEstudio).filter(Boolean)
}

// id do documento: "filme:603|6384|mw-fulano" (sem "/", que o Firestore não aceita)
const idVinculo = (chaveIndice, dubladorId) => `${chaveIndice}|${dubladorId}`.replace(/\//g, '_').slice(0, 700)

// nomes de estúdio da entrada: principal + por temporada (strings ou { nome })
function nomesEstudios(entrada) {
  const brutos = [entrada?.estudio, ...(Array.isArray(entrada?.estudios) ? entrada.estudios : [])]
    .map((e) => (e && typeof e === 'object' ? e.nome : e))
  const nomes = []
  // um campo com dois estúdios juntos ("Delart/Wan Marc") vale para os dois
  for (const n of brutos.flatMap(nomesDoEstudio)) if (!nomes.some((x) => slugEstudio(x) === slugEstudio(n))) nomes.push(n)
  return nomes
}

const numeroOuNulo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

// documento do vínculo a partir de uma entrada de dubladores/{id}.obras (null se inválida)
function vinculoDe(dubladorId, dublador, chaveIndice, entrada) {
  // "Por identificar", "A identificar"… (src/utils/nomeDePessoa.js): não é dublador de estúdio nenhum
  if (dublador?.nome && require('./gerado/dublagem.cjs').naoEhNomeDePessoa(dublador.nome)) return null
  if (!entrada || typeof entrada !== 'object' || !entrada.chave) return null
  const nomes = nomesEstudios(entrada)
  const ano = entrada.ano ? String(entrada.ano).slice(0, 4) : null
  return {
    obraChave: String(entrada.chave),
    tipo: entrada.tipo === 'serie' ? 'serie' : 'filme',
    obraId: numeroOuNulo(entrada.id),
    titulo: entrada.titulo ? String(entrada.titulo).slice(0, 200) : null,
    poster: entrada.poster || null,
    ano,
    atorId: numeroOuNulo(entrada.atorId) ?? (entrada.atorId ? String(entrada.atorId) : null),
    atorNome: entrada.atorNome || null,
    atorFoto: entrada.atorFoto || null,
    personagem: entrada.personagem || null,
    personagemImagem: entrada.personagemImagem || null, // o rosto do personagem (a faixa "Personagens" do estúdio)
    observacao: entrada.observacao || null,
    dubladorId: String(dubladorId),
    dubladorNome: String(dublador?.nome || '').slice(0, 120) || null,
    dubladorFoto: dublador?.foto || entrada.dubladorFoto || null, // a do documento é a atual (src/utils/indiceCompacto.js)
    estudio: nomes[0] || null,
    estudios: [...new Set(nomes.map(slugEstudio).filter(Boolean))],
    estudiosNomes: nomes,
    temporadas: Array.isArray(entrada.temporadas) ? entrada.temporadas : [],
    origem: entrada.origem || null,
    atualizadoEm: Number(entrada.atualizadoEm) || Date.now(),
  }
}

// o índice do dublador na forma de sempre (o que a compactação de domingo tirou volta: src/utils/indiceCompacto.js)
const dubladorExpandido = (dados) => require('./gerado/dublagem.cjs').dubladorExpandido(dados)

// todos os vínculos de um documento de dublador: [{ id, dados }]
function vinculosDoDublador(dubladorId, dublador) {
  // a forma de sempre (o que a compactação tirou volta): antes e depois da compactação dão o MESMO
  // vínculo. Uma obra por vez (sem copiar o índice inteiro): o espelho roda com pouca memória
  const { entradaExpandida } = require('./gerado/dublagem.cjs')
  const obras = dublador?.obras && typeof dublador.obras === 'object' ? dublador.obras : {}
  const lista = []
  for (const [chaveIndice, bruta] of Object.entries(obras)) {
    const dados = vinculoDe(dubladorId, dublador, chaveIndice, entradaExpandida(chaveIndice, bruta))
    if (dados) lista.push({ id: idVinculo(chaveIndice, dubladorId), dados })
  }
  return lista
}

/*
 * Entradas que mudaram entre duas versões do documento do dublador:
 *   [{ id, velho, novo, existia }]  (velho/novo = documento do vínculo ou null)
 * Se o nome/foto do dublador mudou, todas contam como alteradas (vão em cada vínculo).
 */
// dois vínculos iguais, sem contar a hora da gravação
const semHora = ({ atualizadoEm: _hora, ...resto }) => resto
const mesmoVinculo = (a, b) => JSON.stringify(semHora(a)) === JSON.stringify(semHora(b))

function alteracoes(dubladorId, antes, depois) {
  const obrasAntes = antes?.obras && typeof antes.obras === 'object' ? antes.obras : {}
  const obrasDepois = depois?.obras && typeof depois.obras === 'object' ? depois.obras : {}
  const perfilMudou = String(antes?.nome || '') !== String(depois?.nome || '')
    || String(antes?.foto || '') !== String(depois?.foto || '')
  // a forma de sempre (o que a compactação de domingo tirou volta: src/utils/indiceCompacto.js).
  // Sem isto, a entrada enxuta (sem chave) virava "vínculo que saiu": em 23/11/2026 a compactação
  // apagou ~130 mil vínculos e tirou as obras dos resumos dos estúdios
  const { entradaExpandida } = require('./gerado/dublagem.cjs')
  const lista = []
  for (const chaveIndice of new Set([...Object.keys(obrasAntes), ...Object.keys(obrasDepois)])) {
    const brutaAntes = obrasAntes[chaveIndice]
    const brutaDepois = obrasDepois[chaveIndice]
    const a = brutaAntes === undefined ? undefined : entradaExpandida(chaveIndice, brutaAntes)
    const d = brutaDepois === undefined ? undefined : entradaExpandida(chaveIndice, brutaDepois)
    if (!perfilMudou && JSON.stringify(a ?? null) === JSON.stringify(d ?? null)) continue
    const velho = a === undefined ? null : vinculoDe(dubladorId, antes, chaveIndice, a)
    const novo = d === undefined ? null : vinculoDe(dubladorId, depois, chaveIndice, d)
    // o vínculo sai igual (índice enxugado: campo vazio que sumiu, a foto que foi para o
    // documento): não regrava — a compactação de domingo não vira milhares de gravações
    if (velho && novo && mesmoVinculo(velho, novo)) continue
    lista.push({ id: idVinculo(chaveIndice, dubladorId), velho, novo, existia: a !== undefined })
  }
  return lista
}

/*
 * A alteração não muda nada no resumo do estúdio (os mesmos estúdios, o mesmo par, a mesma obra e o
 * mesmo dublador): não regrava a parte. Ex.: trocar a imagem do personagem, mexer nas temporadas.
 */
const resumoDoVinculo = (v) => v && JSON.stringify([
  v.estudios, v.estudiosNomes, parDe(v),
  [v.tipo, v.obraId, v.titulo, v.poster, v.ano],
  [v.dubladorNome, v.dubladorFoto],
])
function mesmoNoResumo({ velho, novo }) {
  return Boolean(velho && novo) && resumoDoVinculo(velho) === resumoDoVinculo(novo)
}

/*
 * Resumo da página de cada estúdio, dividido em partes (estúdio grande passa de 1 MB):
 *   estudiosObras/{slug}                → { versao: 2, nome, partes: N, atualizadoEm }
 *   estudiosObras/{slug}/partes/{0..N-1} → { versao: 2, nome, atualizadoEm,
 *     obras:      { [obraChave]: { tipo, id, titulo, poster, ano } },
 *     dubladores: { [dubladorId]: { nome, foto } },
 *     pares:      { [idVinculo]: { o: obraChave, d: dubladorId, p: personagem, a: atorNome } } }
 *   (parte 0, só na reconstrução: equipe { d, t } e marcantes [{ n, k, o, q, i }] — os 12 personagens
 *    com foto que mais voltam; a foto de cada papel NÃO vai no resumo: pesava ~1/3 da página)
 * Cada obra cai sempre na mesma parte (hash da chave % N). O app lê a subcoleção
 * inteira (N leituras; a maioria dos estúdios tem N = 1) e junta as partes.
 * A função grava só o que mudou ("set com merge", sem ler as partes); a reconstrução
 * semanal refaz tudo, compacta e recalcula N pelo tamanho.
 * Campos curtos em `pares` porque é a parte que cresce (um por vínculo).
 */
/*
 * Tamanho aproximado de um documento como o Firestore conta: texto = bytes + 1,
 * número 8, booleano/nulo 1, mapa = (nome do campo + 1) + valor, mais 32 do documento.
 * (O JSON exagera: aspas e escapes não contam, e num texto JSON cada aspa vira \".)
 */
function tamanhoValor(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return 1
  if (typeof v === 'number') return 8
  if (typeof v === 'string') return Buffer.byteLength(v) + 1
  if (Array.isArray(v)) return v.reduce((n, x) => n + tamanhoValor(x), 0)
  if (typeof v === 'object') return Object.entries(v).reduce((n, [k, x]) => n + Buffer.byteLength(k) + 1 + tamanhoValor(x), 0)
  return 8
}
const tamanhoDoc = (dados) => 32 + tamanhoValor(dados)

const ALVO_BYTES = 400_000 // tamanho-alvo de cada parte (folga para crescer até a próxima reconstrução)

function hashTexto(texto) {
  let h = 0x811c9dc5 // FNV-1a 32 bits: estável entre execuções
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0
  return h
}
const parteDe = (obraChave, partes) => (partes > 1 ? hashTexto(String(obraChave)) % partes : 0)

function parDe(v) {
  return {
    o: v.obraChave,
    d: v.dubladorId,
    p: v.personagem ? String(v.personagem).slice(0, 120) : null,
    a: v.atorNome ? String(v.atorNome).slice(0, 120) : null,
  }
}

// estúdios tocados por uma lista de alterações
const estudiosDe = (lista) => [...new Set(lista.flatMap((x) => [...(x.velho?.estudios || []), ...(x.novo?.estudios || [])]))]

/*
 * Gravações parciais das partes: Map "slug/parte" -> { slug, parte, nome, dados }
 * partesDe(slug): quantas partes o estúdio tem hoje (lido do documento principal).
 * APAGAR: o marcador de exclusão de campo (FieldValue.delete() no servidor).
 */
function mudancasDosEstudios(lista, APAGAR = null, agora = Date.now(), partesDe = () => 1) {
  const porParte = new Map()
  const daParte = (slug, obraChave) => {
    const parte = parteDe(obraChave, partesDe(slug))
    const chave = `${slug}/${parte}`
    if (!porParte.has(chave)) porParte.set(chave, { slug, parte, nome: null, dados: { versao: 2, atualizadoEm: agora, obras: {}, dubladores: {}, pares: {} } })
    return porParte.get(chave)
  }
  for (const { id, velho, novo } of lista) {
    const atuais = new Set(novo?.estudios || [])
    // saiu do estúdio (ou mudou de obra/parte): apaga o par onde ele estava
    for (const slug of velho?.estudios || []) {
      const mesmaParte = atuais.has(slug) && parteDe(velho.obraChave, partesDe(slug)) === parteDe(novo.obraChave, partesDe(slug))
      if (!mesmaParte) daParte(slug, velho.obraChave).dados.pares[id] = APAGAR
    }
    if (!novo) continue
    for (const slug of atuais) {
      const r = daParte(slug, novo.obraChave)
      r.nome = novo.estudiosNomes.find((n) => slugEstudio(n) === slug) || r.nome
      r.dados.obras[novo.obraChave] = { tipo: novo.tipo, id: novo.obraId, titulo: novo.titulo, poster: novo.poster, ano: novo.ano }
      r.dados.dubladores[novo.dubladorId] = { nome: novo.dubladorNome, foto: novo.dubladorFoto }
      r.dados.pares[id] = parDe(novo)
    }
  }
  // mapa vazio num "set com merge" substituiria o campo inteiro: não envia
  for (const r of porParte.values()) {
    for (const campo of ['obras', 'dubladores', 'pares']) if (!Object.keys(r.dados[campo]).length) delete r.dados[campo]
    if (r.nome) r.dados.nome = r.nome
  }
  return porParte
}

// resumo completo de cada estúdio a partir de todos os dubladores: Map slug -> { nome, obras, dubladores, pares }
function resumosCompletos(docsDubladores) {
  const { chaveFotoPersonagem } = require('./gerado/dublagem.cjs')
  const porSlug = new Map()
  for (const { id, dados } of docsDubladores) {
    for (const r of mudancasDosEstudios(alteracoes(id, null, dados)).values()) {
      const atual = porSlug.get(r.slug) || { nome: null, obras: {}, dubladores: {}, pares: {}, fotos: new Map() }
      atual.nome = atual.nome || r.nome
      Object.assign(atual.obras, r.dados.obras)
      Object.assign(atual.dubladores, r.dados.dubladores)
      Object.assign(atual.pares, r.dados.pares)
      porSlug.set(r.slug, atual)
    }
    // as fotos dos personagens (só para escolher os marcantes; não vão para o resumo)
    for (const { dados: v } of vinculosDoDublador(id, dados)) {
      if (!v.personagemImagem || !v.personagem) continue
      for (const slug of v.estudios || []) porSlug.get(slug)?.fotos.set(chaveFotoPersonagem(v.obraChave, v.personagem, v.atorNome), v.personagemImagem)
    }
  }
  return porSlug
}

// divide um resumo completo em N partes pelo tamanho: { principal, partes: [dados], bytes }
function dividirResumo(resumo, agora = Date.now(), alvo = ALVO_BYTES) {
  const bytes = tamanhoDoc({ ...resumo, fotos: null })
  const total = Math.max(1, Math.ceil(bytes / alvo))
  const partes = Array.from({ length: total }, () => ({
    versao: 2, nome: resumo.nome || null, atualizadoEm: agora, obras: {}, dubladores: {}, pares: {},
  }))
  for (const [id, par] of Object.entries(resumo.pares)) {
    const parte = partes[parteDe(par.o, total)]
    parte.pares[id] = par
    if (resumo.obras[par.o]) parte.obras[par.o] = resumo.obras[par.o]
    if (resumo.dubladores[par.d]) parte.dubladores[par.d] = resumo.dubladores[par.d]
  }
  return { principal: { versao: 2, nome: resumo.nome || null, partes: total, atualizadoEm: agora }, partes, bytes }
}

/*
 * Reconstrói todos os resumos: lê dubladores/ (1 leitura por dublador) e os ids dos resumos
 * atuais (para apagar sobras). Sem `gravar`, só devolve o relatório.
 * Devolve { dubladores, estudios: [{ slug, obras, vozes, bytes, partes, vinculos, maiorParte }],
 *          dubladoresMaiores: [{ id, nome, bytes, obras }], apagados, falhas }
 */
// dubladores: QuerySnapshot de dubladores/ já lido por quem chama (a função semanal reaproveita)
// equipe: Map(slug → { d, t }) de creditosFicha.js → equipeDosEstudios (vai na parte 0 do resumo:
// as gravações de cada dublador fazem merge nas partes e não a tiram)
const { marcantesDoEstudio } = require('./gerado/dublagem.cjs')
async function reconstruirEstudios(db, { gravar = false, agora = Date.now(), dubladores: lidos = null, equipe = null } = {}) {
  const [dubladores, principais, partesAtuais] = await Promise.all([
    lidos || db.collection('dubladores').get(),
    db.collection('estudiosObras').select().get(),
    db.collectionGroup('partes').select().get(),
  ])
  // lido aqui: quem tem o índice em partes vem com as obras delas (a rotina já manda assim)
  const docsDubladores = lidos ? dubladores.docs : await require('./indiceDublador').comPartes(db, dubladores.docs)
  const planos = new Map()
  const contagens = new Map() // quantos títulos e vozes cada estúdio tem (vai para indices/estudios)
  for (const [slug, resumo] of resumosCompletos(docsDubladores.map((d) => ({ id: d.id, dados: dubladorExpandido(d.data()) })))) {
    const plano = dividirResumo(resumo, agora)
    if (equipe?.get(slug)) plano.partes[0].equipe = equipe.get(slug)
    const marcantes = marcantesDoEstudio(resumo, resumo.fotos)
    if (marcantes.length) plano.partes[0].marcantes = marcantes
    planos.set(slug, plano)
    contagens.set(slug, { obras: Object.keys(resumo.obras).length, vozes: Object.keys(resumo.dubladores).length })
  }
  const estudios = [...planos].map(([slug, p]) => ({
    slug,
    ...contagens.get(slug),
    nome: p.principal.nome || slug,
    bytes: p.bytes,
    partes: p.principal.partes,
    vinculos: p.partes.reduce((n, x) => n + Object.keys(x.pares).length, 0),
    maiorParte: Math.max(...p.partes.map(tamanhoDoc)),
  })).sort((a, b) => b.bytes - a.bytes)

  // sobras: estúdio que não tem mais vínculo, ou parte além do novo N
  const apagar = []
  for (const d of principais.docs) if (!planos.has(d.id)) apagar.push(d.ref)
  for (const d of partesAtuais.docs) {
    const slug = d.ref.parent.parent?.id
    if (d.ref.parent.parent?.parent?.id !== 'estudiosObras') continue
    if (!planos.has(slug) || Number(d.id) >= planos.get(slug).principal.partes) apagar.push(d.ref)
  }
  // documentos de dublador que mais crescem (fonte de tudo; limite de 1 MB cada)
  // o dividido em partes (o índice veio juntado): conta o tamanho médio de uma parte, que é o que tem o limite
  // de 1 MB — senão o aviso de "documento grande" continuaria para sempre depois da divisão
  const { partesDoIndice } = require('./gerado/dublagem.cjs')
  const dubladoresMaiores = docsDubladores.map((d) => {
    const dados = d.data() || {}
    const partes = partesDoIndice(dados)
    const bytes = partes ? Math.round(tamanhoDoc(dados) / partes) : tamanhoDoc(dados)
    return { id: d.id, nome: String(dados.nome || '').slice(0, 120), bytes, obras: Object.keys(dados.obras || {}).length, ...(partes ? { partes } : {}) }
  }).sort((a, b) => b.bytes - a.bytes).slice(0, 10)
  const relatorio = { dubladores: dubladores.size, estudios, dubladoresMaiores, apagados: apagar.length, falhas: 0 }
  if (!gravar) return relatorio

  const escritor = db.bulkWriter()
  const vigiar = (promessa) => promessa.catch(() => { relatorio.falhas++ })
  for (const [slug, p] of planos) {
    const ref = db.collection('estudiosObras').doc(slug)
    vigiar(escritor.set(ref, p.principal)) // sem merge: substitui o formato antigo
    p.partes.forEach((dados, n) => vigiar(escritor.set(ref.collection('partes').doc(String(n)), dados)))
  }
  for (const ref of apagar) vigiar(escritor.delete(ref))
  await escritor.close()
  return relatorio
}

/*
 * Tamanho dos documentos que crescem com o cadastro, para o admin acompanhar (Auditoria):
 *   indices/saude → { atualizadoEm, limite, dubladores: [...], estudios: [...], busca: { bytes } }
 * Gravado pela reconstrução semanal (e pelo script com --gravar).
 */
const LIMITE_DOC = 1_048_576
// buscaBytes: tamanho do índice da Busca, quando quem chama acabou de gravá-lo (evita a leitura)
// limpeza: resultado da limpeza de vínculos soltos (rotina.js), mostrado na Auditoria
async function registrarSaude(db, relatorio, agora = Date.now(), buscaBytes = null, limpeza = null) {
  let bytesBusca = buscaBytes
  if (bytesBusca === null) {
    const busca = await db.collection('indices').doc('dubladoresBusca').get()
    bytesBusca = busca.exists ? tamanhoDoc(busca.data()) : 0
  }
  const saude = {
    atualizadoEm: agora,
    limite: LIMITE_DOC,
    totais: { dubladores: relatorio.dubladores, estudios: relatorio.estudios.length, vinculos: relatorio.estudios.reduce((n, e) => n + e.vinculos, 0) },
    dubladores: relatorio.dubladoresMaiores.slice(0, 5),
    estudios: relatorio.estudios.slice(0, 5).map(({ slug, bytes, partes, maiorParte, vinculos }) => ({ slug, bytes, partes, maiorParte, vinculos })),
    busca: { bytes: bytesBusca },
    limpeza,
  }
  await db.collection('indices').doc('saude').set(saude)
  return saude
}

/*
 * O índice dividido em partes (dubladores/{id}.partes = N; as obras em dubladores/{id}/partes/{n} — plano
 * claude/plano-indice-dublador-em-partes.md). O principal de quem é dividido NÃO tem obras (o firestore.rules
 * recusa), então:
 *   - no gatilho do principal, as obras dele só contam quando NÃO há partes antes nem depois. Na divisão o
 *     principal perde as obras (que foram para as partes, no mesmo lote): sem esta regra, o gatilho leria
 *     "todas as obras saíram" e tiraria o dublador dos estúdios — o mesmo tipo de erro de 23/11/2026;
 *   - o nome ou a foto mudando num dividido: obrasDasPartes (lidas pelo gatilho) entram dos dois lados;
 *   - a parte: o perfil (nome, foto) é o do principal atual, igual nos dois lados.
 */
const { partesDoIndice } = require('./gerado/dublagem.cjs')
const ehDividido = (antes, depois) => Boolean(partesDoIndice(antes) || partesDoIndice(depois))
const mudouPerfil = (antes, depois) => Boolean(antes && depois) && (String(antes.nome || '') !== String(depois.nome || '') || String(antes.foto || '') !== String(depois.foto || ''))
const precisaDasPartes = (antes, depois) => ehDividido(antes, depois) && mudouPerfil(antes, depois)
function alteracoesDoPrincipal(dubladorId, antes, depois, obrasDasPartes = null) {
  if (!ehDividido(antes, depois)) return obrasDasPartes ? [] : alteracoes(dubladorId, antes, depois)
  if (!obrasDasPartes) return []
  return alteracoes(dubladorId, { ...antes, obras: obrasDasPartes }, { ...depois, obras: obrasDasPartes })
}
function alteracoesDaParte(dubladorId, perfil, antes, depois) {
  const { obras: _obras, ...semObras } = perfil || {}
  return alteracoes(dubladorId, antes ? { ...semObras, obras: antes.obras || {} } : null, depois ? { ...semObras, obras: depois.obras || {} } : null)
}

/*
 * Quantas partes cada resumo de estúdio tem (estudiosObras/{slug}.partes), guardado na instância por 10 min.
 * Por quê (14/12/2026): o gatilho roda a cada índice de dublador gravado e relia o principal de cada estúdio
 * tocado: num dia de "Completar" pelo painel, 4 mil execuções = 4 mil leituras do mesmo punhado de estúdios.
 * As partes só mudam na rotina de domingo (04h): nessa janela (domingo, 03h30 às 05h30) não usa a memória.
 * Um número velho no máximo põe o vínculo numa parte vizinha, e a rotina refaz tudo do zero no domingo.
 */
const VALIDADE_DAS_PARTES = 10 * 60 * 1000
function criarMemoriaDasPartes({ agora = () => Date.now(), validade = VALIDADE_DAS_PARTES } = {}) {
  const guardadas = new Map() // slug → { partes, existe, em }
  const naRotina = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(t).map((x) => [x.type, x.value]))
    const minutos = Number(p.hour) * 60 + Number(p.minute)
    return p.weekday === 'Sun' && minutos >= 210 && minutos < 330
  }
  return {
    // os slugs que precisam de leitura (fora da memória ou vencidos)
    faltam(slugs) {
      const t = agora()
      if (naRotina(t)) return [...slugs]
      return slugs.filter((slug) => !(guardadas.has(slug) && t - guardadas.get(slug).em < validade))
    },
    guardar(slug, partes, existe) { guardadas.set(slug, { partes: Math.max(1, Number(partes) || 1), existe: Boolean(existe), em: agora() }) },
    partes(slug) { return guardadas.get(slug)?.partes || 1 },
    existe(slug) { return guardadas.get(slug)?.existe === true },
  }
}

// grava em lote (BulkWriter: paraleliza e repete o que falhar por concorrência)
// estudios: partes parciais (merge); principais: [slug, dados] de estúdios que ainda não tinham resumo
const REPETIVEIS = new Set([4, 8, 10, 14]) // DEADLINE_EXCEEDED, RESOURCE_EXHAUSTED, ABORTED, UNAVAILABLE
async function aplicarMudancas(db, { estudios = new Map(), principais = [] }, aoFalhar = () => {}) {
  if (!estudios.size && !principais.length) return { estudios: 0, principais: 0, falhas: 0 }
  const escritor = db.bulkWriter()
  escritor.onWriteError((erro) => REPETIVEIS.has(erro.code) && erro.failedAttempts < 8)
  let falhas = 0
  // cada operação devolve uma promessa; a falha definitiva é contada e avisada (sem derrubar o lote)
  const vigiar = (promessa) => promessa.catch((erro) => { falhas++; aoFalhar(erro) })
  for (const [slug, dados] of principais) vigiar(escritor.set(db.collection('estudiosObras').doc(slug), dados, { merge: true }))
  for (const { slug, parte, dados } of estudios.values()) {
    vigiar(escritor.set(db.collection('estudiosObras').doc(slug).collection('partes').doc(String(parte)), dados, { merge: true }))
  }
  await escritor.close()
  return { estudios: estudios.size, principais: principais.length, falhas }
}

// registra as funções no index.js
function registrar(exports, { db, REGION_OPTIONS, agendar }) {
  const { onDocumentWritten } = require('firebase-functions/v2/firestore')
  const { logger } = require('firebase-functions')
  const { FieldValue } = require('firebase-admin/firestore')

  // espelha dubladores/{id} → partes dos estúdios afetados (o nome ficou: renomear = apagar e recriar a função)
  // 512 MiB: o dublador grande (Mauro Ramos, 1.700+ obras) tem o antes e o depois na memória ao mesmo
  // tempo; com 256 MiB, a gravação em massa da compactação (23/11/2026) estourou nos maiores
  // as alterações de um dublador → as partes dos resumos dos estúdios tocados (só o que muda no resumo)
  const memoria = criarMemoriaDasPartes()
  async function espelhar(dubladorId, todas, origem) {
    const lista = todas.filter((x) => !mesmoNoResumo(x))
    if (!lista.length) return
    // quantas partes cada estúdio tocado tem (1 leitura por estúdio fora da memória; só o documento principal)
    const slugs = estudiosDe(lista)
    const ler = memoria.faltam(slugs)
    const snaps = ler.length ? await db.getAll(...ler.map((slug) => db.collection('estudiosObras').doc(slug))) : []
    for (const s of snaps) memoria.guardar(s.id, s.data()?.partes, s.exists)
    const estudios = mudancasDosEstudios(lista, FieldValue.delete(), Date.now(), (slug) => memoria.partes(slug))
    const principais = slugs.filter((slug) => !memoria.existe(slug)).map((slug) => [slug, {
      versao: 2, partes: 1, atualizadoEm: Date.now(),
      nome: [...estudios.values()].find((r) => r.slug === slug && r.nome)?.nome || null,
    }])
    for (const [slug] of principais) memoria.guardar(slug, 1, true)
    const r = await aplicarMudancas(db, { estudios, principais }, (erro) => {
      logger.error(`falha ao gravar ${erro.documentRef?.path} (dublador ${dubladorId}): ${erro.message}`)
    })
    logger.info(`dublador ${dubladorId}${origem}: ${todas.length} obras mudadas, ${r.estudios + r.principais} gravações de estúdio (${r.estudios} partes, ${ler.length} leituras)${r.falhas ? `, ${r.falhas} falhas` : ''}`)
  }

  // espelha dubladores/{id} → partes dos estúdios afetados (o nome ficou: renomear = apagar e recriar a função)
  // 512 MiB: o dublador grande (Mauro Ramos, 1.700+ obras) tem o antes e o depois na memória ao mesmo
  // tempo; com 256 MiB, a gravação em massa da compactação (23/11/2026) estourou nos maiores
  exports.espelharVinculos = onDocumentWritten({ ...REGION_OPTIONS, document: 'dubladores/{dubladorId}', memory: '512MiB' }, async (event) => {
    const dubladorId = event.params.dubladorId
    const antes = event.data?.before?.exists ? event.data.before.data() : null
    const depois = event.data?.after?.exists ? event.data.after.data() : null
    await espelhar(dubladorId, alteracoesDoPrincipal(dubladorId, antes, depois, null), '')
    // dividido em partes e o nome ou a foto mudou: cada vínculo leva os dois, então lê as partes (N leituras)
    if (precisaDasPartes(antes, depois)) {
      const { lerPartes } = require('./indiceDublador')
      const obras = Object.assign({}, ...(await lerPartes(db, dubladorId)).map((p) => p?.obras || {}))
      await espelhar(dubladorId, alteracoesDoPrincipal(dubladorId, antes, depois, obras), ' (perfil, nas partes)')
    }
  })

  // espelha dubladores/{id}/partes/{n} (o índice grande dividido: plano claude/plano-indice-dublador-em-partes.md).
  // O perfil (nome, foto) vem do principal: 1 leitura. A divisão (as obras chegando nas partes) regrava os
  // pares iguais nos estúdios; o principal perdendo as obras na mesma hora não apaga nada (alteracoesDoPrincipal).
  exports.espelharPartesDoDublador = onDocumentWritten({ ...REGION_OPTIONS, document: 'dubladores/{dubladorId}/partes/{parteId}', memory: '512MiB' }, async (event) => {
    const dubladorId = event.params.dubladorId
    const antes = event.data?.before?.exists ? event.data.before.data() : null
    const depois = event.data?.after?.exists ? event.data.after.data() : null
    const principal = await db.collection('dubladores').doc(dubladorId).get()
    const perfil = principal.exists ? principal.data() || {} : {}
    await espelhar(dubladorId, alteracoesDaParte(dubladorId, perfil, antes, depois), ` (parte ${event.params.parteId})`)
  })

  // toda semana: refaz os resumos dos estúdios do zero (compacta, corrige desvios, redivide os grandes)
  // e, com a mesma leitura, limpa vínculos soltos e gera o índice da Busca, a cobertura e os tamanhos (rotina.js)
  // Memória: a rotina lê dubladores/ e dublagens/ inteiros de uma vez. Com 1 GiB, ela morreu por falta
  // de memória (V8 "heap", sinal 6) nos domingos 15 e 22/11/2026, depois de as importações crescerem a
  // base — e o índice da Busca, as contagens de títulos e o resto ficaram parados desde 08/11.
  // 2 GiB: roda ~1 min por semana, custo desprezível. Se morrer de novo, o Diagnóstico
  // (.github/workflows/diagnostico.yml) mostra; aí é hora de ler em partes.
  agendar('reconstruirEstudiosSemanal', {
    ...REGION_OPTIONS, schedule: 'every sunday 04:00', timeZone: 'America/Sao_Paulo', timeoutSeconds: 540, memory: '2GiB',
  }, async () => {
    const { executarRotina } = require('./rotina') // aqui dentro: rotina.js também usa este arquivo
    const { compactacao, estudios: r, limpeza, versoes, cobertura, ligacoes, suspeitos, busca, saude, vozes, creditosFicha, vinculosWiki, registroDePartes, divisao, leituras } = await executarRotina(db, { gravar: true })
    // a cópia de segurança roda antes, às 3h30, em função própria (copiaSeguranca.js)
    if (compactacao.pendentes) logger.info(`índice enxuto: ${compactacao.compactados} de ${compactacao.pendentes} dubladores compactados${compactacao.falhas ? ` (${compactacao.falhas} ficam para o próximo domingo)` : ''}`)
    logger.info(`rotina semanal (${leituras} leituras): ${r.estudios.length} estúdios, ${r.apagados} sobras de resumo apagadas, ${r.falhas} falhas; índice da Busca com ${busca.busca} dubladores; cobertura: ${cobertura.obras} obras; vínculos soltos removidos: ${limpeza.removidos}; reparo: ${limpeza.reparo.criadas} criadas, ${limpeza.reparo.apagadas} com ator trocado acertadas; estúdio por versão: ${versoes.corrigidas} entradas acertadas; vozes das obras: ${vozes.obras} obras em ${vozes.partes} parte(s); direção e tradução: ${creditosFicha.pessoas} pessoas; vínculos com a wiki: ${vinculosWiki.total}${vinculosWiki.cortado ? ` (${vinculosWiki.cortado} cortados)` : ''}`)
    // o registro de identidades em simulação (plano claude/plano-registro-de-identidades.md): o tamanho do índice, sem gravar
    if (ligacoes) logger.info(`ligações (simulação, nada gravado): ${ligacoes.total} obras, ${Math.round(ligacoes.bytes / 1024)} KB; wiki ${ligacoes.porFonte.wiki} com o número da página e ${ligacoes.wikiSemPageid} pelo título; DubLanet ${ligacoes.porFonte.dublanet}; AniList ${ligacoes.porFonte.anilist}`)
    // a conferência das importações antigas: a lista vai inteira para o log (o Diagnóstico mostra; o script confirma no TMDB)
    if (suspeitos?.length) logger.warn(`casamentos para conferir (${suspeitos.length}): ${JSON.stringify(suspeitos.map((x) => [x.chave, x.atorId, x.personagem, x.dubladores.join(' / ')]))}`)
    for (const d of divisao?.divididos || []) logger.warn(`índice dividido: ${d.nome} (${d.id}), ${d.total} entradas em ${d.n} partes`)
    for (const d of divisao?.pulados || []) logger.warn(`índice não dividido: ${d.id} — ${d.motivo}`)
    if (registroDePartes?.mudou) logger.warn(`registro de partes acertado: ${registroDePartes.dubladores} dublador(es) dividido(s)`)
    if (limpeza.pulada) logger.warn(`limpeza pulada: ${limpeza.orfaos} vínculos soltos passam do limite de ${limpeza.limite} (conferir antes de apagar)`)
    const perto = [
      ...r.estudios.filter((e) => e.maiorParte > 0.7 * LIMITE_DOC).map((e) => `estúdio ${e.slug}`),
      ...saude.dubladores.filter((d) => d.bytes > 0.7 * LIMITE_DOC).map((d) => `dublador ${d.nome || d.id}`),
      ...(saude.busca.bytes > 0.7 * LIMITE_DOC ? ['índice da Busca'] : []),
    ]
    if (perto.length) logger.warn(`documentos acima de 70% de 1 MB: ${perto.join(', ')}`)
    // aviso no celular do admin: dublador ou índice da Busca acima de 50% (avisosAdmin.js, tipo "documentos")
    if (saude) {
      const { avisarAdmins, mensagemDocumentos } = require('./avisosAdmin')
      await avisarAdmins(db, 'documentos', mensagemDocumentos(saude)).catch((erro) => logger.warn(`aviso de documentos falhou: ${erro.message}`))
    }
  })
}

module.exports = {
  nomesDoEstudio,
  limparNomeEstudio, slugEstudio, idVinculo, nomesEstudios,
  vinculoDe, vinculosDoDublador, alteracoes, mesmoNoResumo, alteracoesDoPrincipal, alteracoesDaParte, precisaDasPartes,
  parteDe, estudiosDe, mudancasDosEstudios, resumosCompletos, dividirResumo,
  reconstruirEstudios, registrarSaude, tamanhoDoc, aplicarMudancas, registrar, criarMemoriaDasPartes,
}
