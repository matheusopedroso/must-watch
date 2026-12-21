/*
 Ficha de dublagem colada como texto simples (fora da wiki).
*/
import { normalizarNome } from './marcacao.js'
import { ehCreditoTecnico, ehNaoCreditado, naoEhNomeDePessoa, semMarcacaoDeForum } from '../../utils/nomeDePessoa.js'
import { notasDasVozes, vozesDasOutrasVozes } from '../../utils/outrasVozes.js'

/* ------------------------------------------------------------------
 * Texto simples colado (fichas de dublagem fora da wiki), ex.:
 *   ESTÚDIO: Herbert Richers (1ª-7ª temporada)/ Cinevideo (8ª-10ª temporada)
 *   DIREÇÃO: Fernanda Baronne
 *   4ª Temporada                      ← cabeçalho: vale para as linhas abaixo
 *   Ator (Personagem): Dublador (1ª voz; 1ª-5ª temporada) / Outro (2ª voz; 6.01 a 6.29)
 *   Personagem (Ator): Dublador      ← a ordem não importa: a importação tenta as duas
 *   Ator – Personagem: Dublador      ← traço com espaço dos dois lados separa os dois (idem)
 *   • Phol: Marcelo Campos           ← marcador de lista no começo sai
 * O rótulo também vem sozinho na linha, sem ":", com o valor na linha de baixo:
 *   ESTÚDIO
 *   Centauro?                         ← "?" (estúdio incerto na fonte) sai do nome
 *   MÍDIA
 *   VHS / DVD / Televisão (SBT)
 * Separadores (/ ; ,) só contam fora dos parênteses. O que está entre parênteses vira
 * observação, e dele saem as temporadas ("1ª-5ª temporada", "6.01 a 6.29" → 6, "9ª e 10ª").
 * Mesmo formato de saída de interpretarWikitexto.
 * ------------------------------------------------------------------ */
// "Direção", "Direção de dublagem", "Diretora da dublagem", "Estúdio de dublagem", "Tradutor"...
// Também as linhas de crédito da própria ficha ("Fonte: Créditos Amazon, Henrique Carlassara.",
// "Agradecimentos: …", "Pesquisa: …"): não são ator nem dublador — antes "Fonte" virava um ator
// e casava, parecido, com o personagem "Conte".
const CAMPOS_FICHA = /^(est[uú]dios?|m[ií]dias?|dire[cç][aã]o|diretora?|tradu[cç][aã]o|tradutora?|adapta[cç][aã]o|produ[cç][aã]o|t[eé]cnico|mixagem|cliente|distribui[cç][aã]o|ano|vers[aã]o|loca?u[cç][aã]o|locutor|letreiros.*|t[ií]tulos? dados?.*|outras vozes|vozes adicionais|fontes?|cr[eé]ditos?|refer[eê]ncias?|agradecimentos?|colabora[cç][aã]o|colaboradores|pesquisa|revis[aã]o|informa[cç][oõ]es|obs(erva[cç][aã]o|erva[cç][oõ]es|\.)?|notas?)(\s+(de|da|do)\s+dublagem)?$/i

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

// sem nome de gente: "?", "não creditado", "05", "1.01", "A identificar" (utils/nomeDePessoa.js)
const semNome = (nome) => !nome || /^\?+$/.test(nome) || /^n[aã]o credit/i.test(nome) || naoEhNomeDePessoa(nome)

