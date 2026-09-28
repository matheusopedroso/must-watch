/*
 * Dublagem Wiki (Fandom / MediaWiki) — busca de páginas e leitura do wikitexto.
 *
 * Conteúdo da wiki sob licença CC BY-SA: sempre exibir o crédito com link
 * para a página de origem (o app grava `fonte` junto com a dublagem).
 *
 * A API do Fandom não libera CORS para o navegador, então as consultas passam
 * pela Cloud Function `dublagemWiki` (só admin). A leitura do wikitexto
 * continua aqui no app.
 */
import { obterUsuarioFirebase } from '@/services/firebase'

export const WIKI_NOME = 'Dublagem Wiki'
export const WIKI_BASE = 'https://dublagem.fandom.com/pt-br'
const FUNCTIONS_BASE_URL = 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net'

export const urlDaPagina = (titulo) =>
  `${WIKI_BASE}/wiki/${encodeURIComponent(String(titulo).replace(/ /g, '_'))}`

async function chamarFuncao(dados) {
  const usuario = await obterUsuarioFirebase()
  if (!usuario) throw new Error('Sem sessão no Firebase')
  const token = await usuario.getIdToken()
  const resposta = await fetch(`${FUNCTIONS_BASE_URL}/dublagemWiki`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data: dados }),
  })
  const corpo = await resposta.json().catch(() => null)
  if (!resposta.ok || corpo?.error) {
    throw new Error(corpo?.error?.message || `Falha ao consultar a wiki (${resposta.status})`)
  }
  return corpo?.result ?? {}
}

/* Páginas da wiki que batem com o texto (título da obra, em geral) */
export async function buscarPaginasWiki(texto) {
  const termo = String(texto || '').trim()
  if (termo.length < 2) return []
  const { paginas = [] } = await chamarFuncao({ acao: 'buscar', termo })
  return paginas.map((titulo) => ({ titulo, url: urlDaPagina(titulo) }))
}

