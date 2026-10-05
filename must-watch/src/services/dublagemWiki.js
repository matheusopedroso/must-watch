/*
 * Dublagem Wiki (Fandom / MediaWiki) — busca de páginas e leitura do wikitexto.
 *
 * Conteúdo da wiki sob licença CC BY-SA: sempre exibir o crédito com link
 * para a página de origem (o app grava `fonte` junto com a dublagem).
 *
 * A API do Fandom não libera CORS para fetch, então as consultas vão por JSONP
 * direto do navegador e, se falharem, pela Cloud Function `dublagemWiki`
 * (só admin). A leitura do wikitexto continua aqui no app.
 */
import { chamarFuncaoFirebase } from '@/services/firebase'
import { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'

export { WIKI_BASE, WIKI_NOME }

export const urlDaPagina = (titulo) =>
  `${WIKI_BASE}/wiki/${encodeURIComponent(String(titulo).replace(/ /g, '_'))}`

const chamarFuncao = (dados) => chamarFuncaoFirebase('dublagemWiki', dados)

/*
 * JSONP: a API do MediaWiki aceita "callback=", e o navegador carrega a resposta
 * como <script>, sem passar pelo bloqueio de CORS. Como roda no navegador de quem
 * está usando, não esbarra no bloqueio que o Fandom aplica aos servidores do Google.
 */
let contadorJsonp = 0
function chamarApiJsonp(params, tempoLimite = 12000) {
  return new Promise((resolve, reject) => {
    const nome = `__mustwatchWiki${Date.now()}_${contadorJsonp++}`
    const url = new URL(`${WIKI_BASE}/api.php`)
    Object.entries({ format: 'json', callback: nome, ...params }).forEach(([k, v]) => url.searchParams.set(k, v))

    const script = document.createElement('script')
    const limpar = () => {
      clearTimeout(timer)
      delete window[nome]
      script.remove()
    }
    const timer = setTimeout(() => { limpar(); reject(new Error('Tempo esgotado ao consultar a wiki')) }, tempoLimite)
    window[nome] = (dados) => {
      limpar()
      if (dados?.error) reject(new Error(dados.error.info || 'Erro na API da wiki'))
      else resolve(dados)
    }
    script.onerror = () => { limpar(); reject(new Error('A wiki não respondeu')) }
    script.src = url.toString()
    document.head.appendChild(script)
  })
}

// Tenta direto do navegador (JSONP); se falhar, usa a Cloud Function
async function comReserva(direto, reserva) {
  try {
    return await direto()
  } catch (erroDireto) {
    console.warn('[Must Watch] Wiki direto do navegador falhou, tentando pelo servidor:', erroDireto?.message)
    return reserva()
  }
}

/* Páginas da wiki que batem com o texto (título da obra, em geral) */
export async function buscarPaginasWiki(texto) {
  const termo = String(texto || '').trim()
  if (termo.length < 2) return []
  const titulos = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'query', list: 'search', srsearch: termo, srlimit: '8', srnamespace: '0' })
      return (dados?.query?.search || []).map((r) => String(r.title))
    },
    async () => (await chamarFuncao({ acao: 'buscar', termo })).paginas || [],
  )
  return titulos.map((titulo) => ({ titulo, url: urlDaPagina(titulo) }))
}

/* Wikitexto de uma página (segue redirecionamentos) */
/*
 * Wikitexto de uma página, com a identidade dela na wiki:
 *   pageid — número fixo da página (não muda se ela for renomeada)
 *   revid  — número da edição lida (muda a cada edição na wiki)
 */
export async function obterWikitexto(titulo) {
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'parse', page: titulo, prop: 'wikitext', redirects: '1' })
      return {
        titulo: dados?.parse?.title || titulo,
        wikitexto: dados?.parse?.wikitext?.['*'] ?? '',
        pageid: dados?.parse?.pageid,
        revid: dados?.parse?.revid,
      }
    },
    () => chamarFuncao({ acao: 'pagina', titulo }),
  )
  const tituloFinal = resultado.titulo || titulo
  return {
    titulo: tituloFinal,
    url: urlDaPagina(tituloFinal),
    wikitexto: String(resultado.wikitexto || ''),
    pageid: numeroWiki(resultado.pageid),
    revid: numeroWiki(resultado.revid),
  }
}

const numeroWiki = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

/* Fonte gravada junto da dublagem (crédito + identidade da página) */
export const fonteDaPagina = (pagina) => ({
  nome: WIKI_NOME,
  url: pagina.url,
  titulo: pagina.titulo,
  pageid: pagina.pageid ?? null,
  revid: pagina.revid ?? null,
})

/*
 * Páginas de uma categoria da wiki (ex.: "Filmes", "Séries"), 50 por vez.
 * Devolve { titulos, continuar } — passe "continuar" para pegar o próximo bloco;
 * quando vier null, a categoria acabou.
 */
/*
 * aPartirDe: começa a listagem neste título (ordem alfabética da categoria), quando
 * não há cursor salvo — para retomar de onde parou depois de limpar o navegador.
 */
export async function listarPaginasDaCategoria(categoria, continuar = null, { aPartirDe = '' } = {}) {
  const params = {
    action: 'query',
    list: 'categorymembers',
    cmtitle: `Categoria:${String(categoria).replace(/^Categoria:/i, '')}`,
    cmlimit: '50',
    cmnamespace: '0',
    cmtype: 'page',
  }
  if (continuar) params.cmcontinue = continuar
  else if (aPartirDe) params.cmstartsortkeyprefix = aPartirDe
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp(params)
      const membros = dados?.query?.categorymembers || []
      return {
        titulos: membros.map((p) => String(p.title)),
        pageids: membros.map((p) => p.pageid),
        continuar: dados?.continue?.cmcontinue || null,
      }
    },
    () => chamarFuncao({ acao: 'categoria', categoria, continuar }),
  )
  const titulos = resultado.titulos || []
  // título -> pageid (a Cloud Function antiga não mandava pageids: fica vazio)
  const pageids = {}
  titulos.forEach((t, i) => { const id = numeroWiki(resultado.pageids?.[i]); if (id) pageids[t] = id })
  return { titulos, pageids, continuar: resultado.continuar || null }
}

