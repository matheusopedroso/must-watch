/*
 * Lote do DubLanet (dez/2026): as obras que têm ficha na Dublapédia e ainda não existem no Must Watch.
 * O índice do DubLanet (utils/indiceDublanet.js) vai do TÍTULO ao tópico; aqui é o caminho de volta, do
 * tópico à obra do TMDB. Para não ter uma segunda regra de casamento, a obra só vale se der a volta: a regra
 * do Completar (topicosDoTitulo → topicosParaAutomatico), aplicada à obra achada, devolve o MESMO tópico.
 *
 * O funil (scripts/simularLoteDublanet.cjs): cada tópico cai num balde só —
 *   versao        "1ª Dublagem", "Redublagem"…: há mais de uma dublagem, quem escolhe é o admin
 *   sem-candidato o TMDB não achou nada que dê a volta
 *   ambiguo       mais de uma obra dá a volta (o mesmo nome, sem ano que separe): desde 14/12/2026, TODAS as
 *                 candidatas vão para a fila (as que não estão no app) — a importação só grava a que casa com o
 *                 elenco da ficha (sem ano no tópico: 2 atores pelo nome, linhasSegurasDoTopico); as outras saem sem gravar
 *   ja-no-app     a obra já tem dublagem no app (as incompletas são do Completar)
 *   repetido      outro tópico já levou a mesma obra
 *   portugal      obra portuguesa (o idioma original é o português e o país, Portugal): regra do app, nada de pt-PT
 *   falta         a obra não está no app: é o que o lote importaria (por popularidade)
 * Só regra (servidor e testes, via utils/paraServidor.js); testes em tests/lote-dublanet.test.mjs.
 */
import { FORUNS_DUBLANET, ehAnimacao, lerTituloDoTopico, topicosDoTitulo, topicosParaAutomatico } from './indiceDublanet.js'
import { paraComparar } from './texto.js'
import { paginaProvadaPeloNome, temAtorDoElenco } from './correspondenciaWiki.js'
import { limparVoz, MAX_VOZES_ADICIONAIS, pessoaDaVoz } from './vozesAdicionais.js'

export const BALDES_LOTE_DUBLANET = ['versao', 'sem-candidato', 'ambiguo', 'portugal', 'ja-no-app', 'repetido', 'falta']

/*
 * Obra de Portugal: o idioma original é o português e o país de origem é Portugal (a busca do TMDB traz
 * origin_country). As animações brasileiras e as obras do Brasil, também em português, ficam (são do app).
 */
export const ehDePortugal = (obra) => obra?.idioma === 'pt' && (obra?.paises || []).includes('PT')
// quantos resultados de cada busca no TMDB são testados (os primeiros são os de nome mais parecido)
export const CANDIDATOS_POR_BUSCA = 5

/*
 * O que procurar no TMDB para um tópico [tid, titulo, forum]:
 * → { tid, titulo, forum, versao, ano, tipos: ['filme'] | ['serie'] | ['filme', 'serie'], consultas: [nomes como escritos] }
 *   "Fuga Mortal (The Mongoose) - 2026" → consultas ["Fuga Mortal", "The Mongoose"], ano 2026
 */
export function buscaDoTopico([tid, titulo, forum] = []) {
  const lido = lerTituloDoTopico(titulo)
  let texto = String(titulo || '').trim()
  const sufixo = texto.match(/\s+-\s+([^()]*)$/)
  if (sufixo) texto = texto.slice(0, sufixo.index).trim()
  const dentro = [...texto.matchAll(/\(([^()]*)\)/g)].map((m) => m[1].trim()).filter((t) => !/^(19|20)\d{2}$/.test(t)).flatMap((t) => t.split(/\s+\/\s+/))
  const principal = texto.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  const tipoForum = FORUNS_DUBLANET[Number(forum)]
  return {
    tid: Number(tid),
    titulo: String(titulo || ''),
    forum: Number(forum) || null,
    versao: lido.versao,
    ano: lido.ano,
    tipos: tipoForum === 'filme' || tipoForum === 'serie' ? [tipoForum] : ['filme', 'serie'],
    consultas: [...new Set([principal, ...dentro].map((t) => t.trim()).filter(Boolean))].slice(0, 3),
  }
}

