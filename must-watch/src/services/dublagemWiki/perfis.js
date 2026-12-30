/*
 Perfis de dublador e de estúdio (páginas de pessoa e de estúdio na wiki).
*/
import { buscarPaginasWiki, obterWikitexto, urlDaImagemWiki } from './api.js'
import { campoInfobox, cortarProximoCampo, limparMarcacao, normalizarNome, semValor } from './marcacao.js'
import { limparPerfilDublagem } from '../../utils/perfilDublagem.js'
import { lerNomesAnterioresWiki } from './nomesAnteriores.js'

/* ------------------------------------------------------------------
 * Perfil de dublador (página de pessoa na wiki, "Infobox de dublador")
 * ------------------------------------------------------------------ */
// o quadro vem com espaço ou com sublinhado ("Infobox_de_dublador", ~15% das páginas)
const QUADRO_DUBLADOR = /\{\{\s*Infobox[\s_]+de[\s_]+dublador/i
// ator que também dubla (às vezes a si mesmo): só vale quando a página foi escolhida pelo link
const QUADRO_ATOR = /\{\{\s*Infobox[\s_]+de[\s_]+ator/i
const MESES = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
}

// "9 de maio de 1930" -> "1930-05-09" (só datas completas; só o ano não serve para o campo de data)
export function lerDataPorExtenso(texto) {
  const limpo = normalizarNome(limparMarcacao(texto || '')) // sem acentos, minúsculo
  const m = limpo.match(/(\d{1,2})\s*(?:o\s+)?de\s+([a-z]+)\s+de\s+(\d{4})/)
  if (m && MESES[m[2]]) {
    return `${m[3]}-${String(MESES[m[2]]).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`
  }
  const iso = String(texto || '').match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  if (iso) return iso[0]
  const barra = String(texto || '').match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/)
  if (barra) return `${barra[3]}-${barra[2].padStart(2, '0')}-${barra[1].padStart(2, '0')}`
  return ''
}

/*
 * Data completa ou, sem dia e mês, só o ano ("1995", "março de 1995" → "1995") — muitas páginas
 * só têm o ano do falecimento. "Década de 1940" / "anos 1940" não viram ano. '' se não achar.
 */
export function lerDataOuAno(texto, hoje = new Date()) {
  const completa = lerDataPorExtenso(texto)
  if (completa) return completa
  const limpo = normalizarNome(limparMarcacao(texto || ''))
  // "década de 1940", "nos anos 1940" (mas "75 anos 2015", a idade antes do ano, vale)
  if (/decada\s+(?:de\s+)?\d{4}/.test(limpo) || /(?:^|[a-z]\s)anos\s+(?:de\s+)?\d{4}/.test(limpo)) return ''
  const ano = Number(limpo.match(/\b(1[89]\d{2}|2\d{3})\b/)?.[1])
  return ano && ano <= hoje.getFullYear() ? String(ano) : ''
}

// Parágrafo de abertura (depois do infobox e antes da primeira seção/predefinição de bloco)
function lerAbertura(wiki) {
  let texto = wiki
  // tira o infobox do começo (conta as chaves para achar o fim dele)
  const inicio = texto.indexOf('{{Infobox')
  if (inicio !== -1) {
    let prof = 0
    for (let i = inicio; i < texto.length - 1; i++) {
      const par = texto.slice(i, i + 2)
      if (par === '{{') { prof++; i++ } else if (par === '}}') {
        prof--; i++
        if (prof === 0) { texto = texto.slice(i + 1); break }
      }
    }
  }
  // parágrafos de abertura (até 3), até a primeira seção ou bloco (lista de trabalhos, tabela…)
  const paragrafos = []
  let atual = []
  for (const linha of texto.split('\n')) {
    // aba de <tabber> colada no fim do texto ("…no país.|-|Produções="): o texto acaba ali
    const corte = linha.indexOf('|-|')
    const l = (corte >= 0 ? linha.slice(0, corte) : linha).trim()
    if (corte >= 0) {
      if (l) atual.push(l)
      break
    }
    // seção, predefinição, tabela (e as linhas dela: "|-", "|Dublagem="), abas (<tabber>) ou imagem
    if (/^(==|\{\{|\{\||\||!|<tabber|\[\[(Arquivo|File|Categoria):)/i.test(l)) {
      if (paragrafos.length || atual.length) break
      continue
    }
    if (!l) {
      if (atual.length) { paragrafos.push(atual.join(' ')); atual = [] }
      if (paragrafos.length >= 3) break
      continue
    }
    atual.push(l)
  }
  if (atual.length && paragrafos.length < 3) paragrafos.push(atual.join(' '))
  return paragrafos
    .map((p) => limparMarcacao(p.replace(/\[\[:?wikipedia:[^|\]]*\|([^\]]*)\]\]/gi, '$1')).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n')
}

/*
 * As amostras de voz do quadro da página ("Amostras de Voz": demo_voz_natural, demo_voz_caricata,
 * demo_voz_caricata_2…, ou só demo) → [{ rotulo: 'Voz caricata 2', arquivo: 'Xuxinha (2ª voz).ogg' }], na ordem
 * da página. Só arquivos de áudio. Quem traz para o app: ModalAmostrasVoz.vue ("Puxar da wiki").
 */
const AUDIO_WIKI = /\.(ogg|oga|mp3|wav|m4a|flac|opus)$/i
export function amostrasDaPaginaWiki(texto) {
  const saida = []
  const vistos = new Set()
  // o valor fica num lookahead: vários campos na mesma linha ("|demo_voz_natural=|demo=x.mp3}}")
  // continuam achados um a um. "demo" sozinho também vale (páginas mais antigas).
  for (const m of String(texto || '').matchAll(/\|\s*(demo(?:_voz[a-z0-9_]*)?)\s*=(?=([^\n]*))/gi)) {
    const arquivo = cortarProximoCampo(m[2]).replace(/^\s*\[\[(?:Arquivo|File|Media|Mídia):/i, '').replace(/[|\]].*$/, '').replace(/\}\}.*$/, '').trim() // o último campo fecha o quadro: "x.mp3}}"
    if (!AUDIO_WIKI.test(arquivo) || vistos.has(arquivo)) continue
    vistos.add(arquivo)
    const partes = m[1].toLowerCase().replace(/^demo(_voz)?_?/, '').split('_').filter(Boolean)
    const rotulo = partes.length ? `Voz ${partes.join(' ')}` : 'Amostra de voz'
    saida.push({ rotulo, arquivo })
  }
  // sem nada no quadro: os áudios da tabela "Amostras de Dublagem" ([[Arquivo:Fulano (Personagem).ogg]])
  if (!saida.length) {
    for (const m of String(texto || '').matchAll(/\[\[\s*(?:Arquivo|File|Media|Mídia)\s*:\s*([^\]|]+)/gi)) {
      const arquivo = m[1].trim()
      if (!AUDIO_WIKI.test(arquivo) || vistos.has(arquivo)) continue
      vistos.add(arquivo)
      // "Roberto_Macedo_(Relojeiro).ogg" → "Relojeiro"; sem parênteses, o nome do arquivo
      const nome = arquivo.replace(AUDIO_WIKI, '').replace(/_/g, ' ')
      saida.push({ rotulo: nome.match(/\(([^)]+)\)\s*$/)?.[1] || nome, arquivo })
    }
  }
  return saida
}

/*
 * "Informação profissional" do quadro (e o nome completo, a ocupação, a família e as redes) → o
 * perfilDublagem de utils/perfilDublagem.js, já limpo; sem nada, null. Os ids da família no app e
 * a fonte (o endereço da página) entram depois (buscarPerfilDubladorWiki e stores/pessoas.js).
 * Um campo pode ter vários valores ("RJ<br><small>(1989-2016)</small>{{traço}}SP"): cada um vira
 * um item, e o parêntese sozinho na linha seguinte é a nota do anterior.
 */
const SEPARADOR_WIKI = /<hr\s*\/?>|<br\s*\/?>|\{\{\s*tra[cç]o\s*\}\}|\n/gi
const PAGINA_LIGADA = /\[\[(?!\s*(?:Arquivo|File|Imagem|Image|Categoria):)\s*([^\]|]+)/i

// o valor cru do campo, sem as referências e sem o "}}" que fecha o quadro (quando é o último)
function valorDoQuadro(wiki, nome) {
  let v = String(campoInfobox(wiki, nome) || '')
    .replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?(<\/ref>|$)/gi, '')
  const conta = (re) => (v.match(re) || []).length
  while (/\}\}\s*$/.test(v) && conta(/\}\}/g) > conta(/\{\{/g)) v = v.replace(/\}\}\s*$/, '')
  return v.trim()
}

/* os itens de um campo: [{ t, n?, pagina? }]. notaNoTexto: "SP (remoto)" → nota; título "X (2017)" fica inteiro */
function itensDoQuadro(wiki, nome, { notaNoTexto = true } = {}) {
  const itens = []
  for (const parte of valorDoQuadro(wiki, nome).split(SEPARADOR_WIKI)) {
    let t = limparMarcacao(parte).replace(/\s+/g, ' ').trim()
    if (!t || semValor(t)) continue
    const soNota = t.match(/^\((.*)\)$/)
    if (soNota) {
      const anterior = itens.at(-1)
      if (anterior && soNota[1].trim()) anterior.n = [anterior.n, soNota[1].trim()].filter(Boolean).join(' · ')
      continue
    }
    const item = {}
    const nota = notaNoTexto && t.match(/^(.+?)\s*\(([^()]*)\)$/)
    if (nota) { t = nota[1].trim(); item.n = nota[2].trim() }
    item.t = t
    const ligada = PAGINA_LIGADA.exec(parte)
    if (ligada) item.pagina = ligada[1].replace(/_/g, ' ').trim()
    itens.push(item)
  }
  return itens
}

const REDES_DO_QUADRO = { instagram: 'instagram', youtube: 'youtube', tiktok: 'tiktok', twitter: 'x', facebook: 'facebook', twitch: 'twitch', bluesky: 'bluesky', threads: 'threads' }
const GRUPOS_DO_QUADRO = [['fam[ií]lia', 'familia'], ['c[oô]njuge', 'conjuge'], ['filhos', 'filhos']]

export function lerPerfilDublagemWiki(texto) {
  const wiki = String(texto || '')
  const periodos = (nome) => itensDoQuadro(wiki, nome).map((x) => {
    const a = Number((x.t.match(/\b(19|20)\d{2}\b/) || [])[0])
    const d = lerDataPorExtenso(x.t)
    return a ? { a, ...(d.startsWith(String(a)) ? { d } : {}), ...(x.n ? { n: x.n } : {}) } : null
  }).filter(Boolean)
  const trabalhos = (nome) => itensDoQuadro(wiki, nome, { notaNoTexto: false }).map(({ t, n }) => ({ t, n }))
  const familia = []
  for (const [campo, g] of GRUPOS_DO_QUADRO) {
    // só quem tem página na wiki (link): é a família que também está na dublagem
    for (const x of itensDoQuadro(wiki, campo)) {
      if (x.pagina) familia.push({ nome: x.pagina.replace(/\s*\([^)]*\)\s*$/, ''), g, n: x.n })
    }
  }
  const redes = {}
  for (const [campo, id] of Object.entries(REDES_DO_QUADRO)) {
    const v = limparMarcacao(valorDoQuadro(wiki, campo)).split('\n')[0].trim()
    if (v && !semValor(v)) redes[id] = v
  }
  return limparPerfilDublagem({
    nomeCompleto: limparMarcacao(valorDoQuadro(wiki, 'nome_completo')).split('\n')[0],
    ocupacoes: itensDoQuadro(wiki, 'ocupa[cç][aã]o').map((x) => x.t),
    inicio: periodos('entrada_dublagem'),
    saida: periodos('sa[ií]da_dublagem'),
    primeiro: trabalhos('primeiro_trabalho'),
    ultimo: trabalhos('[uú]ltimo_trabalho'),
    locais: itensDoQuadro(wiki, 'lugar_onde_exerce_dublagem').map(({ t, n }) => ({ t, n })),
    status: limparMarcacao(valorDoQuadro(wiki, 'status')).split('\n')[0],
    empresas: itensDoQuadro(wiki, 'empresas[ _]relacionadas').map((x) => x.t),
    familia,
    redes,
  })
}

