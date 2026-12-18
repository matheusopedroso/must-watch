/*
 Leitura básica do wikitexto: limpar marcação, campos de infobox, seções,
 células e tabelas, nomes e estúdios.
*/
import { naoEhNomeDePessoa, semMarcacaoDeForum } from '../../utils/nomeDePessoa.js'
import { paraComparar, soLetrasENumeros } from '@/utils/texto'

/* ------------------------------------------------------------------
 * Leitura do wikitexto
 * ------------------------------------------------------------------ */

// Remove marcação de wiki e devolve texto simples
export function limparMarcacao(valor) {
  return semMarcacaoDeForum(valor)
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')                       // predefinições simples
    .replace(/\[\[(?:Arquivo|File|Imagem|Image):[^\]]*\]\]/gi, '')
    // categoria e link para a wiki de outra língua não são nomes ("[[Categoria:Filmes de 2011]]", "[[es:13 fantasmas]]")
    .replace(/\[\[(?:Categoria|Category|[a-z]{2}(?:-[a-z]{2,4})?):[^\]]*\]\]/g, '')
    // links colados ("[[Andrea Murucci]] [[Élida L'Astorina]]") são nomes diferentes
    .replace(/\]\]\s*\[\[/g, ']]\n[[')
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

export const normalizarNome = paraComparar

/*
 * Corta o valor de um campo onde começa o próximo campo na MESMA linha
 * ("Megassom|direção_de_dublagem_1=Fulano" -> "Megassom"). Ignora "|" dentro
 * de [[...]] e {{...}}, que faz parte do link/predefinição.
 */
export function cortarProximoCampo(valor) {
  const leitor = leitorDeCampos()
  for (let i = 0; i < valor.length; i++) {
    const r = leitor(valor, i)
    if (r === 'campo') return valor.slice(0, i)
    if (r === 'par') i++
  }
  return valor
}

/*
 * Quem lê os campos de um infobox (cortarProximoCampo, infobox.js → camposDoInfobox) anda pelo
 * texto contando [[ ]] e {{ }}: o "|" dentro deles não separa campos. Mas link com o "]]" errado
 * ("[[Scriptus Comunicações]|direção_de_dublagem=…") deixava o colchete aberto e engolia os campos
 * seguintes — o estúdio virava "Scriptus Comunicações|direção_de_dublagem=Paula Amorim". Agora:
 *   - um "|nome=" dentro de [[ ]] separa campo (link não tem "nome=", só o de arquivo: "|alt=…")
 *   - a quebra de linha fecha o link aberto (link não passa de uma linha)
 * leitor(texto, i) → 'par' ([[, ]], {{ ou }}: pule mais 1), 'campo' (o "|" que separa) ou null
 */
const INICIO_DE_CAMPO = /^\|\s*[^\s|=[\]{}<>]+\s*=/
const LINK_DE_ARQUIVO = /^\[\[\s*(?:arquivo|file|imagem|image|media|m[ií]dia)\s*:/i
export function leitorDeCampos({ qualquerBarra = false } = {}) {
  let colchetes = 0
  let chaves = 0
  let arquivo = false
  return (texto, i) => {
    const par = texto[i] + (texto[i + 1] || '')
    if (par === '[[') {
      if (!colchetes) arquivo = LINK_DE_ARQUIVO.test(texto.slice(i, i + 20))
      colchetes++
      return 'par'
    }
    if (par === ']]') { colchetes = Math.max(0, colchetes - 1); return 'par' }
    if (par === '{{') { chaves++; return 'par' }
    if (par === '}}') { chaves = Math.max(0, chaves - 1); return 'par' }
    if (texto[i] === '\n') { colchetes = 0; return null }
    if (texto[i] !== '|' || chaves) return null
    // qualquerBarra: dentro do infobox, todo "|" de fora separa (camposDoInfobox); numa linha só,
    // só o "||" e o "|nome=" (o valor pode ter "|" solto)
    if (!colchetes) return qualquerBarra || texto[i + 1] === '|' || INICIO_DE_CAMPO.test(texto.slice(i, i + 80)) ? 'campo' : null
    if (!arquivo && INICIO_DE_CAMPO.test(texto.slice(i, i + 80))) { colchetes = 0; return 'campo' }
    return null
  }
}

// Um campo do infobox: |nome=valor (até a quebra de linha ou o próximo |campo=)
export function campoInfobox(texto, nome) {
  const re = new RegExp(`\\|\\s*${nome}\\s*=([^\\n]*)`, 'i')
  const m = texto.match(re)
  return m ? cortarProximoCampo(m[1]) : ''
}

// Trecho de uma seção "== Título ==" até a próxima seção do mesmo nível ou maior
export function secao(texto, titulos, nivel = 2) {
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

/*
 * Todas as seções "== Título ==" do nível pedido cujo título começa com um dos prefixos, cada uma
 * com a própria linha de título (as tabelas dela herdam o subtítulo: lerTabelas). Para páginas com
 * o elenco dividido: "== Elenco (DPN Santos) ==" e "== Elenco (UniDub - Série Integral) ==".
 */
export function secoesQueComecam(texto, prefixos, nivel = 2) {
  const linhas = texto.split('\n')
  const alvo = prefixos.map(normalizarNome)
  const trechos = []
  let inicio = -1
  const fechar = (fim) => { if (inicio >= 0) trechos.push(linhas.slice(inicio, fim).join('\n')); inicio = -1 }
  for (let i = 0; i < linhas.length; i++) {
    const m = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/)
    if (!m || m[1].length > nivel) continue
    fechar(i)
    const titulo = normalizarNome(m[2])
    if (m[1].length === nivel && alvo.some((a) => titulo === a || titulo.startsWith(`${a} `))) inicio = i
  }
  fechar(linhas.length)
  return trechos.join('\n')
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
export function lerTabelas(trecho) {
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

export const ehImagem = (celula) => /\[\[(Arquivo|File|Imagem|Image):|\{\{\s*Arquivo/i.test(celula)
export const semValor = (v) => !v || /^[?\-–—]+$/.test(v.trim())

// "Fulano <br> Beltrano" ou "Fulano / Beltrano" -> nomes separados, sem anotações
/*
 * Nomes de uma célula, cada um com a sua anotação:
 *   "[[Sérgio Moreno]]<br><small>(Versão Estendida)</small>" -> { nome: 'Sérgio Moreno', observacao: 'Versão Estendida' }
 * As anotações viram marcadores antes de separar os nomes, para que um ";" ou ","
 * dentro delas ("criança; ep. 18") não quebre a separação.
 * Anotação de temporada fica de fora: as temporadas já são lidas à parte.
 */
/*
 * "Natali Pazete e Marcela Duarte": duas pessoas. Só separa quando os dois lados têm nome e sobrenome —
 * "Cláudio Corrêa e Castro" e "Ana Maria Nascimento e Silva" são uma pessoa só.
 */
function separarPeloE(trecho) {
  const m = String(trecho).match(/^(.+?)\s+e\s+(.+)$/)
  if (!m) return [trecho]
  const palavras = (t) => t.replace(/⟦\d+⟧/g, '').trim().split(/\s+/).filter(Boolean).length
  return palavras(m[1]) >= 2 && palavras(m[2]) >= 2 && /^\p{Lu}/u.test(m[2]) ? [m[1], m[2]] : [trecho]
}

// "Jaime Queiroz?", "Leandro Vila,", "Henrique Carlassara." — mas "Paulo Mathias Jr." fica
const semPontuacaoNoFim = (nome) => nome.replace(/[\s,;:?!]+$/, '').replace(/(\p{L}{3,})\.$/u, (m, palavra) => (/^(jr|sr|filho|neto)$/i.test(palavra) ? m : palavra))

export function separarNomesComNota(valor) {
  const notas = []
  const guardar = (texto) => {
    notas.push(limparMarcacao(texto).replace(/\s+/g, ' ').replace(/^\(|\)$/g, '').trim())
    return ` ⟦${notas.length - 1}⟧`
  }
  const texto = limparMarcacao(
    String(valor || '').replace(/(?:<br\s*\/?>\s*)?<small>([\s\S]*?)<\/small>/gi, (_, nota) => guardar(nota)),
  ).replace(/\(([^)]*)\)/g, (_, nota) => guardar(nota))

  // "Fulano / Beltrano", "Fulano/ Beltrano" e "Fulano/Beltrano": a barra separa com ou sem espaço
  // (antes só " / " separava, e "Jim Henshaw/ Denny Delk" virava um nome só, sem ator no elenco)
  return texto
    .split(/\n|\s*\/\s*|;|,/)
    .flatMap(separarPeloE)
    .map((trecho) => {
      const observacao = [...trecho.matchAll(/⟦(\d+)⟧/g)]
        .map((m) => notas[Number(m[1])])
        .filter((n) => n && !semValor(n) && !/temporad/i.test(n))
        .join('; ')
      return { nome: semPontuacaoNoFim(trecho.replace(/⟦\d+⟧/g, '').replace(/\s+/g, ' ').trim()), observacao: observacao || null }
    })
    .filter((d) => !semValor(d.nome) && !naoEhNomeDePessoa(d.nome)) // "05", "1.01", "A identificar"
}

export const separarNomes = (valor) => separarNomesComNota(valor).map((d) => d.nome)

// Texto que não é nome de estúdio: "(2004)", "(???)", "(Redublagem)", "(TV)"...
// Só a cidade/estado ("RJ", "SP", "Rio de Janeiro") não é estúdio
const SO_LOCAL = /^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i
// Menos de 2 letras/números ("a", "-") não é nome de estúdio
const curtoDemais = (v) => soLetrasENumeros(v).length < 2
export const naoEhEstudio = (v) =>
  !v || semValor(v) || curtoDemais(v) || /^\?+$/.test(v) || SO_LOCAL.test(v.trim()) ||
  /dublagem|vers[aã]o|\bTV\b|cinema|dvd|vhs|streaming|original|^\d+$/i.test(v)

/*
 * Estúdio de uma coluna de dublador:
 *  - cabeçalho em dois níveis ("Dubladores" / "Studio Gabia (2004)"): o nível de baixo sem o parêntese
 *  - cabeçalho único ("Dubladores (Delart)"): o que está no parêntese
 */
export function estudioDaColuna(rotulos) {
  const ultimo = rotulos[rotulos.length - 1] || ''
  if (rotulos.length > 1) {
    const nome = ultimo.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
    return naoEhEstudio(nome) ? null : nome
  }
  const m = ultimo.match(/\(([^)]+)\)/)
  return m && !naoEhEstudio(m[1].trim()) ? m[1].trim() : null
}

/*
 * O texto SEM uma seção (o título e o corpo, até o próximo título do mesmo nível ou maior), em qualquer nível.
 * Ex.: tirar "=== Vozes Adicionais ===" de dentro da seção de elenco: a tabela dela (uma coluna por estúdio, com
 * "====Estúdio====" e "*[[Nome]]") não é do elenco (A Primeira Noite de um Homem, 18/12/2026).
 */
export function semSecao(texto, titulos) {
  const alvo = titulos.map(normalizarNome)
  const saida = []
  let pulando = 0 // o nível do título da seção que está sendo tirada (0: nenhuma)
  for (const linha of String(texto || '').split('\n')) {
    const m = linha.match(/^(=+)\s*(.*?)\s*\1\s*$/)
    if (m && pulando && m[1].length <= pulando) pulando = 0
    if (!pulando && m && alvo.includes(normalizarNome(m[2]))) { pulando = m[1].length; continue }
    if (!pulando) saida.push(linha)
  }
  return saida.join('\n')
}
