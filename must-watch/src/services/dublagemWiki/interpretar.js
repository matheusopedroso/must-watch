/*
 Interpretação da página de uma obra (tabelas de elenco → linhas de dublagem).
*/
import { lerVozAdicional, notasDasVozes } from '../../utils/outrasVozes.js'
import { ehCreditoTecnico, ehNaoCreditado } from '../../utils/nomeDePessoa.js'
import { interpretarFormatoDublanet } from './dublanet.js'
import { contextoDoTitulo, estudiosDoInfobox, lerFichaDublagem, lerTemporadas } from './infobox.js'
import { ehImagem, estudioDaColuna, lerTabelas, limparMarcacao, naoEhEstudio, normalizarNome, secao, secoesQueComecam, semSecao, semValor, separarNomes, separarNomesComNota } from './marcacao.js'
import { comIds, versaoDaAnotacao, versaoDaColuna } from '@/utils/versoesDublagem'
import { estudioUnicoDaVersao } from '@/utils/estudiosDublagem'

/*
 * Resultado:
 *   {
 *     estudios: [nome],   // do infobox
 *     linhas: [{ personagem, original, originais: [nome], dubladores: [{ nome, estudio, temporadas: [n], versoes: ['v2'] }] }],
 *     porIdentificar: [{ personagem, original, originais }]  (a wiki diz "Por identificar" no dublador)
 *     adicionais: [nome], notasAdicionais: { [nome em minúsculas]: 'ep. 1-2' },
 *   }
 * Estúdio de cada dublador, em ordem de prioridade: cabeçalho da coluna,
 * subtítulo da tabela, estúdio do infobox para as temporadas dele (se for um só),
 * ou o estúdio único do infobox. Temporadas só existem em séries.
 * Versões: com mais de uma dublagem no infobox, cada coluna de dubladores vira a versão dela
 * (utils/versoesDublagem.js → versaoDaColuna); a célula esticada sobre duas colunas (colspan)
 * dá as duas versões ao mesmo dublador. Com uma coluna só, vale a anotação de cada dublador
 * ("(Redublagem)", "(Delart)" → versaoDaAnotacao), e quem não tem anotação fica na 1ª.
 */