/*
 * Lê a página de um dublador. Devolve só o que encontrou:
 *   { nome, arquivoFoto, nascimento, localNascimento, falecimento, situacao, biografia, amostras, perfilDublagem }
 * aceitarAtor: aceita também a página de ator ("Infobox de ator") — só com a página escolhida à mão.
 */
export function lerPerfilDubladorWiki(texto, { aceitarAtor = false } = {}) {
  const wiki = String(texto || '')
  if (!QUADRO_DUBLADOR.test(wiki) && !(aceitarAtor && QUADRO_ATOR.test(wiki))) return null
  const campo = (...nomes) => {
    for (const nome of nomes) {
      const v = limparMarcacao(campoInfobox(wiki, nome)).split('\n')[0].trim()
      if (v && !semValor(v)) return v
    }
    return ''
  }
  const status = normalizarNome(campo('status'))
  const falecimento = lerDataOuAno(campoInfobox(wiki, 'morte')) // muitas vezes só o ano
  let situacao = null
  if (falecimento || status.includes('falecid')) situacao = 'falecido'
  else if (status.includes('aposentad') || status.includes('inativ')) situacao = 'aposentado'
  else if (status.includes('ativ')) situacao = 'ativo'
  return {
    nome: campo('nome', 'nome_art[ií]stico') || null, // "nome_artístico=Abner Debret<br><small>(Pronúncia…)"
    arquivoFoto: String(campoInfobox(wiki, 'imagem') || '').replace(/\|.*$/, '').trim() || null,
    nascimento: lerDataOuAno(campoInfobox(wiki, 'nascimento')) || null,
    localNascimento: campo('lugar_nascimento', 'local_nascimento') || null,
    falecimento: falecimento || null,
    situacao,
    biografia: lerAbertura(wiki).slice(0, 5000) || null,
    amostras: amostrasDaPaginaWiki(wiki),
    perfilDublagem: lerPerfilDublagemWiki(wiki),
  }
}