/* um resultado da busca do TMDB (search/movie ou search/tv) → a obra no formato que topicosDoTitulo lê */
export function midiaDoResultado(r, tipo) {
  const serie = tipo === 'serie'
  const data = serie ? r?.first_air_date : r?.release_date
  return {
    chave: `${tipo}:${r?.id}`,
    tipo,
    id: r?.id,
    titulo: (serie ? r?.name : r?.title) || '',
    tituloOriginal: (serie ? r?.original_name : r?.original_title) || '',
    ano: data ? String(data).slice(0, 4) : null,
    generoIds: Array.isArray(r?.genre_ids) ? r.genre_ids : [],
    popularidade: Number(r?.popularity) || 0,
    idioma: r?.original_language || null,
    paises: Array.isArray(r?.origin_country) ? r.origin_country : [],
    poster: r?.poster_path || null,
  }
}

/*
 * O índice por nome (uma vez para o lote inteiro): topicosDoTitulo só aceita tópicos com um nome igual ao da
 * obra, então dar a ela só esses dá o mesmo resultado — sem reler os milhares de títulos a cada candidato.
 *   → { porNome: Map(nome comparável → [entradas]) }  (aceito por daAVolta e decidirTopico no lugar das entradas)
 */
export function indicePorNome(entradas = []) {
  const porNome = new Map()
  for (const e of entradas) {
    for (const nome of lerTituloDoTopico(e[1]).nomes) {
      if (!porNome.has(nome)) porNome.set(nome, [])
      porNome.get(nome).push(e)
    }
  }
  return { porNome }
}
const entradasParaObra = (entradas, midia) => {
  if (!entradas?.porNome) return entradas
  const juntas = new Set([midia.titulo, midia.tituloOriginal].map(paraComparar).filter(Boolean).flatMap((n) => entradas.porNome.get(n) || []))
  return [...juntas]
}

/* a obra dá a volta? a regra do Completar, aplicada a ela, escolhe para ler exatamente este tópico */
export function daAVolta(entradas, midia, tid) {
  const topicos = topicosDoTitulo(entradasParaObra(entradas, midia), { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.ano, tipo: midia.tipo, animacao: ehAnimacao(midia) }, 5)
  return topicosParaAutomatico(topicos).some((t) => t.tid === Number(tid))
}

/*
 * Os candidatos de um tópico → o balde dele (sem olhar o app ainda):
 *   candidatos: as obras achadas (midiaDoResultado), de todas as buscas
 * → { balde: 'versao' | 'sem-candidato' | 'ambiguo' | null, obra?, outras? }  (null = casou com uma obra só)
 */
export function decidirTopico(entradas, busca, candidatos = []) {
  if (busca.versao) return { balde: 'versao' }
  const porChave = new Map()
  for (const c of candidatos) if (c?.id && !porChave.has(c.chave) && daAVolta(entradas, c, busca.tid)) porChave.set(c.chave, c)
  const voltam = [...porChave.values()]
  if (!voltam.length) return { balde: 'sem-candidato' }
  if (voltam.length > 1) return { balde: 'ambiguo', obras: voltam, outras: voltam.map((c) => `${c.titulo} (${c.ano || '?'}) ${c.chave}`) }
  if (ehDePortugal(voltam[0])) return { balde: 'portugal', obra: voltam[0] }
  return { balde: null, obra: voltam[0] }
}

/* a chave curta do índice obrasDubladas ("f603 s1399"): filme:603 → f603 */
export const chaveCurta = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return tipo && id ? `${tipo === 'serie' ? 's' : 'f'}${id}` : ''
}
export const lerObrasDubladas = (doc) => new Set(String(doc?.obras || '').split(/\s+/).filter(Boolean))