/*
 * Quantas páginas cada categoria da wiki tem (1 consulta para todas).
 * { 'Filmes': 12345, 'Séries': 6789, ... } — null se a wiki não responder.
 */
export async function contarPaginasDasCategorias(categorias = []) {
  if (!categorias.length) return null
  try {
    const dados = await chamarApiJsonp({
      action: 'query',
      prop: 'categoryinfo',
      titles: categorias.map((c) => `Categoria:${c}`).join('|'),
    })
    const saida = {}
    for (const pagina of Object.values(dados?.query?.pages || {})) {
      const nome = String(pagina.title || '').replace(/^Categoria:/i, '')
      saida[nome] = Number(pagina.categoryinfo?.pages || 0)
    }
    return saida
  } catch {
    return null
  }
}

/*
 * Endereço direto de um arquivo de imagem da wiki ("Foto.jpg" -> https://static.wikia…).
 */
export async function urlDaImagemWiki(arquivo) {
  const nome = String(arquivo || '').replace(/^(Arquivo|File|Imagem|Image):/i, '').trim()
  if (!nome) return null
  const resultado = await comReserva(
    async () => {
      const dados = await chamarApiJsonp({ action: 'query', titles: `File:${nome}`, prop: 'imageinfo', iiprop: 'url' })
      const pagina = Object.values(dados?.query?.pages || {})[0]
      return { url: pagina?.imageinfo?.[0]?.url || null }
    },
    () => chamarFuncao({ acao: 'imagem', arquivo: nome }),
  )
  return resultado.url || null
}

/* ------------------------------------------------------------------
 * Leitura do wikitexto
 * ------------------------------------------------------------------ */