/* uma página de pessoa → o perfil completo (com o link direto da foto e a fonte); não é de dublador → null */
async function lerPaginaDePessoa(tituloPedido, opcoes) {
  const { titulo, url, wikitexto } = await obterWikitexto(tituloPedido)
  const perfil = lerPerfilDubladorWiki(wikitexto, opcoes)
  if (!perfil) return null
  const foto = perfil.arquivoFoto ? await urlDaImagemWiki(perfil.arquivoFoto).catch(() => null) : null
  // a fonte vai junto com o perfil profissional: a licença da wiki (CC BY-SA) pede o crédito
  const perfilDublagem = perfil.perfilDublagem ? limparPerfilDublagem({ ...perfil.perfilDublagem, fonte: url }) : null
  return { ...perfil, perfilDublagem, foto, pagina: { titulo, url } }
}

/*
 * Procura a página do dublador pelo nome e lê o perfil (com o link direto da foto).
 * Prefere a página cujo título bate com o nome; aceita só páginas de dublador.
 * exato: só aceita página cujo título bate com o nome (uso em lote, sem revisão humana).
 * pagina: o título da página já conhecida (o link colado pelo admin ou a fonte salva): lê só
 *   ela, sem procurar pelo nome — e aceita também a página de ator.
 */
export async function buscarPerfilDubladorWiki(nome, { exato = false, pagina = '' } = {}) {
  if (pagina) return lerPaginaDePessoa(pagina, { aceitarAtor: true })
  const alvo = normalizarNome(nome)
  const paginas = await buscarPaginasWiki(nome)
  const bate = (p) => normalizarNome(p.titulo.replace(/\s*\([^)]*\)\s*$/, '')) === alvo
  const ordenadas = (exato
    ? paginas.filter(bate)
    : [...paginas.filter(bate), ...paginas.filter((p) => !bate(p))]
  ).slice(0, 2)
  for (const p of ordenadas) {
    const perfil = await lerPaginaDePessoa(p.titulo)
    if (perfil) return perfil
  }
  return null
}