/*
 * Junta as decisões de todos os tópicos no funil:
 *   decisoes: [{ busca, balde, obra?, outras? }] · dubladas: Set das chaves curtas com dublagem no app
 * → { total, porBalde, porForum: { forum: { balde: n } }, faltam: [{ tid, titulo, forum, chave, obra, popularidade, ambiguo? }]
 *     (mais popular primeiro; com as candidatas dos ambíguos), exemplos: { balde: [texto…] }, candidatasAmbiguas }
 */
export function funilDoLote(decisoes = [], dubladas = new Set(), exemplosPorBalde = 8) {
  const porBalde = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, 0]))
  const porForum = {}
  const exemplos = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, []]))
  const faltam = []
  const levadas = new Set()
  let candidatas = 0
  const naFila = (d, obra, extra = {}) => {
    levadas.add(obra.chave)
    faltam.push({ tid: d.busca.tid, titulo: d.busca.titulo, forum: d.busca.forum, chave: obra.chave, obra: `${obra.titulo} (${obra.ano || '?'})`, popularidade: obra.popularidade, ...extra })
  }
  for (const d of decisoes) {
    let balde = d.balde
    // ambíguo: as candidatas que faltam no app vão para a fila (a importação decide pelo elenco da ficha)
    if (balde === 'ambiguo') {
      for (const obra of d.obras || []) {
        if (dubladas.has(chaveCurta(obra.chave)) || levadas.has(obra.chave)) continue
        naFila(d, obra, { ambiguo: true })
        candidatas++
      }
    }
    if (!balde) {
      if (dubladas.has(chaveCurta(d.obra.chave))) balde = 'ja-no-app'
      else if (levadas.has(d.obra.chave)) balde = 'repetido'
      else {
        balde = 'falta'
        naFila(d, d.obra)
      }
    }
    porBalde[balde]++
    const f = (porForum[d.busca.forum || 0] ||= {})
    f[balde] = (f[balde] || 0) + 1
    if (exemplos[balde].length < exemplosPorBalde) {
      const obra = d.obra ? ` → ${d.obra.titulo} (${d.obra.ano || '?'}) ${d.obra.chave}` : ''
      exemplos[balde].push(`${d.busca.titulo}${obra}${d.outras ? ` → ${d.outras.slice(0, 3).join(' | ')}` : ''}`)
    }
  }
  faltam.sort((a, b) => b.popularidade - a.popularidade || b.tid - a.tid)
  return { total: decisoes.length, porBalde, porForum, faltam, exemplos, candidatasAmbiguas: candidatas }
}

/*
 * A projeção do lote a partir da amostra (stage B: as fichas das N mais populares lidas de verdade):
 *   amostra: [{ status, vozes, custo }] (planoDaObra + custoDasGravacoes) · faltam: quantas obras no total
 *   orcamentoDia: gravações do dia para o lote (30% da franquia)
 * → { lidas, importariam, taxa, vozesPorObra, custoPorObra, obrasPrevistas, custoTotal, dias }
 *   taxa: das obras lidas, quantas importariam (o resto: ficha sem linhas seguras, tópico não confirmado…)
 */
export function projecaoDoLote(amostra = [], faltam = 0, orcamentoDia = 6000) {
  const importadas = amostra.filter((a) => a.status === 'completado')
  const lidas = amostra.length
  const taxa = lidas ? importadas.length / lidas : 0
  const vozesPorObra = importadas.length ? importadas.reduce((s, a) => s + a.vozes, 0) / importadas.length : 0
  const custoPorObra = importadas.length ? importadas.reduce((s, a) => s + a.custo, 0) / importadas.length : 0
  const obrasPrevistas = Math.round(faltam * taxa)
  const custoTotal = Math.round(obrasPrevistas * custoPorObra)
  return { lidas, importariam: importadas.length, taxa, vozesPorObra, custoPorObra, obrasPrevistas, vozesPrevistas: Math.round(obrasPrevistas * vozesPorObra), custoTotal, dias: orcamentoDia ? Math.ceil(custoTotal / orcamentoDia) : null }
}