// Remove marcação de wiki e devolve texto simples
export function limparMarcacao(valor) {
  return String(valor || '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')                       // predefinições simples
    .replace(/\[\[(?:Arquivo|File|Imagem|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')          // [[Página|Texto]] -> Texto
    .replace(/\[\[([^\]]*)\]\]/g, '$1')                   // [[Página]] -> Página
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, '$1')      // [url texto] -> texto
    .replace(/'{2,}/g, '')
    // <br> e <hr> separam nomes na célula ("[[Márcio Seixas]]<hr>[[Élcio Romar]]")
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

export const normalizarNome = (valor) => String(valor || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/*
 * Corta o valor de um campo onde começa o próximo campo na MESMA linha
 * ("Megassom|direção_de_dublagem_1=Fulano" -> "Megassom"). Ignora "|" dentro
 * de [[...]] e {{...}}, que faz parte do link/predefinição.
 */
function cortarProximoCampo(valor) {
  let colchetes = 0
  let chaves = 0
  for (let i = 0; i < valor.length; i++) {
    const par = valor[i] + (valor[i + 1] || '')
    if (par === '[[') { colchetes++; i++; continue }
    if (par === ']]') { colchetes = Math.max(0, colchetes - 1); i++; continue }
    if (par === '{{') { chaves++; i++; continue }
    if (par === '}}') { chaves = Math.max(0, chaves - 1); i++; continue }
    if (valor[i] === '|' && !colchetes && !chaves &&
        (valor[i + 1] === '|' || /^\|\s*[^\s|=[\]{}<>]+\s*=/.test(valor.slice(i)))) {
      return valor.slice(0, i)
    }
  }
  return valor
}

// Um campo do infobox: |nome=valor (até a quebra de linha ou o próximo |campo=)
function campoInfobox(texto, nome) {
  const re = new RegExp(`\\|\\s*${nome}\\s*=([^\\n]*)`, 'i')
  const m = texto.match(re)
  return m ? cortarProximoCampo(m[1]) : ''
}

// Trecho de uma seção "== Título ==" até a próxima seção do mesmo nível ou maior
function secao(texto, titulos, nivel = 2) {
  const linhas = texto.split('\n')
  const marca = '='.repeat(nivel)
  const alvo = titulos.map(normalizarNome)
  let inicio = -1
  for (let i = 0; i < linhas.length; i++) {
    const m = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/)
    if (!m) continue
    if (inicio === -1) {
      if (m[1] === marca && alvo.includes(normalizarNome(m[2]))) inicio = i + 1
    } else if (m[1].length <= nivel) {
      return linhas.slice(inicio, i).join('\n')
    }
  }
  return inicio === -1 ? '' : linhas.slice(inicio).join('\n')
}

// Separa atributos e conteúdo de uma célula: rowspan="2" colspan="2" | conteúdo
function lerCelula(celula) {
  let profundidade = 0
  for (let i = 0; i < celula.length; i++) {
    const par = celula.slice(i, i + 2)
    if (par === '[[' || par === '{{') { profundidade++; i++; continue }
    if (par === ']]' || par === '}}') { profundidade--; i++; continue }
    if (celula[i] === '|' && profundidade === 0) {
      const antes = celula.slice(0, i)
      if (/=/.test(antes) && !/\[\[/.test(antes)) {
        const rs = antes.match(/rowspan\s*=\s*"?(\d+)/i)
        const cs = antes.match(/colspan\s*=\s*"?(\d+)/i)
        return { conteudo: celula.slice(i + 1), rowspan: rs ? Number(rs[1]) : 1, colspan: cs ? Number(cs[1]) : 1 }
      }
      break
    }
  }
  return { conteudo: celula, rowspan: 1, colspan: 1 }
}

/*
 * Lê uma tabela {| ... |} e devolve uma grade "achatada":
 *   colunas: para cada coluna, os rótulos dos cabeçalhos empilhados
 *            (ex.: ['Dubladores', 'Studio Gabia (2004)'])
 *   linhas:  cada linha completa, já com as células esticadas (rowspan/colspan) copiadas.
 *            Linhas-separadoras no meio da tabela ("Personagens Principais",
 *            "Primeira Temporada") vêm como { separador: 'texto' }.
 */
function lerTabela(corpo) {
  const pendentes = [] // por coluna: { conteudo, cabecalho, restantes }
  const gradeCabecalho = []
  const linhas = []
  let corpoComecou = false

  // O primeiro bloco começa na linha "{|" (atributos da tabela) e pode já trazer
  // o cabeçalho, quando a página não põe "|-" antes da primeira linha.
  for (const bloco of corpo.split(/\n\|-[^\n]*/)) {
    const celulas = []
    for (const linha of bloco.split('\n')) {
      if (linha.trimStart().startsWith('{|')) continue
      if (linha.startsWith('!')) {
        linha.slice(1).split('!!').forEach((c) => celulas.push({ ...lerCelula(c), cabecalho: true }))
      } else if (linha.startsWith('|') && !linha.startsWith('|}')) {
        linha.slice(1).split('||').forEach((c) => celulas.push({ ...lerCelula(c), cabecalho: false }))
      } else if (celulas.length && linha.trim()) {
        celulas[celulas.length - 1].conteudo += `\n${linha}` // célula que continua na linha seguinte
      }
    }
    if (!celulas.length) continue

    const soCabecalho = celulas.every((c) => c.cabecalho)
    // Linha separadora: cabeçalho depois que o corpo começou, ou uma única célula
    // larga ("! colspan=5 | Personagens Principais") mesmo antes do corpo
    const comTexto = celulas.filter((c) => limparMarcacao(c.conteudo))
    const faixa = comTexto.length === 1 && comTexto[0].colspan >= 3
    if (soCabecalho && (corpoComecou || (faixa && gradeCabecalho.length))) {
      linhas.push({ separador: celulas.map((c) => limparMarcacao(c.conteudo)).filter(Boolean).join(' ') })
      continue
    }

    const completa = []
    let coluna = 0
    const pularEsticadas = () => {
      while (pendentes[coluna]?.restantes > 0) {
        completa[coluna] = pendentes[coluna].conteudo
        pendentes[coluna].restantes--
        coluna++
      }
    }
    for (const celula of celulas) {
      pularEsticadas()
      for (let k = 0; k < celula.colspan; k++) {
        completa[coluna] = celula.conteudo
        if (celula.rowspan > 1) pendentes[coluna] = { conteudo: celula.conteudo, restantes: celula.rowspan - 1 }
        coluna++
      }
    }
    pularEsticadas()

    if (soCabecalho) gradeCabecalho.push(completa.map((c) => limparMarcacao(c || '')))
    else {
      corpoComecou = true
      linhas.push(completa)
    }
  }

  const total = Math.max(0, ...gradeCabecalho.map((l) => l.length), ...linhas.map((l) => l.length || 0))
  const colunas = Array.from({ length: total }, (_, i) => {
    const rotulos = []
    for (const linha of gradeCabecalho) {
      const r = (linha[i] || '').replace(/\n/g, ' ').trim()
      if (r && rotulos[rotulos.length - 1] !== r) rotulos.push(r) // rowspan repete o mesmo rótulo
    }
    return rotulos
  })
  return { colunas, linhas }
}

/* Todas as tabelas de um trecho, cada uma com o subtítulo (=== ... ===) que vem antes dela */
function lerTabelas(trecho) {
  const tabelas = []
  let titulo = ''
  const linhas = trecho.split('\n')
  for (let i = 0; i < linhas.length; i++) {
    const cab = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/)
    if (cab) { titulo = limparMarcacao(cab[2]); continue }
    if (!linhas[i].trim().startsWith('{|')) continue
    let fim = i + 1
    while (fim < linhas.length && !linhas[fim].startsWith('|}')) fim++
    tabelas.push({ titulo, ...lerTabela(linhas.slice(i, fim).join('\n')) })
    i = fim
  }
  return tabelas
}

const ehImagem = (celula) => /\[\[(Arquivo|File|Imagem|Image):|\{\{\s*Arquivo/i.test(celula)
const semValor = (v) => !v || /^[?\-–—]+$/.test(v.trim())

// "Fulano <br> Beltrano" ou "Fulano / Beltrano" -> nomes separados, sem anotações
/*
 * Nomes de uma célula, cada um com a sua anotação:
 *   "[[Sérgio Moreno]]<br><small>(Versão Estendida)</small>" -> { nome: 'Sérgio Moreno', observacao: 'Versão Estendida' }
 * As anotações viram marcadores antes de separar os nomes, para que um ";" ou ","
 * dentro delas ("criança; ep. 18") não quebre a separação.
 * Anotação de temporada fica de fora: as temporadas já são lidas à parte.
 */
function separarNomesComNota(valor) {
  const notas = []
  const guardar = (texto) => {
    notas.push(limparMarcacao(texto).replace(/\s+/g, ' ').replace(/^\(|\)$/g, '').trim())
    return ` ⟦${notas.length - 1}⟧`
  }
  const texto = limparMarcacao(
    String(valor || '').replace(/(?:<br\s*\/?>\s*)?<small>([\s\S]*?)<\/small>/gi, (_, nota) => guardar(nota)),
  ).replace(/\(([^)]*)\)/g, (_, nota) => guardar(nota))

  return texto
    .split(/\n| \/ |;|,/)
    .map((trecho) => {
      const observacao = [...trecho.matchAll(/⟦(\d+)⟧/g)]
        .map((m) => notas[Number(m[1])])
        .filter((n) => n && !semValor(n) && !/temporad/i.test(n))
        .join('; ')
      return { nome: trecho.replace(/⟦\d+⟧/g, '').replace(/\s+/g, ' ').trim(), observacao: observacao || null }
    })
    .filter((d) => !semValor(d.nome))
}

const separarNomes = (valor) => separarNomesComNota(valor).map((d) => d.nome)

// Texto que não é nome de estúdio: "(2004)", "(???)", "(Redublagem)", "(TV)"...
// Só a cidade/estado ("RJ", "SP", "Rio de Janeiro") não é estúdio
const SO_LOCAL = /^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i
// Menos de 2 letras/números ("a", "-") não é nome de estúdio
const curtoDemais = (v) => String(v || '').normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2
const naoEhEstudio = (v) =>
  !v || semValor(v) || curtoDemais(v) || /^\?+$/.test(v) || SO_LOCAL.test(v.trim()) ||
  /dublagem|vers[aã]o|\bTV\b|cinema|dvd|vhs|streaming|original|^\d+$/i.test(v)

/*
 * Estúdio de uma coluna de dublador:
 *  - cabeçalho em dois níveis ("Dubladores" / "Studio Gabia (2004)"): o nível de baixo sem o parêntese
 *  - cabeçalho único ("Dubladores (Delart)"): o que está no parêntese
 */
function estudioDaColuna(rotulos) {
  const ultimo = rotulos[rotulos.length - 1] || ''
  if (rotulos.length > 1) {
    const nome = ultimo.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
    return naoEhEstudio(nome) ? null : nome
  }
  const m = ultimo.match(/\(([^)]+)\)/)
  return m && !naoEhEstudio(m[1].trim()) ? m[1].trim() : null
}

/* Título original e ano do infobox — usados para conferir se a página é da obra certa */
export function lerInfoboxObra(texto) {
  const wiki = String(texto || '')
  const tituloOriginal = limparMarcacao(campoInfobox(wiki, 't[íi]tulo_original')).split('\n')[0].trim() || null
  const anoBruto = limparMarcacao(campoInfobox(wiki, 'ano'))
  const ano = (anoBruto.match(/\b(18|19|20)\d{2}\b/) || [])[0] || null
  return { tituloOriginal, ano }
}

/*
 * Campos do infobox da obra como pares { chave, valor }. Na wiki vários campos vêm
 * na MESMA linha ("|estúdio_de_dublagem_1=[[Megassom]]|direção_de_dublagem_1=…"), então
 * o bloco é dividido em "|" só fora de [[…]] e {{…}}.
 */
function camposDoInfobox(wiki) {
  const inicio = wiki.search(/\{\{\s*Infobox/i)
  if (inicio < 0) return []
  // fim do infobox: o "}}" que fecha o "{{" inicial
  let nivel = 0
  let fim = wiki.length
  for (let i = inicio; i < wiki.length - 1; i++) {
    if (wiki[i] === '{' && wiki[i + 1] === '{') { nivel++; i++ } else if (wiki[i] === '}' && wiki[i + 1] === '}') {
      nivel--
      i++
      if (nivel === 0) { fim = i - 1; break }
    }
  }
  const corpo = wiki.slice(inicio + 2, fim)
  const partes = []
  let atual = ''
  let colchetes = 0
  let chaves = 0
  for (let i = 0; i < corpo.length; i++) {
    const par = corpo.slice(i, i + 2)
    if (par === '[[') { colchetes++; atual += par; i++; continue }
    if (par === ']]') { colchetes = Math.max(0, colchetes - 1); atual += par; i++; continue }
    if (par === '{{') { chaves++; atual += par; i++; continue }
    if (par === '}}') { chaves = Math.max(0, chaves - 1); atual += par; i++; continue }
    if (corpo[i] === '|' && !colchetes && !chaves) { partes.push(atual); atual = ''; continue }
    atual += corpo[i]
  }
  partes.push(atual)
  return partes.slice(1) // a primeira parte é o nome do modelo
    .map((p) => {
      const igual = p.indexOf('=')
      if (igual < 0) return null
      return { chave: p.slice(0, igual).trim(), valor: p.slice(igual + 1).trim() }
    })
    .filter(Boolean)
}

/*
 * Ficha da dublagem no infobox da obra: uma versão por dublagem numerada
 * ("estúdio_de_dublagem_1", "direção_de_dublagem_2", "tradução 3"…). O ano de cada
 * uma sai de "data_de_gravação" ("1995 (Megassom) · 1998 (Double Sound)…").
 *   { versoes: [{ numero, estudio, ano, direcao, traducao }], midia }
 */
export function lerFichaDublagem(texto) {
  const wiki = String(texto || '')
  const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\s]+/g, ' ').trim()
  const versoes = new Map()
  let midia = null
  let gravacao = ''
  for (const { chave, valor } of camposDoInfobox(wiki)) {
    const c = sem(chave)
    const v = limparMarcacao(String(valor).replace(/<(br|hr)\s*\/?>/gi, ' / ')).replace(/\s*\n\s*/g, ' / ').replace(/(\s*\/\s*)+/g, ' / ').replace(/^\s*\/\s*|\s*\/\s*$/g, '').trim()
    if (!v || semValor(v)) continue
    if (/^data de gravacao/.test(c)) { gravacao = valor; continue }
    if (/^(midia|exibicao)/.test(c)) { midia = midia || v; continue }
    let campo = null
    if (/^estudio de dublagem/.test(c)) campo = 'estudio'
    else if (/^(direcao|diretor) de dublagem/.test(c)) campo = 'direcao'
    else if (/^(traducao|tradutor)/.test(c)) campo = 'traducao'
    if (!campo) continue // direção musical, locutor, placas… ficam de fora
    const numero = Number((c.match(/(\d+)\s*$/) || [])[1] || 1)
    const versao = versoes.get(numero) || { numero }
    versao[campo] = versao[campo] || v
    versoes.set(numero, versao)
  }
  // anos por estúdio: "1995 <small>(Megassom)</small><br>1998 <small>(Double Sound)</small>"
  if (gravacao) {
    for (const trecho of gravacao.split(/<br\s*\/?>|\n/i)) {
      const ano = (trecho.match(/\b(19|20)\d{2}\b/) || [])[0]
      const nome = normalizarNome(limparMarcacao((trecho.match(/\(([^)]+)\)/) || [])[1] || ''))
      if (!ano) continue
      const alvo = [...versoes.values()].find((x) => nome && normalizarNome(x.estudio) === nome)
        || (versoes.size === 1 ? [...versoes.values()][0] : null)
      if (alvo && !alvo.ano) alvo.ano = ano
    }
  }
  const lista = [...versoes.values()]
    .filter((x) => x.estudio || x.direcao || x.traducao)
    .sort((a, b) => a.numero - b.numero)
    .map((x) => ({ ...x, midia: midia || undefined }))
  return { versoes: lista }
}

/* ------------------------------------------------------------------
 * Temporadas: "1ª", "3ª-4ª", "1ª, 3ª-4ª", "2ª-" (em aberto), "Primeira Temporada"
 * ------------------------------------------------------------------ */
const ORDINAIS = {
  primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5,
  sexta: 6, setima: 7, oitava: 8, nona: 9, decima: 10,
}

export function lerTemporadas(texto, totalTemporadas = 0) {
  let valor = limparMarcacao(texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[ªº°]/g, '')
  for (const [palavra, n] of Object.entries(ORDINAIS)) valor = valor.replace(new RegExp(palavra, 'g'), String(n))
  valor = valor.replace(/temporadas?|temp\.?/g, '')

  const numeros = new Set()
  for (const parte of valor.split(/,| e |;|\//)) {
    const m = parte.match(/(\d+)\s*(-)?\s*(\d+)?/)
    if (!m) continue
    const inicio = Number(m[1])
    let fim = inicio
    if (m[2]) fim = m[3] ? Number(m[3]) : Math.max(inicio, totalTemporadas || inicio) // "2ª-" = até a última
    if (inicio < 1 || fim > 200 || fim < inicio) continue
    for (let n = inicio; n <= fim; n++) numeros.add(n)
  }
  return [...numeros].sort((a, b) => a - b)
}

/*
 * Estúdios do infobox. Aceita:
 *   estúdio_de_dublagem=[[Delart]]
 *   estúdio_de_dublagem_1=[[Delart]]<br><small>(1ª-2ª Temporada)</small>
 */
function estudiosDoInfobox(wiki, totalTemporadas) {
  const lista = []
  const re = /\|\s*est[úu]dios?_de_dublagem(?:_\d+)?\s*=([^\n]*)/gi
  let m
  while ((m = re.exec(wiki))) {
    const bruto = cortarProximoCampo(m[1]) // campos colados na mesma linha
    // continua logo depois do valor: pode haver outro estúdio na mesma linha
    re.lastIndex = m.index + m[0].length - m[1].length + bruto.length
    const temporadas = /temporad/i.test(bruto) ? lerTemporadas((bruto.match(/\(([^)]*)\)/) || [])[1], totalTemporadas) : []
    // [[Delart|Delart Rio]] -> Delart: o nome da página é estável; o texto exibido varia
    const semApelido = bruto.replace(/<small>[\s\S]*?<\/small>/gi, '').replace(/\[\[([^\]|]+)\|[^\]]*\]\]/g, '[[$1]]')
    for (const bruto2 of separarNomes(semApelido)) {
      const nome = bruto2.replace(/[[\]{}]/g, '')                 // "[Master Sound", "VTI }"
        .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/, '')                      // "Álamo - SP" -> "Álamo"
        .replace(/\s+/g, ' ').trim()
      if (!naoEhEstudio(nome) && !nome.startsWith('?')) lista.push({ nome, temporadas }) // "?-SP" = desconhecido
    }
  }
  return lista
}

/* Subtítulo "Temporadas 1-5 (MGE Studios)" -> { temporadas, estudio } */
function contextoDoTitulo(titulo, totalTemporadas) {
  if (!/temporad/i.test(titulo || '')) return { temporadas: [], estudio: null }
  const estudio = (titulo.match(/\(([^)]+)\)/) || [])[1]?.trim() || null
  return {
    temporadas: lerTemporadas(titulo.replace(/\([^)]*\)/g, ''), totalTemporadas),
    estudio: estudio && !naoEhEstudio(estudio) ? estudio : null,
  }
}

/*
 * Resultado:
 *   {
 *     estudios: [nome],   // do infobox
 *     linhas: [{ personagem, original, dubladores: [{ nome, estudio, temporadas: [n] }] }],
 *     adicionais: [nome],
 *   }
 * Estúdio de cada dublador, em ordem de prioridade: cabeçalho da coluna,
 * subtítulo da tabela, estúdio do infobox para as temporadas dele (se for um só),
 * ou o estúdio único do infobox. Temporadas só existem em séries.
 */
/*
 * Formato "Migração Dublanet": páginas antigas, trazidas do fórum Dublanet, em
 * texto corrido (sem infobox nem tabela de elenco):
 *
 *   ESTÚDIO:            DIREÇÃO:            (valor na linha de baixo)
 *   Audio Corp          Angela Bonatti
 *
 *   Elenco Principal
 *   Masi Oka (Hiro Nakamura): Gustavo Nader
 *   Zachary Quinto (Gabriel Grey/ Sylar): Gutemberg Barros (2-4)
 *   Participações 1ª Temporada
 *   Colby French (Hank): Oscar Henriques (1ª voz)/ Ádel Mercadante (2ª voz)
 *   John Prosky (Diretor da escola): Isaac Schneider (1.01 e 1.02)
 *   Outras Vozes:
 *   Adel Mercadante, Angela Bonatti, … entre outros.
 *
 * Devolve o mesmo formato de interpretarWikitexto (+ `ficha`), ou null se a
 * página não estiver nesse formato.
 */
const CAMPOS_FICHA_DUBLANET = { estudio: /^est[uú]dios?$/i, midia: /^m[ií]dias?$/i, direcao: /^dire[cç][aã]o$/i, traducao: /^tradu[cç][aã]o$/i }

function lerNotaDublanet(nota) {
  const n = nota.trim()
  // "(1)", "(2-4)", "(1, 3)": temporadas
  if (/^\d+(\s*[-–]\s*\d+)?(\s*(,|e)\s*\d+(\s*[-–]\s*\d+)?)*$/.test(n)) {
    const temporadas = []
    for (const parte of n.split(/\s*(?:,|\be\b)\s*/)) {
      const [ini, fim] = parte.split(/\s*[-–]\s*/).map(Number)
      for (let t = ini; t <= (fim || ini); t += 1) temporadas.push(t)
    }
    return { temporadas }
  }
  // "(1.01)", "(1.01 e 1.02)", "(1.04, 1.05)": episódios -> temporada + observação
  const episodios = n.match(/\b\d+\.\d+\b/g)
  if (episodios && /^[\d.\s,e]+$/.test(n)) {
    const temporadas = [...new Set(episodios.map((e) => Number(e.split('.')[0])))]
    return { temporadas, observacao: `${episodios.length > 1 ? 'episódios' : 'episódio'} ${n}` }
  }
  return { observacao: n } // "1ª voz", "criança"…
}

export function interpretarFormatoDublanet(texto) {
  const linhasTexto = limparMarcacao(String(texto || '').replace(/\{\{[^}]*\}\}/g, '')).split('\n').map((l) => l.trim())
  const ficha = {}
  const porAtor = new Map()
  const adicionais = []
  let temporadasDaSecao = []
  let lendoAdicionais = false

  for (let i = 0; i < linhasTexto.length; i += 1) {
    const linha = linhasTexto[i]
    if (!linha) continue

    // ficha: "ESTÚDIO:" com o valor na linha seguinte (ou na mesma)
    const rotulo = linha.match(/^([^:]{3,20}):\s*(.*)$/)
    const campo = rotulo && Object.keys(CAMPOS_FICHA_DUBLANET).find((c) => CAMPOS_FICHA_DUBLANET[c].test(rotulo[1].trim()))
    if (campo) {
      let valor = rotulo[2]
      while (!valor && i + 1 < linhasTexto.length) valor = linhasTexto[++i]
      ficha[campo] = valor.trim()
      continue
    }

    // "Outras Vozes:" — a(s) linha(s) seguinte(s) é uma lista separada por vírgula
    if (/^outras vozes:?$/i.test(linha)) { lendoAdicionais = true; continue }

    // lista de "Outras Vozes": nomes separados por vírgula (vem antes do teste de
    // título de seção, porque também não tem ":" nem "(")
    if (lendoAdicionais && linha.includes(',')) {
      for (const nome of linha.replace(/\.?\s*entre outros\.?$/i, '').split(',')) {
        const limpo = nome.replace(/\s+/g, ' ').trim()
        if (limpo && !semValor(limpo)) adicionais.push(limpo)
      }
      continue
    }

    // títulos de seção: "Participações 1ª Temporada" fixa a temporada; os demais limpam
    if (!linha.includes(':') && !linha.includes('(')) {
      const t = linha.match(/(\d+)\s*[ªº]?\s*temporada/i)
      temporadasDaSecao = t ? [Number(t[1])] : []
      lendoAdicionais = false
      continue
    }
    lendoAdicionais = false

    // "Ator (Personagem): Dublador (notas)/ Outro (notas)"
    const m = linha.match(/^([^():]+?)\s*\((.*)\)\s*:\s*(.+)$/)
    if (!m) continue
    const original = m[1].trim()
    const personagem = m[2].replace(/\s*\/\s*/g, ' / ').trim()
    const dubladores = []
    for (const trecho of m[3].split(/\s*\/\s*/)) {
      const notas = [...trecho.matchAll(/\(([^)]*)\)/g)].map((x) => lerNotaDublanet(x[1]))
      const nome = trecho.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
      if (!nome || semValor(nome) || /^\?+$/.test(nome)) continue
      const temporadas = [...new Set(notas.flatMap((n) => n.temporadas || []))]
      const observacao = notas.map((n) => n.observacao).filter(Boolean).join('; ') || null
      dubladores.push({
        nome,
        estudio: null,
        temporadas: (temporadas.length ? temporadas : temporadasDaSecao).sort((a, b) => a - b),
        observacao,
      })
    }
    if (!original || !dubladores.length) continue

    // mesmo ator em duas seções (ex.: participações em duas temporadas): junta
    const chave = normalizarNome(original)
    const atual = porAtor.get(chave) || { personagem, original, dubladores: [] }
    for (const d of dubladores) {
      const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome))
      if (!existente) { atual.dubladores.push(d); continue }
      existente.temporadas = [...new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b)
      if (d.observacao && !(existente.observacao || '').includes(d.observacao)) {
        existente.observacao = [existente.observacao, d.observacao].filter(Boolean).join('; ')
      }
    }
    porAtor.set(chave, atual)
  }

  if (!porAtor.size) return null
  const estudios = ficha.estudio ? separarNomes(ficha.estudio).filter((e) => !naoEhEstudio(e)) : []
  // um estúdio só: vale para todo o elenco
  if (estudios.length === 1) for (const ator of porAtor.values()) for (const d of ator.dubladores) d.estudio = estudios[0]
  return { estudios, linhas: [...porAtor.values()], adicionais, ficha }
}

