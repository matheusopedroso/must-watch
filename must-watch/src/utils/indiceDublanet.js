/*
 * O índice dos tópicos da Dublapédia do DubLanet (título do tópico → número): o "tópico no
 * DubLanet" do admin no título e no Importar dublagem, sem procurar o link à mão.
 *   montado por scripts/indiceDublanet.mjs (GitHub Actions, .github/workflows/dublanet.yml), que
 *   lê a versão simplificada das listas do fórum; gravado em indices/dublanet (+ partes);
 *   lido pelo app em services/firebase/indiceDublanet.js (só admin, quando precisa).
 * Só regra (app e script); testes em tests/indice-dublanet.test.mjs.
 */
import { paraComparar } from './texto.js'
import { chaveDoPar, normalizarParaComparar } from './dubladorParecido.js'

// as seções da Dublapédia → o tipo do título (animações e animes têm filmes e séries)
export const FORUNS_DUBLANET = { 32: 'filme', 35: 'serie', 36: 'serie', 33: 'ambos', 34: 'ambos', 45: 'ambos' }
// a seção de cada fórum, como o DubLanet chama (o modal de Diferenças mostra de onde veio o tópico)
export const SECOES_DUBLANET = { 32: 'Filmes', 35: 'Seriados e Minisséries', 36: 'Novelas', 33: 'Animações Ocidentais', 34: 'Animes', 45: 'Animações Brasileiras' }

/*
 * De onde veio a divergência: "Kim Possible · Animações Ocidentais". topico: { titulo, forum } (o
 * gravado com o aviso) ou, nos avisos antigos, o tid procurado nas entradas do índice.
 */