export function interpretarTextoSimples(texto) {
  const estudios = [] // { nome, temporadas }
  const ficha = { direcao: null, traducao: null, midia: null } // campos da ficha (não viram dublador)
  const porAtor = new Map()
  let campoAberto = null   // cabeçalho "ESTÚDIO:" cujo valor vem na próxima linha
  let temporadaSecao = null // "4ª Temporada"

  const adicionais = [] // "Outras vozes:" — vozes sem personagem (utils/vozesAdicionais.js)
  const guardarFicha = (campo, valor) => {
    if (/^(outras vozes|vozes adicionais)/i.test(campo)) { adicionais.push(valor); return }
    const v = String(valor || '').replace(/\*+/g, '').trim().slice(0, 300)
    if (!v) return
    if (/^(dire[cç][aã]o|diretora?)\b/i.test(campo)) ficha.direcao = ficha.direcao || v
    else if (/^(tradu[cç][aã]o|tradutora?|adapta[cç][aã]o)\b/i.test(campo)) ficha.traducao = ficha.traducao || v
    else if (/^m[ií]dia/i.test(campo)) ficha.midia = ficha.midia || v
  }
  const lerEstudios = (valor) => {
    for (const parte of separarForaDeParenteses(valor)) {
      const nome = parte.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\*+/g, '').trim()
      const limpo = nome.replace(/\s*\?+$/, '').trim() // "Centauro?": a fonte não tem certeza, o nome é o mesmo
      if (limpo) estudios.push({ nome: limpo, temporadas: temporadasDoTexto(parte) })
    }
  }

  for (const bruta of String(texto || '').split(/\r?\n/)) {
    // "• Phol: …", "- Phol: …", "* Phol: …": o marcador de lista não é nome
    // "[b]Fulano[/b]" (marcação de fórum) sai antes; "*Ator: …" (sem espaço) também é marcador de lista
    const linha = semMarcacaoDeForum(bruta).replace(/\s+/g, ' ').trim().replace(/^(?:[•·▪◦*#]+\s*|[-–—]\s+)/, '')
    if (!linha || /^[.\-–—*]+$/.test(linha)) continue

    const secao = linha.match(/^(\d{1,2})\s*ª\s*temporada$/i)
    if (secao) { temporadaSecao = Number(secao[1]); campoAberto = null; continue }

    // rótulo sozinho na linha ("ESTÚDIO", "MÍDIA"): o valor vem na linha de baixo
    if (!linha.includes(':') && CAMPOS_FICHA.test(linha)) { campoAberto = linha; continue }

    // "Yun Ji-hye (Mãe da Na Yong) Amazyles de Almeida": faltou o ":" depois do personagem (comum no DubLanet)
    const semDoisPontos = !linha.includes(':') && !campoAberto && linha.match(/^([^()]+\([^()]+\))\s+(\p{Lu}[^()]{2,})$/u)
    const m = dividirLinha(semDoisPontos ? `${semDoisPontos[1]}: ${semDoisPontos[2]}` : linha)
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

    // "Ator (Personagem)", "Ator – Personagem" (ou na ordem contrária) ou só um nome
    const ap = esquerda.match(/^(.+?)\s*\((.+)\)\s*$/) || esquerda.match(/^([^()]+?)\s+[-–—]\s+([^()]+)$/)
    const original = (ap ? ap[1] : esquerda).trim()
    const personagemTexto = ap ? ap[2].trim() : null
    // "Placas: Marco Moreira" (quem leu os letreiros) não é papel; "(Não creditado)" fica sem o nome do personagem
    if (semNome(original) || ehCreditoTecnico(original) || (personagemTexto && ehCreditoTecnico(personagemTexto))) continue
    const personagem = personagemTexto && !ehNaoCreditado(personagemTexto) ? personagemTexto : null

    // "Jim Henshaw/ Denny Delk (Wicket)": dois atores para o mesmo personagem (um por temporada);
    // a importação procura cada um no elenco do TMDB (utils/correspondenciaWiki.js → comoCasou)
    const originais = separarForaDeParenteses(original)
    const chave = normalizarNome(original)
    const atual = porAtor.get(chave) || { personagem, original: originais[0] || original, originais, dubladores: [] }
    // o mesmo ator original em outro personagem (anime: a seiyū do Goku também faz o Gohan; ficha do
    // AniList ou do DubLanet): o dublador que entra agora leva o papel dele, como na wiki (interpretar.js)
    const outroPersonagem = personagem && atual.personagem
      && !normalizarNome(atual.personagem).includes(normalizarNome(personagem))
      && !normalizarNome(personagem).includes(normalizarNome(atual.personagem))
    if (personagem && !atual.personagem) atual.personagem = personagem
    for (const parte of separarForaDeParenteses(direita)) {
      const obs = (parte.match(/\((.*)\)/) || [])[1]?.trim() || null
      // o ponto final da frase não é do nome ("Robson Kumode."); abreviação fica ("Jr.", "Ph.D.")
      const nome = parte.replace(/\s*\(.*$/, '').replace(/\?+$/, '').trim().replace(/(\p{Ll}{3,})\.$/u, '$1')
      if (semNome(nome) || nome.length < 2) continue
      let temporadas = temporadasDoTexto(obs)
      if (!temporadas.length && temporadaSecao) temporadas = [temporadaSecao]
      const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(nome))
      if (existente) {
        existente.temporadas = [...new Set([...existente.temporadas, ...temporadas])].sort((a, b) => a - b)
        if (obs) existente.observacao = [existente.observacao, obs].filter(Boolean).join(' / ').slice(0, 300)
      } else {
        atual.dubladores.push({ nome, estudio: null, temporadas, observacao: obs, ...(outroPersonagem ? { papel: personagem } : {}) })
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
  // as vozes adicionais: os nomes limpos e a nota dos episódios à parte (utils/outrasVozes.js)
  const vozes = vozesDasOutrasVozes(adicionais.join(', '))
  return { estudios: [...new Set(estudios.map((e) => e.nome))], linhas: [...porAtor.values()], adicionais: vozes.map((v) => v.nome), notasAdicionais: notasDasVozes(vozes), ficha }
}