/*
 * A FILA do lote automático (admin/loteDublanet, só o admin lê; scripts/rodadaLoteDublanet.cjs):
 *   fila:     "s4376.9666 f603.1685 …"  as obras que faltam, a mais popular primeiro (chave curta.tid)
 *   tentadas: "s4376 f585 …"            as que já passaram pela rodada (importadas ou não): a fila remontada
 *                                         (toda semana, com o índice novo do DubLanet) não as traz de volta
 *   hoje:     { dia, gravacoes }        o que o lote gastou no dia da cota (o limite dele: LIMITE_DO_LOTE)
 *   totais:   { importadas, vozes, gravacoes, naoImportadas }
 *   lentas:   { s4376: 2 }                as rodadas em que a ficha não respondeu: vai para o fim da fila e, na
 *                                         TENTATIVAS_DA_FICHA, sai como "ficha-lenta" (não trava a fila)
 * Um documento só: ~11 mil obras ≈ 200 KB (o limite do Firestore é 1 MiB).
 */
// 25/12/2026: a cota passa da franquia grátis (20 mil/dia). O que passa é cobrado (São Paulo: US$ 0,18 a cada 100 mil
// gravações → +30 mil/dia ≈ US$ 1,60/mês); a trava de R$ 30 no mês (functions/loteDublanet.js → travaDeCusto) segue valendo.
export const LIMITE_DO_LOTE = 40000         // gravações por dia do lote (era 10 mil: 50% da franquia grátis)
export const LIMITE_DO_DIA_TODO = 50000     // o app inteiro no dia: o lote + folga para o resto do app (era 15 mil)
export const LIMITE_POR_OBRA = 10000        // uma obra (ou versão) que passa disso fica "grande demais" (o limite antigo do lote)
export const LEITURAS_DO_DIA_TODO = 40000   // as leituras do app inteiro no dia (= LIMITE_LEITURAS_DA_AUTOMACAO)
export const TENTATIVAS_DA_FICHA = 3

const daChaveCurta = (c) => (c?.[0] === 's' ? `serie:${c.slice(1)}` : c?.[0] === 'f' ? `filme:${c.slice(1)}` : '')

/* a fila nova a partir do funil (faltam, já na ordem), sem as que já foram tentadas */
export function montarFila(faltam = [], tentadas = new Set()) {
  return faltam.map((f) => `${chaveCurta(f.chave)}.${f.tid}`).filter((item) => !tentadas.has(item.split('.')[0])).join(' ')
}

export function lerFila(doc = {}, dia = '') {
  const fila = String(doc.fila || '').split(/\s+/).filter(Boolean).map((item) => {
    const [curta, tid] = item.split('.')
    // ".v": as versões da obra (montarFilaComVersoes)
    return tid === 'v' ? { curta, chave: daChaveCurta(curta), tid: null, versoes: true } : { curta, chave: daChaveCurta(curta), tid: Number(tid) || null }
  }).filter((f) => f.chave)
  const hoje = doc.hoje?.dia === dia ? { dia, gravacoes: Number(doc.hoje.gravacoes) || 0 } : { dia, gravacoes: 0 }
  return {
    fila,
    tentadas: new Set(String(doc.tentadas || '').split(/\s+/).filter(Boolean)),
    hoje,
    totais: { importadas: 0, vozes: 0, gravacoes: 0, naoImportadas: 0, ...(doc.totais || {}) },
    lentas: { ...(doc.lentas || {}) },
    pausado: !!doc.pausado,
  }
}

