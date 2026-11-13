/*
 * O que uma importação de dublagem grava (modal, automática ao abrir o título e em lote): a lista
 * final de cada ator (o que já estava + o que veio) e a ficha SOMADA à da obra. Só regra, sem rede:
 * services/importarDublagem.js lê a página e monta as linhas; testes em tests/importacao-soma-versao.test.mjs.
 *   linha: { ator, existentes: [...], dubladores: [...lidos], novos: [...lidos que não estavam], origem }
 */
import { mesmoPeloApelido } from '@/utils/dubladorParecido'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'
import { juntarFichas, normalizarFicha } from '@/utils/fichaDublagem'
import { trocarIdsDasVersoes, versoesDoDublador } from '@/utils/versoesDublagem'
import { juntarVozes } from '@/utils/vozesAdicionais'
import { nomeDaFicha } from '@/utils/personagemDublado'
import { papelDaObservacao, papelDe } from '@/utils/papelDublador'
import { nomesDoEstudio } from '@/utils/nomeEstudio'

/*
 * A anotação gravada prevalece; a da wiki só entra no vazio — ou quando traz o papel ("como
 * Saldeath") que a gravada não tem (importações antes disso gravavam só "Saldeath").
 */
export const observacaoJunta = (gravada, daWiki) =>
  (gravada && !(papelDaObservacao(daWiki) && !papelDaObservacao(gravada)) ? gravada : daWiki || gravada || null)

/* o ator da linha com o nome brasileiro do personagem, quando a ficha traz um diferente do TMDB
   (utils/personagemDublado.js); sem ele, o mesmo objeto */
const atorDaLinha = (l) => {
  const personagemBr = l.linha ? nomeDaFicha(l.linha, l.ator) : null
  return personagemBr ? { ...l.ator, personagemBr } : l.ator
}

// o mesmo id, o mesmo nome, ou o mesmo com apelido entre aspas ('Patrícia "Patt" Souza' × "Patt Souza")
export const mesmoDublador = (a, b) =>
  (a.id && b.id && Number(a.id) === Number(b.id)) || normalizarNome(a.nome) === normalizarNome(b.nome) || mesmoPeloApelido(a.nome, b.nome)

export const unirTemporadas = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y)

/* Lista final de um ator: mantém os existentes (completando o que falta) e soma os novos */
export function listaFinal(linha, estudioPadrao = null, { mapa = null, unica = null, versoesAtuais = [] } = {}) {
  const estudioDe = (d) => d.estudio || estudioPadrao || null
  // quem já estava sem versão marcada fica preso às versões em que aparecia antes da soma
  // (com uma versão só, ela): a obra passa a ter mais de uma e ele não pode sumir da dele
  const jaEstava = (e) => (e.versoes?.length ? e.versoes : mapa ? versoesDoDublador(e, versoesAtuais) : [])
  // com a ficha somada à gravada (entradasDaImportacao): os ids da página viram os da ficha final;
  // ficha de uma versão só = todo dublador novo está nela
  const daImportacao = (d) => {
    if (!mapa) return d.versoes || []
    const ids = trocarIdsDasVersoes(d.versoes, mapa)
    return ids.length ? ids : unica ? [unica] : []
  }
  return [
    ...linha.existentes.map((e) => {
      const d = linha.dubladores.find((x) => mesmoDublador(e, x))
      if (!d) return mapa && !e.versoes?.length ? { ...e, versoes: jaEstava(e) } : e
      // o que já foi escrito à mão prevalece; a wiki só completa o que falta
      return {
        ...e,
        estudio: e.estudio || estudioDe(d),
        estudios: e.estudios || d.estudios || null,
        temporadas: unirTemporadas(e.temporadas, d.temporadas),
        observacao: observacaoJunta(e.observacao, d.observacao),
        // o papel gravado prevalece; a wiki completa quem não tem (utils/papelDublador.js)
        papel: papelDe(e) || d.papel || null,
        // a foto do personagem (da tabela da wiki): a gravada prevalece
        imagem: e.imagem || d.imagem || null,
        // a versão marcada à mão prevalece; com a ficha somada, ganha também a da importação
        versoes: mapa
          ? [...new Set([...jaEstava(e), ...daImportacao(d)])].sort()
          : e.versoes?.length ? e.versoes : d.versoes || [],
      }
    }),
    // novos levam a origem da importação; os existentes mantêm a deles
    // (a sugestão "É Gaby Milani?" é só da prévia: não grava)
    ...linha.novos.map(({ sugestao, ...d }) => ({ ...d, estudio: estudioDe(d), temporadas: d.temporadas || [], versoes: daImportacao(d), origem: linha.origem || 'wiki' })),
  ]
}

/*
 * O que a importação grava (modal, automática e em lote): os dubladores de cada linha e a ficha
 * SOMADA à que a obra já tem (utils/fichaDublagem.js → juntarFichas). Uma ficha de uma versão só
 * sem estúdio ganha o estúdio escolhido na prévia. As vozes adicionais escolhidas na prévia (`vozes`)
 * somam às da obra (utils/vozesAdicionais.js), na versão da ficha importada.
 * → { entradas, ficha, vozesAdicionais (null = não mexe) }
 */
export function entradasDaImportacao(linhas, estudioPadrao = null, fichaImportada = null, fichaAtual = null, { vozes = [], vozesAtuais = [] } = {}) {
  const vinda = normalizarFicha(fichaImportada)
  const comEstudio = (vozes || []).map((v) => ({ ...v, estudio: v.estudio || estudioPadrao || null }))
  const somarVozes = (opcoes) => (comEstudio.length ? juntarVozes(vozesAtuais, comEstudio, opcoes) : null)
  if (!vinda.versoes.length) {
    return { entradas: linhas.map((l) => ({ ator: atorDaLinha(l), lista: listaFinal(l, estudioPadrao) })), ficha: null, vozesAdicionais: somarVozes() }
  }
  if (vinda.versoes.length === 1 && !vinda.versoes[0].estudio && estudioPadrao) vinda.versoes[0].estudio = estudioPadrao
  const versoesAtuais = normalizarFicha(fichaAtual).versoes
  const { ficha, mapa } = juntarFichas(versoesAtuais.length ? { versoes: versoesAtuais } : null, vinda)
  const unica = vinda.versoes.length === 1 ? mapa[vinda.versoes[0].id] || null : null
  const opcoes = { mapa, unica, versoesAtuais }
  return { entradas: linhas.map((l) => ({ ator: atorDaLinha(l), lista: listaFinal(l, estudioPadrao, opcoes) })), ficha, vozesAdicionais: somarVozes({ mapa, unica }) }
}

/* Estúdios que a importação vai usar (para cadastrar no seletor) */
// "Delart/Wan Marc" cadastra os dois, nunca o nome junto (utils/nomeEstudio.js → nomesDoEstudio)
export const estudiosUsados = (linhas, estudioPadrao = null) =>
  [...new Set(linhas.flatMap((l) => l.novos.flatMap((d) => (d.estudios?.length ? d.estudios.map((e) => e.nome) : [d.estudio || estudioPadrao]))).flatMap(nomesDoEstudio))]