export function topicoDoAviso(aviso, entradas = []) {
  let { titulo, forum } = aviso?.topico || {}
  if (!titulo) {
    const tid = Number(String(aviso?.url || '').match(/tid=(\d+)|thread-(\d+)/)?.slice(1).find(Boolean)) || null
    const achado = tid ? (entradas || []).find(([t]) => Number(t) === tid) : null
    if (achado) [, titulo, forum] = achado
  }
  if (!titulo) return ''
  const secao = SECOES_DUBLANET[forum]
  return secao ? `${titulo} · ${secao}` : String(titulo)
}
export const VERSAO_INDICE_DUBLANET = 1
const MAX_BYTES_PARTE = 850_000 // abaixo de 1 MB por documento do Firestore

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#039': "'" }
const decodificar = (t) => String(t || '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+|#039);/gi, (m, e) => ENTIDADES[e.toLowerCase()] ?? m)
  .replace(/\s+/g, ' ').trim()

/* uma página da lista do fórum (archive/index.php?forum-F-N.html) → [{ tid, titulo }] */
export function topicosDaPagina(html) {
  const vistos = new Set()
  const saida = []
  for (const m of String(html || '').matchAll(/thread-(\d{1,9})\.html"[^>]*>([^<]{1,300})</g)) {
    const tid = Number(m[1])
    if (vistos.has(tid)) continue
    vistos.add(tid)
    const titulo = decodificar(m[2])
    if (titulo) saida.push({ tid, titulo })
  }
  return saida
}

/* quantas páginas a lista do fórum tem (os links "forum-F-N.html" da paginação) */
export function paginasDoForum(html, forum) {
  let ultima = 1
  for (const m of String(html || '').matchAll(new RegExp(`forum-${Number(forum)}-(\\d+)\\.html`, 'g'))) ultima = Math.max(ultima, Number(m[1]))
  return ultima
}

/* as entradas [[tid, titulo, forum]] em partes de até ~850 KB: [{ versao, dados: '[…]' }] */
export function partesDoIndice(entradas, maxBytes = MAX_BYTES_PARTE) {
  const partes = []
  let atual = []
  let tamanho = 2
  for (const e of entradas) {
    const t = JSON.stringify(e).length + 1
    if (atual.length && tamanho + t > maxBytes) { partes.push(atual); atual = []; tamanho = 2 }
    atual.push(e)
    tamanho += t
  }
  if (atual.length) partes.push(atual)
  return partes.map((p) => ({ versao: VERSAO_INDICE_DUBLANET, dados: JSON.stringify(p) }))
}

/* os documentos das partes → [[tid, titulo, forum]] (parte estragada é pulada) */
export function entradasDoIndice(docs = []) {
  return docs.flatMap((d) => {
    try {
      const lista = JSON.parse(d?.dados || '[]')
      return Array.isArray(lista) ? lista.filter((e) => Array.isArray(e) && Number(e[0]) > 0 && e[1]) : []
    } catch {
      return []
    }
  })
}

/* junta a lista nova com a guardada (o mesmo tópico: fica o título novo) */
export function juntarEntradas(guardadas = [], novas = []) {
  const porTid = new Map(guardadas.map((e) => [Number(e[0]), e]))
  for (const e of novas) porTid.set(Number(e[0]), e)
  return [...porTid.values()].sort((a, b) => b[0] - a[0])
}

/*
 * O título do tópico → { nomes, ano, versao }:
 *   "Psicose (1998) - 1ª Dublagem"                      → ["psicose"], 1998, "1ª Dublagem"
 *   "Não Alimente as Crianças (Please don't feed …)"     → ["nao alimente as criancas", "please dont feed …"]
 *   "A Dupla Explosiva (Altrimenti ci Arrabbiamo / Watch Out, Were Mad)" → os 3 nomes
 *   "Fuga Mortal (The Mongoose) - 2026"                 → ["fuga mortal", "the mongoose"], 2026
 */
export function lerTituloDoTopico(titulo) {
  let texto = String(titulo || '').trim()
  let versao = ''
  let ano = null
  const sufixo = texto.match(/\s+-\s+([^()]*)$/)
  if (sufixo) {
    const s = sufixo[1].trim()
    if (/^(19|20)\d{2}$/.test(s)) ano = Number(s)
    // só é versão o que fala de dublagem ("1ª Dublagem", "Redublagem", "Versão Netflix");
    // "Série Limitada", "Minissérie", "Especial" descrevem a obra
    else if (/dublage|vers[aã]o/i.test(s)) versao = s
    texto = texto.slice(0, sufixo.index).trim()
  }
  const nomes = []
  for (const m of texto.matchAll(/\(([^()]*)\)/g)) {
    const dentro = m[1].trim()
    if (/^(19|20)\d{2}$/.test(dentro)) { ano = ano || Number(dentro); continue }
    nomes.push(...dentro.split(/\s+\/\s+/))
  }
  const principal = texto.replace(/\([^()]*\)/g, ' ').trim()
  return {
    nomes: [...new Set([principal, ...nomes].map(paraComparar).filter(Boolean))],
    ano,
    versao,
  }
}

/*
 * Os tópicos de um título: o nome (em português ou o original) igual ao do tópico; o ano, quando
 * os dois têm, precisa bater (±1); a seção precisa servir para o tipo. Os de versão ("1ª Dublagem")
 * vêm juntos — quem escolhe é o admin. → [{ tid, titulo, forum, versao, anoBate }], no máximo `max`.
 * animacao (o gênero Animação do TMDB; null = não sei): o título de carne e osso não olha as seções
 * de animação/anime ("Kim Possible" 2019 × o desenho); o animado prefere elas.
 */
export const FORUNS_ANIMACAO = new Set([33, 34, 45])
export const GENERO_ANIMACAO = 16 // TMDB, filmes e séries
export const ehAnimacao = (midia) => (Array.isArray(midia?.generoIds) && midia.generoIds.length
  ? midia.generoIds.map(Number).includes(GENERO_ANIMACAO)
  : null)
export function topicosDoTitulo(entradas, { titulo, tituloOriginal, ano = null, tipo = 'filme', animacao = null } = {}, max = 3) {
  const alvos = new Set([titulo, tituloOriginal].map(paraComparar).filter(Boolean))
  if (!alvos.size) return []
  const anoAlvo = Number(String(ano || '').slice(0, 4)) || null
  const achados = []
  for (const [tid, tituloTopico, forum] of entradas || []) {
    const tipoForum = FORUNS_DUBLANET[forum]
    if (tipoForum && tipoForum !== 'ambos' && tipoForum !== tipo) continue
    const deAnimacao = FORUNS_ANIMACAO.has(Number(forum))
    if (animacao === false && deAnimacao) continue
    const lido = lerTituloDoTopico(tituloTopico)
    if (!lido.nomes.some((n) => alvos.has(n))) continue
    if (anoAlvo && lido.ano && Math.abs(lido.ano - anoAlvo) > 1) continue
    // o ano batendo vem primeiro; depois o tópico mais novo
    achados.push({ tid: Number(tid), titulo: tituloTopico, forum: Number(forum) || null, versao: lido.versao, anoBate: Boolean(anoAlvo && lido.ano), nota: (anoAlvo && lido.ano ? 4 : 0) + (animacao && deAnimacao ? 2 : 0) + (lido.versao ? 0 : 1) })
  }
  return achados.sort((a, b) => b.nota - a.nota || b.tid - a.tid).slice(0, max).map(({ tid, titulo: t, forum, versao, anoBate }) => ({ tid, titulo: t, forum, versao, anoBate }))
}

/*
 * A importação automática do título (composables/useImportacaoAutomatica.js), quando a wiki não
 * tem a dublagem: os tópicos que valem ler. Algum com versão no nome ("1ª Dublagem": há mais de
 * uma dublagem) → nenhum, quem escolhe é o admin. Até MAX_TOPICOS_AUTOMATICO de mesmo nome
 * ("Manhunt" e "Último Ato (Manhunt)") são lidos e o elenco decide (services/importarDublagem.js).
 */
export const MAX_TOPICOS_AUTOMATICO = 3
export function topicosParaAutomatico(topicos = []) {
  if (!topicos.length || topicos.some((t) => t.versao)) return []
  return topicos.slice(0, MAX_TOPICOS_AUTOMATICO)
}

/*
 * Entre os tópicos lidos de mesmo nome, qual é o do título. O elenco decide, contando o que BATE:
 * as linhas novas seguras E as que já estão cadastradas com o mesmo dublador ('igual'). Sem
 * contar as iguais, o tópico certo de um título já completo ("Kim Possible - 2019") não trazia
 * nada e perdia para o desenho de mesmo nome ("Kim Possible"), que só trazia diferenças.
 *   lidos: [{ topico: { anoBate }, seguras: [], resultado: { linhas } }]
 * → { lido } | { motivo: 'varios-topicos' | 'nenhum-bateu' }
 * O ano no tópico batendo com o do título ganha; depois, um só que bata.
 */
export const linhasQueBatem = (lido) =>
  (lido?.seguras?.length || 0) + (lido?.resultado?.linhas || []).filter((l) => l.situacao === 'igual').length
export function escolherTopicoLido(lidos = []) {
  const batem = lidos.filter((l) => linhasQueBatem(l) > 0)
  const comAno = batem.filter((l) => l.topico?.anoBate)
  const candidatos = comAno.length ? comAno : batem
  if (candidatos.length === 1) return { lido: candidatos[0] }
  if (candidatos.length > 1) {
    // desempate: o de atores casados pelo nome bem à frente (2+ e o dobro do segundo)
    const [a, b] = [...candidatos].sort((x, y) => atoresPeloNome(y.resultado) - atoresPeloNome(x.resultado))
    const na = atoresPeloNome(a.resultado)
    if (na >= MINIMO_POR_NOME_SEM_ANO && na >= 2 * atoresPeloNome(b.resultado)) return { lido: a }
    return { motivo: 'varios-topicos' }
  }
  return { motivo: 'nenhum-bateu' }
}

/*
 * As linhas que a automática grava do tópico: as seguras da wiki (utils/correspondenciaWiki.js →
 * linhasSeguras) e, se o ano não está no tópico, pelo menos 2 atores casados pelo NOME — um filme
 * de mesmo nome teria outro elenco. linhasSeguras entra como parâmetro (a regra fica num lugar só).
 */
/*
 * Wiki × DubLanet: o ator que já tem voz e para quem o tópico traz outro nome (situacao 'soma' da
 * prévia). Não grava: vai para a Auditoria (motivo 'divergencia') com os dois lados.
 * Cada lado com o id da pessoa no app (o TMDB, ou "mw-…"; null se ainda não existe): o "Mesma
 * pessoa" do alerta do título junta os dois (components/titulo/AlertaDublanet.vue).
 * → [{ ator, personagem, cadastrado: [{ id, nome }], dublanet: [{ id, nome }] }]
 */
const ladoDa = (d) => ({ id: d?.id ? String(d.id) : (d?.local || null), nome: String(d?.nome || '').trim() })
// pares: { chaveDoParDaDivergencia: true } — os marcados "São pessoas diferentes" (indices/naoMesmaPessoa)
// não voltam como divergência em nenhum título
// Só o ator casado pelo NOME (ou o que você já escolheu): o mesmo personagem em outra produção
// ("Shego" no filme e no desenho) não é prova de nada. E só de tópico confirmado — o ano bate ou
// 2+ atores casam pelo nome —, senão o tópico pode ser de outra produção.
const CASOU_FORTE = new Set(['nome', 'escolha'])
export const atoresPeloNome = (resultado) => (resultado?.linhas || []).filter((l) => l.como === 'nome').length
export const topicoConfirmado = (resultado, anoBate) => Boolean(anoBate) || atoresPeloNome(resultado) >= MINIMO_POR_NOME_SEM_ANO
export function divergenciasDoTopico(resultado, pares = {}, anoBate = true) {
  if (!topicoConfirmado(resultado, anoBate)) return []
  return (resultado?.linhas || [])
    .filter((l) => l.situacao === 'soma' && l.ator && l.novos?.length && CASOU_FORTE.has(l.como))
    // o "só o personagem" (sem ator: utils/pessoaLocal.js) aparece pelo personagem
    .map((l) => ({ ator: l.ator.nome || l.ator.personagem || '', atorId: l.ator.id ? String(l.ator.id) : null, personagem: l.ator.personagem || '', cadastrado: (l.existentes || []).map(ladoDa).filter((d) => d.nome), dublanet: l.novos.map(ladoDa).filter((d) => d.nome) }))
    .filter((item) => !pares[chaveDoParDaDivergencia(item)])
    .slice(0, 20)
}

/*
 * O par de uma divergência (o primeiro de cada lado), na mesma chave do "Não é …" de Dubladores:
 * pelo id; quem não está no app entra pelo nome ("nome:gabriela milani").
 */
const ladoDoPar = (d) => (d?.id ? String(d.id) : `nome:${normalizarParaComparar(d?.nome)}`)
export const chaveDoParDaDivergencia = (item) => chaveDoPar(ladoDoPar(item?.cadastrado?.[0]), ladoDoPar(item?.dublanet?.[0]))
const nomes = (lado) => lado.map((d) => d.nome).join(' / ')
export const textoDasDivergencias = (lista = []) => lista
  .map((d) => `${d.ator}: ${nomes(d.cadastrado) || '?'} × DubLanet ${nomes(d.dublanet)}`).join('; ').slice(0, 900)

/*
 * Avisos anotados antes de guardar os itens (só o texto acima): de volta aos itens, achando cada
 * pessoa pelo nome na lista de dubladores (doNome(nome) → { id, nome } | null). Quem não for achado
 * fica sem id (o cartão mostra "não está no app").
 *   "Taylor Russell: Gaby Milani × DubLanet Gabriela Milani" → [{ ator, personagem: '', cadastrado, dublanet }]
 */
export function itensDoTextoDaDivergencia(texto = '', doNome = () => null) {
  const lado = (s) => String(s || '').split(' / ').map((n) => n.trim()).filter((n) => n && n !== '?')
    .map((nome) => {
      const achado = doNome(nome)
      return { id: achado?.id ? String(achado.id) : null, nome }
    })
  return String(texto).split(';').map((t) => t.trim()).map((t) => t.match(/^(.+?):\s*(.*?)\s*×\s*DubLanet\s+(.+)$/))
    .filter(Boolean)
    .map(([, ator, cad, dub]) => ({ ator: ator.trim(), personagem: '', cadastrado: lado(cad), dublanet: lado(dub) }))
}

/*
 * Diferenças → "esta é a voz certa": você marca no modal quem fica com o personagem — a de aqui,
 * a do DubLanet ou as duas (outra versão da dublagem). → a lista nova do ator, ou null (nada marcado).
 *   atual: a lista gravada do ator · escolha: { cadastrado: bool, dublanet: bool }
 *   mesmo(a, b): a mesma pessoa (utils/listaImportacao.js → mesmoDublador)
 * Só a do DubLanet: entra no lugar da de aqui, herdando o resto (estúdio, versão, temporadas).
 * As duas: a do DubLanet entra junto, só com o nome (o estúdio dela o tópico não garante).
 */
const IDENTIDADE = ['id', 'nome', 'foto', 'local', 'obras']
export function listaEscolhidaDaDivergencia(atual = [], item = {}, escolha = {}, mesmo = (a, b) => a.nome === b.nome) {
  if (!escolha.cadastrado && !escolha.dublanet) return null
  const daqui = (d) => (item.cadastrado || []).some((c) => mesmo(d, c))
  const tirados = escolha.cadastrado ? [] : atual.filter(daqui)
  const fica = escolha.cadastrado ? [...atual] : atual.filter((d) => !daqui(d))
  if (escolha.dublanet) {
    const herda = !escolha.cadastrado && tirados[0]
      ? Object.fromEntries(Object.entries(tirados[0]).filter(([k]) => !IDENTIDADE.includes(k)))
      : {}
    for (const d of item.dublanet || []) {
      if (fica.some((x) => mesmo(x, d))) continue
      fica.push({ ...herda, id: d.id || null, nome: d.nome })
    }
  }
  return fica
}

export const MINIMO_POR_NOME_SEM_ANO = 2
export function linhasSegurasDoTopico(resultado, anoBate, linhasSeguras) {
  const seguras = linhasSeguras(resultado, anoBate)
  if (anoBate) return seguras
  const porNome = (resultado?.linhas || []).filter((l) => l.como === 'nome').length
  return porNome >= MINIMO_POR_NOME_SEM_ANO ? seguras : []
}

/*
 * "Mesma pessoa" no alerta do título: os dois lados de uma divergência com quantas dublagens cada
 * um tem (porId: id → { id, nome, obras } da lista de dubladores) e quem fica — o de mais
 * dublagens; quem não está no app (0) nunca é o destino. → { lados: [cad, dub], alvo, origem }
 *   origem.noApp: a outra pessoa existe e tem dublagens a passar (senão só se ensina o nome)
 */
export function decisaoDaDivergencia(item, porId = () => null) {
  const lado = (d) => {
    const doApp = d?.id ? porId(String(d.id)) : null
    return { id: d?.id || null, nome: d?.nome || '', obras: Number(doApp?.obras) || 0, noApp: Boolean(doApp), item: doApp }
  }
  const cadastrado = lado(item?.cadastrado?.[0])
  const dublanet = lado(item?.dublanet?.[0])
  const alvo = dublanet.noApp && dublanet.obras > cadastrado.obras ? dublanet : cadastrado
  const origem = alvo === cadastrado ? dublanet : cadastrado
  return { lados: [cadastrado, dublanet], alvo, origem }
}
