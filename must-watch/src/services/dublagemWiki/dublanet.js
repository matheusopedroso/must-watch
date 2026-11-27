/*
 Formato "Migração Dublanet": páginas antigas em texto corrido.
*/
import { limparMarcacao, naoEhEstudio, normalizarNome, semValor, separarNomes } from './marcacao.js'
import { ehCreditoTecnico, ehNaoCreditado, naoEhNomeDePessoa } from '../../utils/nomeDePessoa.js'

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
  // "*Ator (Personagem): …": o marcador de lista da wiki não é parte do nome
  const linhasTexto = limparMarcacao(String(texto || '').replace(/\{\{[^}]*\}\}/g, '')).split('\n').map((l) => l.trim().replace(/^[*#:]+\s*/, ''))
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
    const personagemTexto = m[2].replace(/\s*\/\s*/g, ' / ').trim()
    // "Não creditado (Velminha)": sem ator conhecido; "Placas (…)": crédito técnico — ficam de fora
    if (naoEhNomeDePessoa(original) || ehCreditoTecnico(personagemTexto)) continue
    const personagem = ehNaoCreditado(personagemTexto) ? '' : personagemTexto
    const dubladores = []
    for (const trecho of m[3].split(/\s*\/\s*/)) {
      const notas = [...trecho.matchAll(/\(([^)]*)\)/g)].map((x) => lerNotaDublanet(x[1]))
      const nome = trecho.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
      if (!nome || semValor(nome) || /^\?+$/.test(nome) || naoEhNomeDePessoa(nome)) continue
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