/*
 * Quanto a rodada pode gravar: o que sobra do limite do lote no dia e o que sobra do dia todo do app
 * (usoDoDia: as gravações do projeto hoje, do Cloud Monitoring; null = não deu para ler → só o limite do lote,
 * pela metade, por cautela).
 */
export function orcamentoDaRodada({ hojeDoLote = 0, usoDoDia = null } = {}) {
  const doLote = LIMITE_DO_LOTE - hojeDoLote
  const doDia = usoDoDia == null ? Math.floor(LIMITE_DO_LOTE / 2) - hojeDoLote : LIMITE_DO_DIA_TODO - usoDoDia
  return Math.max(0, Math.min(doLote, doDia))
}

/* a obra passou pela rodada: sai da fila, entra nas tentadas e soma nos totais */
export function anotarNaFila(estado, { curta, status, vozes = 0, gravacoes = 0 }) {
  estado.fila = estado.fila.filter((f) => f.curta !== curta)
  estado.tentadas.add(curta)
  delete estado.lentas[curta]
  estado.hoje.gravacoes += gravacoes
  if (status === 'completado') {
    estado.totais.importadas++
    estado.totais.vozes += vozes
    estado.totais.gravacoes += gravacoes
  } else {
    estado.totais.naoImportadas++
  }
  return estado
}

/*
 * A ficha não respondeu nesta rodada (o fórum estava respondendo antes): a obra vai para o FIM da fila — uma
 * ficha que sempre demora não trava as outras. Na TENTATIVAS_DA_FICHA vez, sai da fila como "ficha-lenta".
 * → true se saiu da fila
 */
export function adiarNaFila(estado, curta) {
  const n = (estado.lentas[curta] || 0) + 1
  if (n >= TENTATIVAS_DA_FICHA) {
    anotarNaFila(estado, { curta, status: 'ficha-lenta' })
    return true
  }
  estado.lentas[curta] = n
  const item = estado.fila.find((f) => f.curta === curta)
  if (item) estado.fila = [...estado.fila.filter((f) => f.curta !== curta), item]
  return false
}

/* o estado → os campos do documento */
export const filaParaGravar = (estado) => ({
  fila: estado.fila.map((f) => `${f.curta}.${f.versoes ? 'v' : f.tid}`).join(' '),
  tentadas: [...estado.tentadas].join(' '),
  hoje: estado.hoje,
  totais: estado.totais,
  lentas: estado.lentas,
})

/*
 * AS VERSÕES (15/12/2026, fase de SIMULAÇÃO): os tópicos "Título - 1ª Dublagem", "- Redublagem", "- Versão Netflix"…
 * ficam fora do lote e do Completar (topicosParaAutomatico: com versão, o admin escolhe). Para medir quanto trariam,
 * cada tópico de versão vai à obra do TMDB por uma volta própria: a obra, pela regra do Completar SEM o corte das
 * versões (topicosDoTitulo), lista este tópico entre os dela. Uma obra só → o tópico é dela; mais de uma → ambíguo.
 * Os tópicos da mesma obra viram um grupo: as dublagens dela (scripts/simularVersoesDublanet.cjs).
 */
export const TOPICOS_DA_OBRA_COM_VERSOES = 8
export const ehTopicoDeVersao = (entrada) => Boolean(lerTituloDoTopico(entrada?.[1]).versao)

/* a versão escrita no tópico → um rótulo para contar ("1ª Dublagem", "Redublagem", "Versão Netflix"…) */
export function rotuloDaVersao(versao = '') {
  const v = String(versao).trim()
  const n = v.match(/(\d+)\s*[ªaº°o]?\s*dublage/i)
  if (n) return `${n[1]}ª Dublagem`
  if (/redublage/i.test(v)) return 'Redublagem'
  if (/dublagem\s+(original|cl[aá]ssica)/i.test(v)) return 'Dublagem original'
  const versaoDe = v.match(/vers[aã]o\s+(?:da\s+|do\s+|de\s+)?(.+)/i)
  if (versaoDe) return `Versão ${versaoDe[1].trim()}`
  return v || '?'
}