/* Wikitexto de uma página (segue redirecionamentos) */
export async function obterWikitexto(titulo) {
  const resultado = await chamarFuncao({ acao: 'pagina', titulo })
  const tituloFinal = resultado.titulo || titulo
  return { titulo: tituloFinal, url: urlDaPagina(tituloFinal), wikitexto: String(resultado.wikitexto || '') }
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
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

export const normalizarNome = (valor) => String(valor || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Um campo do infobox: |nome=valor (até a próxima linha que começa com |)
function campoInfobox(texto, nome) {
  const re = new RegExp(`\\|\\s*${nome}\\s*=([^\\n]*)`, 'i')
  const m = texto.match(re)
  return m ? m[1] : ''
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
 * Lê a primeira tabela {| ... |} do trecho e devolve uma grade "achatada":
 *   colunas: para cada coluna, os rótulos dos cabeçalhos empilhados
 *            (ex.: ['Dubladores', 'Studio Gabia (2004)'])
 *   linhas:  cada linha completa, já com as células esticadas (rowspan/colspan) copiadas
 */
function lerTabela(trecho) {
  const inicio = trecho.indexOf('{|')
  if (inicio === -1) return { colunas: [], linhas: [] }
  const fim = trecho.indexOf('\n|}', inicio)
  const corpo = trecho.slice(inicio, fim === -1 ? undefined : fim)

  const pendentes = [] // por coluna: { conteudo, cabecalho, restantes }
  const gradeCabecalho = []
  const linhas = []

  for (const bloco of corpo.split(/\n\|-[^\n]*/).slice(1)) {
    const celulas = []
    for (const linha of bloco.split('\n')) {
      if (linha.startsWith('!')) {
        linha.slice(1).split('!!').forEach((c) => celulas.push({ ...lerCelula(c), cabecalho: true }))
      } else if (linha.startsWith('|') && !linha.startsWith('|}')) {
        linha.slice(1).split('||').forEach((c) => celulas.push({ ...lerCelula(c), cabecalho: false }))
      } else if (celulas.length && linha.trim()) {
        celulas[celulas.length - 1].conteudo += `\n${linha}` // célula que continua na linha seguinte
      }
    }
    if (!celulas.length) continue

    const completa = []   // conteúdo por coluna
    const ehCab = []      // se a célula daquela coluna é de cabeçalho
    let coluna = 0
    const pularEsticadas = () => {
      while (pendentes[coluna]?.restantes > 0) {
        completa[coluna] = pendentes[coluna].conteudo
        ehCab[coluna] = pendentes[coluna].cabecalho
        pendentes[coluna].restantes--
        coluna++
      }
    }
    for (const celula of celulas) {
      pularEsticadas()
      for (let k = 0; k < celula.colspan; k++) {
        completa[coluna] = celula.conteudo
        ehCab[coluna] = celula.cabecalho
        if (celula.rowspan > 1) {
          pendentes[coluna] = { conteudo: celula.conteudo, cabecalho: celula.cabecalho, restantes: celula.rowspan - 1 }
        }
        coluna++
      }
    }
    pularEsticadas()

    // Linha de cabeçalho = só células de cabeçalho (vindas desta linha ou esticadas de cima)
    const temCorpo = celulas.some((c) => !c.cabecalho)
    if (!temCorpo) gradeCabecalho.push(completa.map((c) => limparMarcacao(c || '')))
    else linhas.push(completa)
  }

  const total = Math.max(0, ...gradeCabecalho.map((l) => l.length), ...linhas.map((l) => l.length))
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

const ehImagem = (celula) => /\[\[(Arquivo|File|Imagem|Image):|\{\{\s*Arquivo/i.test(celula)
const semValor = (v) => !v || /^[?\-–—]+$/.test(v.trim())

// "Fulano <br> Beltrano" ou "Fulano / Beltrano" -> nomes separados, sem anotações
function separarNomes(valor) {
  return limparMarcacao(valor)
    .split(/\n| \/ |;|,(?![^(]*\))/)
    .map((n) => n.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim())
    .filter((n) => !semValor(n))
}

// Texto que não é nome de estúdio: "(2004)", "(???)", "(Redublagem)", "(TV)"...
const naoEhEstudio = (v) =>
  !v || semValor(v) || /^\?+$/.test(v) || /dublagem|vers[aã]o|\bTV\b|cinema|dvd|vhs|streaming|original|^\d+$/i.test(v)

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

/*
 * Resultado:
 *   {
 *     estudios: [nome],   // do infobox
 *     linhas: [{ personagem, original, dubladores: [{ nome, estudio }] }],
 *     adicionais: [nome],
 *   }
 * `estudio` de cada dublador vem do cabeçalho da coluna quando existe;
 * senão fica null e o app usa o estúdio do infobox (se houver só um).
 */
export function interpretarWikitexto(texto) {
  const wiki = String(texto || '')
  const estudios = separarNomes(campoInfobox(wiki, 'est[úu]dios?_de_dublagem'))

  const trechoElenco = secao(wiki, ['Elenco', 'Elenco de dublagem', 'Dublagem'])
  const { colunas, linhas } = lerTabela(trechoElenco)
  const temCabecalho = colunas.some((r) => r.length)

  // Colunas pelos cabeçalhos (a coluna de imagens entra na contagem)
  const norm = colunas.map((r) => normalizarNome(r.join(' ')))
  const temImagem = norm.length && norm[0].startsWith('imag')
  const base = temImagem ? 1 : 0
  let iPersonagem = norm.findIndex((c) => c.includes('personage'))
  let iOriginal = norm.findIndex((c) => ['original', 'interprete', 'ator'].some((p) => c.includes(p)))
  if (iPersonagem < 0) iPersonagem = base
  if (iOriginal < 0) iOriginal = base + 1
  // Pode haver mais de uma coluna de dublador (uma por versão/estúdio)
  let colunasDublador = norm
    .map((c, i) => (i !== iPersonagem && i !== iOriginal && /dublad|dublag|\bvoz|vozes/.test(c) ? i : -1))
    .filter((i) => i >= 0)
  if (!colunasDublador.length) colunasDublador = [base + 2]

  // Junta linhas do mesmo ator (dublador em linha separada ou em outra coluna)
  const porAtor = new Map()
  for (const celulasBrutas of linhas) {
    const celulas = temCabecalho ? celulasBrutas : celulasBrutas.filter((c) => !ehImagem(c || ''))
    const personagem = limparMarcacao(celulas[iPersonagem] || '').replace(/\n/g, ' / ')
    const original = separarNomes(celulas[iOriginal] || '')[0] || ''
    const dubladores = colunasDublador.flatMap((i) => {
      const estudio = estudioDaColuna(colunas[i] || [])
      return separarNomes(celulas[i] || '').map((nome) => ({ nome, estudio }))
    })
    if (!original || !dubladores.length) continue

    const chave = normalizarNome(original)
    const atual = porAtor.get(chave) || { personagem, original, dubladores: [] }
    for (const d of dubladores) {
      if (!atual.dubladores.some((x) => normalizarNome(x.nome) === normalizarNome(d.nome))) atual.dubladores.push(d)
    }
    porAtor.set(chave, atual)
  }

  const trechoAdicionais = secao(wiki, ['Vozes Adicionais', 'Vozes adicionais'], 3)
  const adicionais = trechoAdicionais
    .split('\n')
    .filter((l) => /^\s*\*/.test(l))
    .map((l) => limparMarcacao(l.replace(/^\s*\*+/, '')))
    .filter((n) => !semValor(n))

  return { estudios, linhas: [...porAtor.values()], adicionais }
}