/* ------------------------------------------------------------------
 * Perfil de estúdio (página do estúdio na wiki)
 * ------------------------------------------------------------------ */
const ehPaginaDeEstudio = (wiki) =>
  /\{\{\s*Infobox[^|}\n]*(est[uú]dio|empresa)/i.test(wiki) || /\[\[\s*Categoria\s*:\s*Est[uú]dios?\b/i.test(wiki)

/*
 * Lê a página de um estúdio. Os nomes dos campos variam entre páginas, então
 * cada dado aceita vários apelidos. Devolve só o que encontrou:
 *   { nome, arquivoLogo, fundacao, encerramento, localizacao, fundadores, situacao, site, descricao,
 *     nomesAnteriores: ['Tecnisom (1971–1984)', …] } (titulo: o da página, para não contar o nome atual)
 */
export function lerPerfilEstudioWiki(texto, { exigirInfobox = true, titulo = '' } = {}) {
  const wiki = String(texto || '')
  if (QUADRO_DUBLADOR.test(wiki)) return null
  if (exigirInfobox && !ehPaginaDeEstudio(wiki)) return null
  const campo = (...nomes) => {
    for (const nome of nomes) {
      const valor = limparMarcacao(campoInfobox(wiki, nome)).replace(/\s*\n\s*/g, ', ').trim()
      if (valor && !semValor(valor)) return valor
    }
    return ''
  }
  const arquivo = (...nomes) => {
    for (const nome of nomes) {
      const v = String(campoInfobox(wiki, nome) || '')
        .replace(/^\s*\[\[(?:Arquivo|File|Imagem|Image):/i, '').replace(/[|\]].*$/, '').trim()
      if (v) return v
    }
    return ''
  }
  const encerramento = campo('fechamento', 'encerramento', 'extin[cç][aã]o', 'fim', 'dissolu[cç][aã]o', 'falência', 'fal[eê]ncia')
  const status = normalizarNome(campo('status', 'situa[cç][aã]o', 'estado'))
  let situacao = null
  if (encerramento || /fechad|encerrad|extint|inativ|falid/.test(status)) situacao = 'encerrado'
  else if (status.includes('ativ')) situacao = 'ativo'
  return {
    nome: campo('nome') || null,
    arquivoLogo: arquivo('logo', 'logotipo', 'imagem', 'image') || null,
    fundacao: campo('funda[cç][aã]o', 'fundado', 'fundada', 'data_de_funda[cç][aã]o', 'data_funda[cç][aã]o', 'in[ií]cio', 'cria[cç][aã]o') || null,
    encerramento: encerramento || null,
    localizacao: campo('sede', 'localiza[cç][aã]o', 'local', 'cidade', 'endere[cç]o', 'pa[ií]s') || null,
    fundadores: campo('fundadore?s?', 'fundadora?s?', 'propriet[aá]rios?', 'donos?') || null,
    situacao,
    site: (String(campoInfobox(wiki, 'site') || campoInfobox(wiki, 'website') || '').match(/https?:\/\/[^\s\]|]+/) || [null])[0],
    descricao: lerAbertura(wiki).slice(0, 5000) || null,
    nomesAnteriores: lerNomesAnterioresWiki(wiki, [titulo, campo('nome').split(',')[0]]),
  }
}

/*
 * Procura a página do estúdio pelo nome e lê o perfil (com o link direto do logo).
 * Prefere a página cujo título bate com o nome ("Álamo" ou "Álamo (estúdio)").
 */
export async function buscarPerfilEstudioWiki(nome) {
  const alvo = normalizarNome(nome)
  if (!alvo) return null
  const paginas = await buscarPaginasWiki(nome)
  const bate = (p) => normalizarNome(p.titulo.replace(/\s*\([^)]*\)\s*$/, '')) === alvo
  const ordenadas = [...paginas.filter(bate), ...paginas.filter((p) => !bate(p))].slice(0, 3)
  for (const pagina of ordenadas) {
    const { titulo, url, wikitexto } = await obterWikitexto(pagina.titulo)
    // título exato pode não ter infobox; os demais só valem se forem página de estúdio
    const perfil = lerPerfilEstudioWiki(wikitexto, { exigirInfobox: !bate(pagina), titulo })
    if (!perfil) continue
    const logo = perfil.arquivoLogo ? await urlDaImagemWiki(perfil.arquivoLogo).catch(() => null) : null
    return { ...perfil, logo, pagina: { titulo, url } }
  }
  return null
}