/* a obra dá a volta da versão? a regra do Completar sem o corte das versões lista este tópico entre os dela */
export function daAVoltaDaVersao(entradas, midia, tid) {
  return topicosDoTitulo(entradasParaObra(entradas, midia), { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.ano, tipo: midia.tipo, animacao: ehAnimacao(midia) }, TOPICOS_DA_OBRA_COM_VERSOES)
    .some((t) => t.tid === Number(tid))
}

/* o balde de um tópico de versão (como decidirTopico, pela volta da versão) */
export function decidirTopicoDeVersao(entradas, busca, candidatos = []) {
  const porChave = new Map()
  for (const c of candidatos) if (c?.id && !porChave.has(c.chave) && daAVoltaDaVersao(entradas, c, busca.tid)) porChave.set(c.chave, c)
  const voltam = [...porChave.values()]
  if (!voltam.length) return { balde: 'sem-candidato' }
  if (voltam.length > 1) return { balde: 'ambiguo', obras: voltam, outras: voltam.map((c) => `${c.titulo} (${c.ano || '?'}) ${c.chave}`) }
  if (ehDePortugal(voltam[0])) return { balde: 'portugal', obra: voltam[0] }
  return { balde: null, obra: voltam[0] }
}

/*
 * Os tópicos de versão agrupados pela obra:
 *   decisoes: [{ busca, balde, obra? }] · dubladas: as obras com dublagem no app (chaves curtas)
 * → { topicos, porBalde: { obra, 'sem-candidato', ambiguo, portugal }, obras: [{ chave, obra, popularidade, noApp,
 *     topicos: [{ tid, titulo, versao, rotulo }] }] (mais popular primeiro), porRotulo, porQuantidade, noApp, faltam }
 */
export function gruposDeVersoes(decisoes = [], dubladas = new Set()) {
  const porBalde = { obra: 0, 'sem-candidato': 0, ambiguo: 0, portugal: 0 }
  const porObra = new Map()
  const porRotulo = {}
  for (const d of decisoes) {
    if (d.balde) { porBalde[d.balde] = (porBalde[d.balde] || 0) + 1; continue }
    porBalde.obra++
    const rotulo = rotuloDaVersao(d.busca.versao)
    porRotulo[rotulo] = (porRotulo[rotulo] || 0) + 1
    if (!porObra.has(d.obra.chave)) {
      porObra.set(d.obra.chave, { chave: d.obra.chave, obra: `${d.obra.titulo} (${d.obra.ano || '?'})`, popularidade: d.obra.popularidade || 0, noApp: dubladas.has(chaveCurta(d.obra.chave)), topicos: [] })
    }
    porObra.get(d.obra.chave).topicos.push({ tid: d.busca.tid, titulo: d.busca.titulo, versao: d.busca.versao, rotulo })
  }
  const obras = [...porObra.values()].sort((a, b) => b.popularidade - a.popularidade)
  const porQuantidade = {}
  for (const o of obras) porQuantidade[o.topicos.length] = (porQuantidade[o.topicos.length] || 0) + 1
  return {
    topicos: decisoes.length, porBalde, obras, porRotulo, porQuantidade,
    noApp: obras.filter((o) => o.noApp).length, faltam: obras.filter((o) => !o.noApp).length,
  }
}

/*
 * A IMPORTAÇÃO DAS VERSÕES (15/12/2026): cada tópico da obra vira uma versão dela (a ficha do tópico traz o estúdio;
 * utils/fichaDublagem.js → juntarFichas soma à ficha gravada e cada voz nova fica ligada à versão do seu estúdio).
 * Ficam de fora as versões de CORTE (Integral, Estendida, do Diretor…): a mesma dublagem em outra edição do filme.
 * A ordem: a 1ª dublagem (e o tópico sem versão, que costuma ser ela) antes das seguintes.
 *   topicos: os de topicosDoTitulo (com as versões) → os que importar, na ordem; [] se nenhum é de versão
 */
