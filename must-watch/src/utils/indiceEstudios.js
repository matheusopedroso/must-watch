/*
 * A lista de estúdios (tela /estudios e os seletores do admin) num documento só:
 * indices/estudios. Antes a tela lia a coleção estudios/ inteira — 1 leitura por estúdio (~250)
 * a cada aparelho por dia e a cada visita do Google (a página é aberta). Agora é 1 leitura.
 *
 *   { versao: 1, atualizadoEm, total, dados: '[["delart","Delart","https://…logo","Rio de Janeiro","1974",0,812,140], …]' }
 *   linha: [id (slug), nome, logo, localização, fundação, encerrado (1/0), títulos, vozes] — desativados ficam de fora
 *   títulos e vozes (o "N títulos" do cartão em /estudios e a ordem por mais títulos) vêm da rotina
 *   de domingo, que já monta o resumo de cada estúdio (functions/vinculos.js); as mudanças do
 *   admin e do editor no meio da semana guardam os números que já estavam. Índice antigo, sem as
 *   duas colunas, lê como 0 (a versão não muda: cliente velho ignora o que sobra).
 *
 * Quem grava: a rotina de domingo (functions/rotina.js, com a coleção que ela já lê para a cópia
 * de segurança), o admin a cada mudança de estúdio (services/firebase/estudios.js, numa
 * transação: 1 leitura + 1 gravação) e o servidor quando um editor cria um estúdio
 * (functions/editores.js). Sem o índice, o app lê a coleção como antes.
 * Só regra; vai para o servidor pelo utils/paraServidor.js. Testes em tests/indice-estudios.test.mjs.
 */
import { limparNomeEstudio, slugEstudio } from './nomeEstudio'

export const VERSAO_INDICE_ESTUDIOS = 1

const texto = (v, max) => String(v || '').trim().slice(0, max)

/* os dados de um estudios/{id} → a entrada leve da lista (ou null: sem nome válido) */
export function entradaDoEstudio(dados = {}) {
  const nome = limparNomeEstudio(dados?.nome)
  const id = slugEstudio(nome)
  if (!id) return null
  return {
    id, nome,
    desativado: dados?.desativado === true,
    logo: texto(dados?.logo, 500),
    localizacao: texto(dados?.localizacao, 160),
    fundacao: texto(dados?.fundacao, 80),
    situacao: dados?.situacao === 'encerrado' ? 'encerrado' : 'ativo',
  }
}

const numero = (v) => Math.max(0, Math.floor(Number(v) || 0))
const linha = (e) => [e.id, e.nome, e.logo || '', e.localizacao || '', e.fundacao || '', e.situacao === 'encerrado' ? 1 : 0, numero(e.obras), numero(e.vozes)]
const daLinha = ([id, nome, logo, localizacao, fundacao, encerrado, obras, vozes]) => ({
  id, nome, desativado: false, logo: logo || '', localizacao: localizacao || '', fundacao: fundacao || '',
  situacao: encerrado ? 'encerrado' : 'ativo', obras: numero(obras), vozes: numero(vozes),
})
const documento = (entradas, agora) => {
  const ordenadas = [...entradas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return { versao: VERSAO_INDICE_ESTUDIOS, atualizadoEm: agora, total: ordenadas.length, dados: JSON.stringify(ordenadas.map(linha)) }
}

/*
 * Todos os documentos de estudios/ ([{ id, dados }]) → o índice. Nomes com lixo de importação
 * viram o nome certo e duplicados pelo slug somem (o ativo ganha do desativado); desativados saem.
 * `contagens`: { [slug]: { obras, vozes } } — quantos títulos e vozes cada estúdio tem.
 */
export function montarIndiceEstudios(docs = [], agora = Date.now(), contagens = {}) {
  const porId = new Map()
  for (const d of docs) {
    const e = entradaDoEstudio(d?.dados)
    if (!e) continue
    const anterior = porId.get(e.id)
    if (!anterior || (anterior.desativado && !e.desativado)) porId.set(e.id, e)
  }
  const comNumeros = [...porId.values()].filter((e) => !e.desativado)
    .map((e) => ({ ...e, obras: numero(contagens?.[e.id]?.obras), vozes: numero(contagens?.[e.id]?.vozes) }))
  return documento(comNumeros, agora)
}

/* o documento → [entrada] (vazio se não existe ou é de outra versão) */
export function lerIndiceEstudios(doc) {
  if (!doc || Number(doc.versao) !== VERSAO_INDICE_ESTUDIOS || typeof doc.dados !== 'string') return []
  try {
    const linhas = JSON.parse(doc.dados)
    return Array.isArray(linhas) ? linhas.filter((l) => Array.isArray(l) && l[0] && l[1]).map(daLinha) : []
  } catch {
    return []
  }
}

/*
 * Uma ou mais mudanças no índice que já existe:
 *   { id, remover: true }               sai (desativado, renomeado para outro slug)
 *   { id, nome, logo?, localizacao?… }  entra ou muda (campos que faltam ficam como estavam)
 * → o documento novo
 */
export function aplicarNoIndiceEstudios(doc, mudancas = [], agora = Date.now()) {
  const porId = new Map(lerIndiceEstudios(doc).map((e) => [e.id, e]))
  for (const m of mudancas) {
    if (!m?.id) continue
    if (m.remover) { porId.delete(m.id); continue }
    const atual = porId.get(m.id) || { id: m.id, nome: '', logo: '', localizacao: '', fundacao: '', situacao: 'ativo' }
    const junto = { ...atual }
    for (const campo of ['nome', 'logo', 'localizacao', 'fundacao', 'situacao']) if (m[campo] !== undefined) junto[campo] = m[campo]
    const e = entradaDoEstudio({ ...junto, nome: junto.nome || m.id })
    // os números são da rotina de domingo: uma edição no meio da semana não os zera
    if (e) porId.set(m.id, { ...e, id: m.id, obras: numero(atual.obras), vozes: numero(atual.vozes) })
  }
  return documento([...porId.values()], agora)
}

/* os números de um índice que já existe, para montar o novo sem perdê-los: { [slug]: { obras, vozes } } */
export const contagensDoIndice = (doc) => Object.fromEntries(lerIndiceEstudios(doc).map((e) => [e.id, { obras: e.obras, vozes: e.vozes }]))