export function interpretarWikitexto(texto, { totalTemporadas = 0 } = {}) {
  const wiki = String(texto || '')
  const estudiosInfobox = estudiosDoInfobox(wiki, totalTemporadas)

  // estúdio de um conjunto de temporadas pelo infobox (só quando todas caem no mesmo)
  const estudioPorTemporadas = (temporadas) => {
    if (estudiosInfobox.length === 1) return estudiosInfobox[0].nome
    if (!temporadas.length) return null
    const nomes = new Set(temporadas.map((t) => estudiosInfobox.find((e) => e.temporadas.includes(t))?.nome || null))
    return nomes.size === 1 ? [...nomes][0] : null
  }

  // Mesmo estúdio escrito de jeitos diferentes ("Vox Mundi" x "VSI Vox Mundi"):
  // usa o nome do infobox quando um contém o outro
  const canonico = (nome) => {
    if (!nome) return nome
    const n = normalizarNome(nome)
    const achado = estudiosInfobox.find((e) => {
      const m = normalizarNome(e.nome)
      return m === n || m.includes(n) || n.includes(m)
    })
    return achado?.nome || nome
  }

  const trechoElenco = secao(wiki, ['Elenco', 'Elenco de dublagem', 'Dublagem'])
  const porAtor = new Map()

  for (const tabela of lerTabelas(trechoElenco)) {
    const { colunas, linhas } = tabela
    const contexto = contextoDoTitulo(tabela.titulo, totalTemporadas)
    const temCabecalho = colunas.some((r) => r.length)

    // Colunas pelos cabeçalhos (a coluna de imagens entra na contagem)
    const norm = colunas.map((r) => normalizarNome(r.join(' ')))
    const temImagem = norm.length && norm[0].startsWith('imag')
    const base = temImagem ? 1 : 0
    let iPersonagem = norm.findIndex((c) => c.includes('personage'))
    // "Intérpretes Originais", "Atores", "Seiyūs" (animes), "Vozes Originais"...
    let iOriginal = norm.findIndex((c) => ['original', 'interprete', 'ator', 'seiyu', 'atriz'].some((p) => c.includes(p)))
    const iTemporadas = norm.findIndex((c) => c.includes('temporad'))
    if (iPersonagem < 0) iPersonagem = base
    if (iOriginal < 0) iOriginal = base + 1
    let colunasDublador = norm
      .map((c, i) => (i !== iPersonagem && i !== iOriginal && /dublad|dublag|\bvoz|vozes/.test(c) ? i : -1))
      .filter((i) => i >= 0)
    if (!colunasDublador.length) colunasDublador = [base + 2]

    let temporadasDoBloco = contexto.temporadas // "Primeira Temporada" no meio da tabela muda isso
    for (const linha of linhas) {
      if (linha.separador !== undefined) {
        if (/temporad/i.test(linha.separador)) temporadasDoBloco = lerTemporadas(linha.separador, totalTemporadas)
        continue
      }
      const celulas = temCabecalho ? linha : linha.filter((c) => !ehImagem(c || ''))
      const personagem = limparMarcacao(celulas[iPersonagem] || '').replace(/\s*\n\s*/g, ' ')
      const original = separarNomes(celulas[iOriginal] || '')[0] || ''
      const temporadasLinha = iTemporadas >= 0
        ? lerTemporadas(celulas[iTemporadas] || '', totalTemporadas)
        : []
      const temporadas = temporadasLinha.length ? temporadasLinha : temporadasDoBloco

      const dubladores = colunasDublador.flatMap((i) => {
        const estudio = canonico(estudioDaColuna(colunas[i] || []) || contexto.estudio) || estudioPorTemporadas(temporadas)
        return separarNomesComNota(celulas[i] || '').map(({ nome, observacao }) => ({ nome, estudio, temporadas: [...temporadas], observacao }))
      })
      if (!original || !dubladores.length) continue

      // Junta tudo do mesmo ator: dublador repetido soma as temporadas
      const chave = normalizarNome(original)
      const atual = porAtor.get(chave) || { personagem, original, dubladores: [] }
      for (const d of dubladores) {
        const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome))
        if (!existente) { atual.dubladores.push(d); continue }
        existente.temporadas = [...new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b)
        if (!existente.estudio) existente.estudio = d.estudio
        if (d.observacao && !(existente.observacao || '').includes(d.observacao)) {
          existente.observacao = [existente.observacao, d.observacao].filter(Boolean).join('; ')
        }
      }
      porAtor.set(chave, atual)
    }
  }

  // temporadas mudaram depois da junção: recalcula o estúdio de quem ficou sem
  for (const ator of porAtor.values()) {
    for (const d of ator.dubladores) {
      if (!d.estudio) d.estudio = estudioPorTemporadas(d.temporadas)
    }
  }

  const trechoAdicionais = secao(wiki, ['Vozes Adicionais', 'Vozes adicionais'], 3)
  const adicionais = trechoAdicionais
    .split('\n')
    .filter((l) => /^\s*\*/.test(l))
    .map((l) => limparMarcacao(l.replace(/^\s*\*+/, '')))
    .filter((n) => !semValor(n))

  const estudios = [...new Set(estudiosInfobox.map((e) => e.nome))]
  // sem tabela de elenco: tenta o formato em texto corrido da migração do Dublanet
  if (!porAtor.size) {
    const dublanet = interpretarFormatoDublanet(wiki)
    if (dublanet) return dublanet
  }
  return { estudios, linhas: [...porAtor.values()], adicionais }
}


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
    if (/^(==|\{\{|\{\||\[\[(Arquivo|File|Categoria):)/i.test(l)) {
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
 * Lê a página de um dublador. Devolve só o que encontrou:
 *   { nome, arquivoFoto, nascimento, localNascimento, falecimento, situacao, biografia }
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

/* ------------------------------------------------------------------
 * Texto simples colado (fichas de dublagem fora da wiki), ex.:
 *   ESTÚDIO: Herbert Richers (1ª-7ª temporada)/ Cinevideo (8ª-10ª temporada)
 *   DIREÇÃO: Fernanda Baronne
 *   4ª Temporada                      ← cabeçalho: vale para as linhas abaixo
 *   Ator (Personagem): Dublador (1ª voz; 1ª-5ª temporada) / Outro (2ª voz; 6.01 a 6.29)
 * Separadores (/ ; ,) só contam fora dos parênteses. O que está entre parênteses vira
 * observação, e dele saem as temporadas ("1ª-5ª temporada", "6.01 a 6.29" → 6, "9ª e 10ª").
 * Mesmo formato de saída de interpretarWikitexto.
 * ------------------------------------------------------------------ */
const CAMPOS_FICHA = /^(est[uú]dios?|m[ií]dia|dire[cç][aã]o|tradu[cç][aã]o|adapta[cç][aã]o|produ[cç][aã]o|t[eé]cnico|mixagem|cliente|distribui[cç][aã]o|ano|vers[aã]o|loca?u[cç][aã]o|locutor|letreiros.*|t[ií]tulos? dados?.*|outras vozes|vozes adicionais)$/i

export const pareceWikitexto = (texto) => /\{\{|\{\||^\s*\|-|\[\[/m.test(String(texto || ''))

// divide por / ; , e " e " só fora de parênteses
function separarForaDeParenteses(texto) {
  const partes = []
  let atual = ''
  let nivel = 0
  const t = String(texto)
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (c === '(') nivel++
    if (c === ')') nivel = Math.max(0, nivel - 1)
    const ehE = nivel === 0 && t.slice(i, i + 3) === ' e ' && i > 0
    if (nivel === 0 && (c === '/' || c === ';' || c === ',' || ehE)) {
      partes.push(atual)
      atual = ''
      if (ehE) i += 2
      continue
    }
    atual += c
  }
  partes.push(atual)
  return partes.map((p) => p.trim()).filter(Boolean)
}

// temporadas citadas num trecho: intervalos "1ª-5ª", soltas "9ª e 10ª", episódios "6.01"
function temporadasDoTexto(texto) {
  const t = String(texto || '')
  const saida = new Set()
  if (/temporada/i.test(t)) {
    for (const m of t.matchAll(/(\d{1,2})\s*[ªa]?\s*(?:-|a|até)\s*(\d{1,2})\s*[ªa]/gi)) {
      const [ini, fim] = [Number(m[1]), Number(m[2])]
      if (ini && fim >= ini && fim - ini < 40) for (let n = ini; n <= fim; n++) saida.add(n)
    }
    for (const m of t.matchAll(/(\d{1,2})\s*ª/g)) {
      // ignora "1ª voz", "2ª voz"
      const depois = t.slice(m.index + m[0].length, m.index + m[0].length + 5)
      if (!/^\s*voz/i.test(depois)) saida.add(Number(m[1]))
    }
  }
  // de um episódio até uma temporada: "6.30 a 10ª temporada"
  for (const m of t.matchAll(/\b(\d{1,2})\.\d{2}\s*(?:-|a|até)\s*(\d{1,2})\s*ª/gi)) {
    const [ini, fim] = [Number(m[1]), Number(m[2])]
    if (ini && fim >= ini && fim - ini < 40) for (let n = ini; n <= fim; n++) saida.add(n)
  }
  for (const m of t.matchAll(/\b(\d{1,2})\.\d{2}\b/g)) saida.add(Number(m[1])) // episódios 6.01
  return [...saida].filter((n) => n > 0).sort((a, b) => a - b)
}

// "Ator: Dublador" com o último ":" fora de parênteses (aceita prefixos como "Imagem de arquivo: Ator: Dublador")
function dividirLinha(linha) {
  const pontos = []
  let nivel = 0
  for (let i = 0; i < linha.length; i++) {
    if (linha[i] === '(') nivel++
    else if (linha[i] === ')') nivel = Math.max(0, nivel - 1)
    else if (linha[i] === ':' && nivel === 0) pontos.push(i)
  }
  if (!pontos.length) return null
  const ultimo = pontos[pontos.length - 1]
  const inicio = pontos.length > 1 ? pontos[pontos.length - 2] + 1 : 0
  return [linha.slice(inicio, ultimo).trim(), linha.slice(ultimo + 1).trim(), pontos.length > 1 ? linha.slice(0, pontos[0]).trim() : null]
}

const semNome = (nome) => !nome || /^\?+$/.test(nome) || /^n[aã]o credit/i.test(nome)

export function interpretarTextoSimples(texto) {
  const estudios = [] // { nome, temporadas }
  const ficha = { direcao: null, traducao: null, midia: null } // campos da ficha (não viram dublador)
  const porAtor = new Map()
  let campoAberto = null   // cabeçalho "ESTÚDIO:" cujo valor vem na próxima linha
  let temporadaSecao = null // "4ª Temporada"

  const guardarFicha = (campo, valor) => {
    const v = String(valor || '').replace(/\*+/g, '').trim().slice(0, 300)
    if (!v) return
    if (/^dire[cç][aã]o/i.test(campo)) ficha.direcao = ficha.direcao || v
    else if (/^(tradu[cç][aã]o|adapta[cç][aã]o)/i.test(campo)) ficha.traducao = ficha.traducao || v
    else if (/^m[ií]dia/i.test(campo)) ficha.midia = ficha.midia || v
  }
  const lerEstudios = (valor) => {
    for (const parte of separarForaDeParenteses(valor)) {
      const nome = parte.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\*+/g, '').trim()
      if (nome) estudios.push({ nome, temporadas: temporadasDoTexto(parte) })
    }
  }

  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const linha = bruta.replace(/\s+/g, ' ').trim()
    if (!linha || /^[.\-–—*]+$/.test(linha)) continue

    const secao = linha.match(/^(\d{1,2})\s*ª\s*temporada$/i)
    if (secao) { temporadaSecao = Number(secao[1]); campoAberto = null; continue }

    const m = dividirLinha(linha)
    if (!m) {
      if (campoAberto && /^est[uú]dio/i.test(campoAberto)) lerEstudios(linha)
      else if (campoAberto) guardarFicha(campoAberto, linha)
      campoAberto = null
      continue
    }
    const [esquerda, direita, prefixo] = m
    if (CAMPOS_FICHA.test((prefixo || esquerda).trim())) {
      if (direita) {
        if (/^est[uú]dio/i.test(esquerda)) lerEstudios(direita)
        else guardarFicha(esquerda, direita)
        campoAberto = null
      } else campoAberto = esquerda
      continue
    }
    campoAberto = null
    if (!direita) continue // subtítulo de grupo ("Participações:", "Elenco Principal:")

    // "Ator (Personagem)" ou só "Ator"
    const ap = esquerda.match(/^(.+?)\s*\((.+)\)\s*$/)
    const original = (ap ? ap[1] : esquerda).trim()
    const personagem = ap ? ap[2].trim() : null
    if (semNome(original)) continue

    const chave = normalizarNome(original)
    const atual = porAtor.get(chave) || { personagem, original, dubladores: [] }
    for (const parte of separarForaDeParenteses(direita)) {
      const obs = (parte.match(/\((.*)\)/) || [])[1]?.trim() || null
      const nome = parte.replace(/\s*\(.*$/, '').replace(/\?+$/, '').trim()
      if (semNome(nome) || nome.length < 2) continue
      let temporadas = temporadasDoTexto(obs)
      if (!temporadas.length && temporadaSecao) temporadas = [temporadaSecao]
      const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(nome))
      if (existente) {
        existente.temporadas = [...new Set([...existente.temporadas, ...temporadas])].sort((a, b) => a - b)
        if (obs) existente.observacao = [existente.observacao, obs].filter(Boolean).join(' / ').slice(0, 300)
      } else {
        atual.dubladores.push({ nome, estudio: null, temporadas, observacao: obs })
      }
    }
    if (atual.dubladores.length) porAtor.set(chave, atual)
  }

  // estúdio de cada dublador pelas temporadas, quando todas caem no mesmo estúdio
  if (estudios.length > 1) {
    for (const linha of porAtor.values()) {
      for (const d of linha.dubladores) {
        if (!d.temporadas.length) continue
        const porEstudio = new Map()
        for (const t of d.temporadas) {
          const nome = estudios.find((e) => e.temporadas.includes(t))?.nome
          if (!nome) continue
          if (!porEstudio.has(nome)) porEstudio.set(nome, [])
          porEstudio.get(nome).push(t)
        }
        if (!porEstudio.size) continue
        d.estudio = [...porEstudio.keys()][0]
        // atravessa mais de um estúdio: guarda cada um com as suas temporadas
        if (porEstudio.size > 1) d.estudios = [...porEstudio].map(([nome, temporadas]) => ({ nome, temporadas }))
      }
    }
  }
  return { estudios: [...new Set(estudios.map((e) => e.nome))], linhas: [...porAtor.values()], adicionais: [], ficha }
}