const VERSAO_DE_CORTE = /integral|estendid|diretor|sem\s+cortes|editad|remasteriz/i
const ordemDaVersao = (t) => {
  if (!t.versao) return 1
  const r = rotuloDaVersao(t.versao)
  const n = r.match(/^(\d+)ª/)
  if (n) return Number(n[1])
  if (r === 'Dublagem original') return 0
  if (r === 'Redublagem') return 90
  return 95
}
export function topicosDaVersaoParaImportar(topicos = []) {
  // só a versão de CORTE não faz da obra uma obra de versões (Dexter "- Versão Integral": os outros tópicos, "- FX" e
  // "- DVD", não dizem qual dublagem são)
  if (!topicos.some((t) => t.versao && !VERSAO_DE_CORTE.test(t.versao))) return []
  return topicos.filter((t) => !t.versao || !VERSAO_DE_CORTE.test(t.versao))
    .map((t, i) => ({ t, i })).sort((a, b) => ordemDaVersao(a.t) - ordemDaVersao(b.t) || a.i - b.i).map(({ t }) => t)
}

/*
 * As linhas que a versão pode gravar sozinha: como linhasSeguras (correspondenciaWiki.js), mas o ator que JÁ tem voz
 * também entra — é a voz dele nesta outra dublagem ('soma'), ou a mesma pessoa nas duas ('igual': ganha a versão).
 * Casou pelo nome do ator (ou o ano do tópico bateu); nunca o "parecido" nem o homônimo. Sem o ano, 2 atores pelo nome.
 */
export function linhasSegurasDaVersao(resultado, anoBate) {
  const linhas = resultado?.linhas || []
  if (!temAtorDoElenco(resultado)) return [] // só "só o personagem" ou atores do app: nada prova que é desta obra
  if (!anoBate && linhas.filter((l) => l.como === 'nome').length < 2) return []
  // com o ano, ou com a página provada pelos nomes (utils/correspondenciaWiki.js → paginaProvadaPeloNome), o "pelo personagem" também
  const provada = anoBate || paginaProvadaPeloNome(resultado)
  return linhas.filter((l) => l.ator && ['novo', 'soma', 'igual'].includes(l.situacao)
    && l.jeito !== 'parecido' && l.jeito !== 'homonimo' && (provada || l.como === 'nome'))
}
/*
 * As VOZES ADICIONAIS que o lote importa sozinho ("Outras vozes" da ficha; 18/12/2026 — antes o admin entrava em cada
 * título para importar o resto). Cada nome passa pelo mesmo dubladorNoTmdb das vozes do elenco; entra só o seguro:
 * o nome igual a um dublador (ou pessoa nova sem ninguém parecido). O nome corrigido ("Mauro Rams"), a sugestão
 * ("É Gaby Milani?") e o desativado ficam para o admin, no Importar dublagem. Quem já está na obra não repete.
 * O lote só chama com vozes do elenco seguras na mesma ficha: são elas que provam que a ficha é da obra.
 *   nomes: resultado.adicionais · resolver: motor.dubladorNoTmdb · atuais: dublagens/{obra}.vozesAdicionais
 */
export async function vozesSegurasDoLote(nomes = [], resolver, { atuais = [], notas = {} } = {}) {
  const vistos = new Set((atuais || []).map(pessoaDaVoz))
  const saida = []
  const lista = (nomes || []).filter((n) => typeof n === 'string' && n.trim()).slice(0, MAX_VOZES_ADICIONAIS)
  for (let i = 0; i < lista.length; i += 6) {
    const pedidos = lista.slice(i, i + 6)
    const lote = await Promise.all(pedidos.map((nome) => Promise.resolve(resolver({ nome }, [])).catch(() => null)))
    for (const [j, d] of lote.entries()) {
      if (!d || d.desativado || d.corrigidoDe || d.sugestao) continue
      // a nota dos episódios da ficha ("ep. 1-2") vai junto (resultado.notasAdicionais)
      const voz = limparVoz({ id: d.id, local: d.local, nome: d.nome, foto: d.foto, origem: 'dublanet', nota: notas?.[pedidos[j].toLowerCase()] })
      if (!voz || vistos.has(pessoaDaVoz(voz))) continue
      vistos.add(pessoaDaVoz(voz))
      saida.push(voz)
    }
  }
  return saida
}