// "[[Arquivo:Monkey D. Luffy 1 (OP).png|80px]]" → "Monkey D. Luffy 1 (OP).png"
export const arquivoDaImagem = (celula) =>
  (String(celula || '').match(/\[\[\s*(?:Arquivo|File|Imagem|Image)\s*:\s*([^|\]]+)/i)?.[1] || '').trim() || null

// célula ainda sem dublador ("''Por Confirmar''", "A confirmar", "Desconhecido")
// a célula do dublador diz que ainda não se sabe quem é ("Por identificar", "A confirmar", "?")
const CELULA_POR_IDENTIFICAR = /identific|confirmar|desconhecid|definir|encontrad|^\?+$/i
const A_CONFIRMAR = /^(?:por|a)\s+confirmar$|^desconhecid[oa]s?$|^n[aã]o\s+identificad/i

export function interpretarWikitexto(texto, { totalTemporadas = 0 } = {}) {
  const wiki = String(texto || '')
  const estudiosInfobox = estudiosDoInfobox(wiki, totalTemporadas)
  const versoesFicha = comIds(lerFichaDublagem(wiki).versoes)

  // estúdio de um conjunto de temporadas pelo infobox (só quando todas caem no mesmo)
  const estudioPorTemporadas = (temporadas) => {
    if (estudiosInfobox.length === 1) return estudiosInfobox[0].nome
    if (!temporadas.length) return null
    const nomes = new Set(temporadas.map((t) => estudiosInfobox.find((e) => e.temporadas.includes(t))?.nome || null))
    return nomes.size === 1 ? [...nomes][0] : null
  }

  /*
   * Apelidos dos estúdios do infobox, pelos links da própria página: [[Iyuno Brazil|UniDub]] diz
   * que "UniDub" é o Iyuno Brazil (o título "Elenco (UniDub)" cai na versão certa).
   */
  const apelidos = new Map()
  for (const [, pagina, texto] of wiki.matchAll(/\[\[([^\]|]+)\|([^\]]+)\]\]/g)) {
    const doInfobox = estudiosInfobox.find((e) => normalizarNome(e.nome) === normalizarNome(pagina))
    if (doInfobox) apelidos.set(normalizarNome(texto), doInfobox.nome)
  }

  // Mesmo estúdio escrito de jeitos diferentes ("Vox Mundi" x "VSI Vox Mundi"):
  // usa o nome do infobox quando um contém o outro
  const canonico = (nome) => {
    if (!nome) return nome
    const n = normalizarNome(nome)
    if (apelidos.has(n)) return apelidos.get(n)
    const achado = estudiosInfobox.find((e) => {
      const m = normalizarNome(e.nome)
      return m === n || m.includes(n) || n.includes(m)
    })
    return achado?.nome || nome
  }

  // só versão de um estúdio só ("Rio Art 7ª" → Rio Art; dividida por temporada, nenhum)
  const estudioDaVersao = (id) => {
    const nome = estudioUnicoDaVersao(versoesFicha.find((v) => v.id === id)?.estudio)
    return nome && !naoEhEstudio(nome) ? canonico(nome) : null
  }

  /*
   * Coluna sem versão: a anotação do dublador pode dizer qual é ("(Delart)", "(Redublagem)",
   * "(Versão Estendida)"). A que só dizia a versão sai da observação; o estúdio vem junto.
   * Devolve true quando achou.
   */
  const anotarVersao = (d) => {
    if (versoesFicha.length < 2 || !d.observacao) return false
    const notas = d.observacao.split('; ')
    for (const nota of notas) {
      const achada = versaoDaAnotacao(nota, versoesFicha)
      if (!achada) continue
      d.versoes = [achada.id]
      d.estudio ||= estudioDaVersao(achada.id)
      if (achada.so) d.observacao = notas.filter((n) => n !== nota).join('; ') || null
      return true
    }
    return false
  }

  // "== Elenco ==", ou o elenco dividido em seções: "== Elenco (UniDub - Série Integral) =="; sem as "Vozes
  // Adicionais" que moram dentro dela (a tabela delas, uma coluna por estúdio, não é do elenco; lidas lá embaixo)
  const trechoElenco = semSecao(secoesQueComecam(wiki, ['Elenco', 'Dublagem']), ['Vozes Adicionais'])

  /*
   * O estúdio de um título de seção/tabela com o nome entre parênteses, quando é um dos do
   * infobox (ou apelido dele): "Elenco (UniDub - Série Integral)" → Iyuno Brazil.
   */
  const estudioDoTitulo = (titulo) => {
    const dentro = (String(titulo || '').match(/\(([^)]+)\)/) || [])[1]
    if (!dentro) return null
    for (const parte of [dentro, ...dentro.split(/\s+[-–—]\s+|,\s*/)]) {
      const n = normalizarNome(parte)
      if (apelidos.has(n)) return apelidos.get(n)
      const achado = estudiosInfobox.find((e) => normalizarNome(e.nome) === n)
      if (achado) return achado.nome
    }
    return null
  }
  const porAtor = new Map()
  const semIdentificar = [] // linhas cujo dublador a wiki ainda não sabe ("Por identificar")

  for (const tabela of lerTabelas(trechoElenco)) {
    const { colunas, linhas } = tabela
    const contexto = contextoDoTitulo(tabela.titulo, totalTemporadas)
    if (!contexto.estudio) contexto.estudio = estudioDoTitulo(tabela.titulo)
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
    const registros = [] // as linhas desta tabela; juntam no fim (a regra da versão olha a tabela inteira)
    let versaoPorAnotacao = false
    for (const linha of linhas) {
      if (linha.separador !== undefined) {
        if (/temporad/i.test(linha.separador)) temporadasDoBloco = lerTemporadas(linha.separador, totalTemporadas)
        continue
      }
      const celulas = temCabecalho ? linha : linha.filter((c) => !ehImagem(c || ''))
      // a foto do personagem desta linha (coluna "Imagens"): o arquivo, resolvido em endereço na importação
      const imagemArquivo = arquivoDaImagem(linha.find((c) => ehImagem(c || '')) || '')
      const personagemCelula = limparMarcacao(celulas[iPersonagem] || '').replace(/\s*\n\s*/g, ' ')
      if (ehCreditoTecnico(personagemCelula)) continue // "Placas": quem leu os letreiros, não um papel
      const personagem = ehNaoCreditado(personagemCelula) ? '' : personagemCelula
      // todos os nomes da célula: o 1º é o principal; os outros ajudam a achar o ator no elenco
      const originais = separarNomes(celulas[iOriginal] || '')
      const original = originais[0] || ''
      const temporadasLinha = iTemporadas >= 0
        ? lerTemporadas(celulas[iTemporadas] || '', totalTemporadas)
        : []
      const temporadas = temporadasLinha.length ? temporadasLinha : temporadasDoBloco

      const dubladores = colunasDublador.flatMap((i, k) => {
        const cabecalho = (colunas[i] || []).join(' ')
        let estudio = canonico(estudioDaColuna(colunas[i] || []) || contexto.estudio) || estudioPorTemporadas(temporadas)
        const versao = versaoDaColuna({ indice: k, total: colunasDublador.length, estudio, cabecalho }, versoesFicha)
        // coluna "1ª Dublagem (1972)": o estúdio vem da versão
        if (!estudio && versao) estudio = estudioDaVersao(versao)
        return separarNomesComNota(celulas[i] || '').filter(({ nome }) => !A_CONFIRMAR.test(nome)).map(({ nome, observacao }) => {
          const d = { nome, estudio, temporadas: [...temporadas], observacao, versoes: versao ? [versao] : [], ...(imagemArquivo ? { imagemArquivo } : {}) }
          if (!versao && anotarVersao(d)) versaoPorAnotacao = true
          return d
        })
      })
      if (original && dubladores.length) registros.push({ personagem, original, originais, dubladores })
      // ninguém na célula, mas a wiki diz que falta identificar: o ator fica marcado (sem dublador ainda)
      else if (original && colunasDublador.some((i) => CELULA_POR_IDENTIFICAR.test(limparMarcacao(celulas[i] || '').trim()))) {
        semIdentificar.push({ personagem, original, originais })
      }
    }

    /*
     * Coluna única com as dublagens marcadas na anotação ("Fulano<br>Beltrano (Redublagem)"): na
     * convenção da wiki, quem não tem anotação é da primeira dublagem.
     */
    if (versaoPorAnotacao && versoesFicha.length > 1 && colunasDublador.length === 1) {
      for (const d of registros.flatMap((r) => r.dubladores)) {
        if (d.versoes.length) continue
        d.versoes = [versoesFicha[0].id]
        d.estudio ||= versoesFicha[0].estudio ? canonico(versoesFicha[0].estudio) : null
      }
    }

    for (const { personagem, original, originais, dubladores } of registros) {
      // Junta tudo do mesmo ator: dublador repetido soma as temporadas
      const chave = normalizarNome(original)
      const atual = porAtor.get(chave) || { personagem, original, originais, dubladores: [] }
      /*
       * O mesmo ator original em outro personagem (anime: a seiyū do Zoro também faz o Saldeath):
       * o dublador entra no ator com o personagem dele na anotação, para não parecer a voz do Zoro.
       */
      const outroPersonagem = personagem && atual.personagem
        && !normalizarNome(atual.personagem).includes(normalizarNome(personagem))
        && !normalizarNome(personagem).includes(normalizarNome(atual.personagem))
      for (const d of dubladores) {
        const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome))
        if (!existente) {
          // só quem entra agora: o dublador do personagem principal não ganha a anotação do outro
          // o papel dele (Saldeath), não o do ator (Zoro): utils/papelDublador.js
          if (outroPersonagem) d.papel = personagem
          atual.dubladores.push(d)
          continue
        }
        existente.temporadas = [...new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b)
        existente.versoes = [...new Set([...existente.versoes, ...d.versoes])].sort()
        if (!existente.estudio) existente.estudio = d.estudio
        if (!existente.imagemArquivo && d.imagemArquivo) existente.imagemArquivo = d.imagemArquivo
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

  // "=== Vozes Adicionais ===" (ou "====", dentro de uma seção de elenco)
  const trechoAdicionais = [3, 4, 2].map((n) => secao(wiki, ['Vozes Adicionais'], n)).find(Boolean) || ''
  // cada item: o nome limpo e a nota dos episódios à parte ("*[[Nome]] (ep. 1-2)": utils/outrasVozes.js)
  const vozesAdicionais = trechoAdicionais
    .split('\n')
    .filter((l) => /^\s*\*/.test(l))
    .map((l) => lerVozAdicional(limparMarcacao(l.replace(/^\s*\*+/, ''))))
    .filter((v) => v.nome && !semValor(v.nome))
  const adicionais = vozesAdicionais.map((v) => v.nome)
  const notasAdicionais = notasDasVozes(vozesAdicionais)

  const estudios = [...new Set(estudiosInfobox.map((e) => e.nome))]
  // sem tabela de elenco: tenta o formato em texto corrido da migração do Dublanet
  if (!porAtor.size) {
    const dublanet = interpretarFormatoDublanet(wiki)
    if (dublanet) return dublanet
  }
  // quem também tem dublador em outra linha (outra versão, outro personagem) não é "por identificar"
  const porIdentificar = semIdentificar.filter((l, i, todos) => !porAtor.has(normalizarNome(l.original))
    && todos.findIndex((x) => normalizarNome(x.original) === normalizarNome(l.original)) === i)
  return { estudios, linhas: [...porAtor.values()], adicionais, notasAdicionais, porIdentificar }
}
