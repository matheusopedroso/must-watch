/*
 Perfis de dublador e de estúdio (páginas de pessoa e de estúdio na wiki).
*/
import { buscarPaginasWiki, obterWikitexto, urlDaImagemWiki } from './api.js'
import { campoInfobox, cortarProximoCampo, limparMarcacao, normalizarNome, semValor } from './marcacao.js'

/* ------------------------------------------------------------------
 * Perfil de dublador (página de pessoa na wiki, "Infobox de dublador")
 * ------------------------------------------------------------------ */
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
    const l = linha.trim()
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
 * demo_voz_caricata_2…) → [{ rotulo: 'Voz caricata 2', arquivo: 'Xuxinha (2ª voz).ogg' }], na ordem
 * da página. Só arquivos de áudio. Quem traz para o app: ModalAmostrasVoz.vue ("Puxar da wiki").
 */
const AUDIO_WIKI = /\.(ogg|oga|mp3|wav|m4a|flac|opus)$/i
export function amostrasDaPaginaWiki(texto) {
  const saida = []
  const vistos = new Set()
  for (const m of String(texto || '').matchAll(/\|\s*(demo_voz[a-z0-9_]*)\s*=([^\n]*)/gi)) {
    const arquivo = cortarProximoCampo(m[2]).replace(/^\s*\[\[(?:Arquivo|File|Media|Mídia):/i, '').replace(/[|\]].*$/, '').replace(/\}\}.*$/, '').trim() // o último campo fecha o quadro: "x.mp3}}"
    if (!AUDIO_WIKI.test(arquivo) || vistos.has(arquivo)) continue
    vistos.add(arquivo)
    const partes = m[1].toLowerCase().replace(/^demo_voz_?/, '').split('_').filter(Boolean)
    const rotulo = partes.length ? `Voz ${partes.join(' ')}` : 'Amostra de voz'
    saida.push({ rotulo, arquivo })
  }
  return saida
}

/*
 * Lê a página de um dublador. Devolve só o que encontrou:
 *   { nome, arquivoFoto, nascimento, localNascimento, falecimento, situacao, biografia, amostras }
 */
export function lerPerfilDubladorWiki(texto) {
  const wiki = String(texto || '')
  if (!/\{\{\s*Infobox de dublador/i.test(wiki)) return null
  const campo = (nome) => limparMarcacao(campoInfobox(wiki, nome)).split('\n')[0].trim()
  const status = normalizarNome(campo('status'))
  const falecimento = lerDataPorExtenso(campoInfobox(wiki, 'morte'))
  let situacao = null
  if (falecimento || status.includes('falecid')) situacao = 'falecido'
  else if (status.includes('aposentad') || status.includes('inativ')) situacao = 'aposentado'
  else if (status.includes('ativ')) situacao = 'ativo'
  return {
    nome: campo('nome') || null,
    arquivoFoto: String(campoInfobox(wiki, 'imagem') || '').replace(/\|.*$/, '').trim() || null,
    nascimento: lerDataPorExtenso(campoInfobox(wiki, 'nascimento')) || null,
    localNascimento: campo('lugar_nascimento') || null,
    falecimento: falecimento || null,
    situacao,
    biografia: lerAbertura(wiki).slice(0, 5000) || null,
    amostras: amostrasDaPaginaWiki(wiki),
  }
}

/*
 * Procura a página do dublador pelo nome e lê o perfil (com o link direto da foto).
 * Prefere a página cujo título bate com o nome; aceita só páginas com "Infobox de dublador".
 * exato: só aceita página cujo título bate com o nome (uso em lote, sem revisão humana).
 */
export async function buscarPerfilDubladorWiki(nome, { exato = false } = {}) {
  const alvo = normalizarNome(nome)
  const paginas = await buscarPaginasWiki(nome)
  const bate = (p) => normalizarNome(p.titulo.replace(/\s*\([^)]*\)\s*$/, '')) === alvo
  const ordenadas = (exato
    ? paginas.filter(bate)
    : [...paginas.filter(bate), ...paginas.filter((p) => !bate(p))]
  ).slice(0, 2)
  for (const pagina of ordenadas) {
    const { titulo, url, wikitexto } = await obterWikitexto(pagina.titulo)
    const perfil = lerPerfilDubladorWiki(wikitexto)
    if (!perfil) continue
    const foto = perfil.arquivoFoto ? await urlDaImagemWiki(perfil.arquivoFoto).catch(() => null) : null
    return { ...perfil, foto, pagina: { titulo, url } }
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
 *   { nome, arquivoLogo, fundacao, encerramento, localizacao, fundadores, situacao, site, descricao }
 */
export function lerPerfilEstudioWiki(texto, { exigirInfobox = true } = {}) {
  const wiki = String(texto || '')
  if (/\{\{\s*Infobox de dublador/i.test(wiki)) return null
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
    const perfil = lerPerfilEstudioWiki(wikitexto, { exigirInfobox: !bate(pagina) })
    if (!perfil) continue
    const logo = perfil.arquivoLogo ? await urlDaImagemWiki(perfil.arquivoLogo).catch(() => null) : null
    return { ...perfil, logo, pagina: { titulo, url } }
  }
  return null
}