// as vozes que a versão traz de fato (a 'igual' só marca a versão de quem já estava)
export const vozesDaVersao = (seguras = []) => seguras.filter((l) => l.situacao === 'novo' || (l.situacao === 'soma' && l.novos?.length)).length

/*
 * A fila com as versões (o item "s1405.v": todos os tópicos de versão da obra): primeiro as obras com versões que
 * FALTAM no app, depois as que já estão nele (ganham a 2ª dublagem), cada grupo da mais popular; então a fila de
 * sempre. Sem as já tentadas e sem repetir a obra.
 *   faltam: funilDoLote().faltam · grupos: gruposDeVersoes() → o texto da fila
 */
export function montarFilaComVersoes(faltam = [], grupos = null, tentadas = new Set()) {
  const vistas = new Set()
  const itens = []
  const versoes = grupos?.obras || []
  for (const o of [...versoes.filter((x) => !x.noApp), ...versoes.filter((x) => x.noApp)]) {
    const curta = chaveCurta(o.chave)
    if (!curta || tentadas.has(curta) || vistas.has(curta)) continue
    vistas.add(curta)
    itens.push(`${curta}.v`)
  }
  for (const f of faltam) {
    const curta = chaveCurta(f.chave)
    if (!curta || tentadas.has(curta) || vistas.has(curta)) continue
    vistas.add(curta)
    itens.push(`${curta}.${f.tid}`)
  }
  return itens.join(' ')
}

/*
 * A importação À MÃO (16/12/2026, functions/loteManual.js): o próximo item da fila do tipo pedido e a fila contada
 * para a aba do painel. 'versoes' = os itens ".v" (as obras com versões); 'filme'/'serie' pelo tipo da obra.
 */
export const TIPOS_DO_MANUAL = ['tudo', 'filme', 'serie', 'versoes']
const doTipo = (f, tipo) => tipo === 'versoes' ? f.versoes : tipo === 'filme' ? f.chave?.startsWith('filme:') : tipo === 'serie' ? f.chave?.startsWith('serie:') : true
export const proximoDaFila = (estado, tipo = 'tudo') => estado.fila.find((f) => doTipo(f, tipo)) || null
export function contarFila(estado) {
  return {
    total: estado.fila.length,
    filmes: estado.fila.filter((f) => doTipo(f, 'filme')).length,
    series: estado.fila.filter((f) => doTipo(f, 'serie')).length,
    versoes: estado.fila.filter((f) => f.versoes).length,
  }
}

/*
 * Devolve à fila as `quantas` últimas obras tentadas (scripts/devolverAFila.cjs): voltam no INÍCIO, como versões
 * (".v"), e saem das tentadas. Para quando um erro do código tirou obras da fila (22–23/12/2026: a voz adicional
 * de dublador já cadastrado derrubava a gravação). A que já está na fila não entra de novo. → as curtas devolvidas
 */
export function devolverAFila(estado, quantas = 0) {
  const ultimas = [...estado.tentadas].slice(-Math.max(0, quantas))
  const naFila = new Set(estado.fila.map((f) => f.curta))
  const voltam = ultimas.filter((c) => !naFila.has(c) && daChaveCurta(c))
  for (const c of ultimas) estado.tentadas.delete(c)
  estado.fila = [...voltam.map((curta) => ({ curta, chave: daChaveCurta(curta), tid: null, versoes: true })), ...estado.fila]
  return voltam
}
