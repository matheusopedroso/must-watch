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
import { lerNomeAntigo, limparNomeEstudio, semLixoDeModelo, slugEstudio } from './nomeEstudio'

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
const documento = (entradas, agora, apelidos = {}, epocas = {}) => {
  const ordenadas = [...entradas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return { versao: VERSAO_INDICE_ESTUDIOS, atualizadoEm: agora, total: ordenadas.length, dados: JSON.stringify(ordenadas.map(linha)), apelidos, epocas }
}

/*
 * Épocas (30/12/2026): o período de cada nome antigo, para a aba do título sem ano da dublagem mostrar
 * "Tecnisom (hoje Delart) · 1971–1984" (utils/fichaDublagem.js → versoesParaExibir). Vem dos nomesAntigos
 * do cadastro ("Tecnisom (1971–1984)"); só os que têm período. { slugAntigo: [slugDoEstudio, '1971–1984'] }:
 * o dono vai junto para a edição de um estúdio trocar só as épocas dele.
 */
export function epocasDoEstudio(id, nomesAntigos = []) {
  const saida = {}
  for (const texto of Array.isArray(nomesAntigos) ? nomesAntigos : []) {
    const n = lerNomeAntigo(texto)
    const antigo = n?.periodo && slugEstudio(n.nome)
    if (antigo && antigo !== id) saida[antigo] = [id, n.periodo]
  }
  return saida
}
export function lerEpocasEstudios(doc) {
  const e = doc?.epocas
  if (!e || typeof e !== 'object') return {}
  return Object.fromEntries(Object.entries(e).filter(([, v]) => Array.isArray(v) && v[0] && v[1]).map(([k, v]) => [k, String(v[1])]))
}

/*
 * Apelidos (21/12/2026): estúdio que mudou de nome ou foi juntado a outro. O cadastro antigo fica desativado e
 * aponta para o atual (estudios/{antigo}.aliasDe); o índice guarda { slugAntigo: [slugAtual, 'Nome antigo'] }, a
 * importação grava o nome atual (estudioCanonico) e a página do estúdio mostra "antes: …" (nomesAntigosDe).
 */
export function lerApelidosEstudios(doc) {
  const a = doc?.apelidos
  if (!a || typeof a !== 'object') return {}
  return Object.fromEntries(Object.entries(a).filter(([, v]) => Array.isArray(v) && v[0]))
}

/* o nome atual de um estúdio (segue a corrente de apelidos; sem apelido, o próprio nome sem o lixo da wiki) */
export function estudioCanonico(nome, apelidos = {}, nomePorId = new Map()) {
  const limpo = semLixoDeModelo(nome)
  if (!limpo) return null
  let id = slugEstudio(limparNomeEstudio(limpo) || limpo)
  const vistos = new Set()
  while (apelidos[id] && !vistos.has(id) && vistos.size < 5) {
    vistos.add(id)
    id = apelidos[id][0]
  }
  return vistos.size ? (nomePorId.get(id) || limpo) : limpo
}

/* os nomes antigos de um estúdio */
export const nomesAntigosDe = (id, apelidos = {}) => Object.values(apelidos).filter(([para]) => para === id).map(([, nome]) => nome).filter(Boolean)

/*
 * Todos os documentos de estudios/ ([{ id, dados }]) → o índice. Nomes com lixo de importação
 * viram o nome certo e duplicados pelo slug somem (o ativo ganha do desativado); desativados saem.
 * `contagens`: { [slug]: { obras, vozes } } — quantos títulos e vozes cada estúdio tem.
 */
export function montarIndiceEstudios(docs = [], agora = Date.now(), contagens = {}) {
  const porId = new Map()
  const apelidos = {}
  const epocas = {}
  for (const d of docs) {
    const e = entradaDoEstudio(d?.dados)
    if (!e) continue
    if (d.dados?.desativado !== true) Object.assign(epocas, epocasDoEstudio(e.id, d.dados?.nomesAntigos))
    if (d.dados?.desativado === true && d.dados?.aliasDe) apelidos[e.id] = [String(d.dados.aliasDe), e.nome]
    const anterior = porId.get(e.id)
    if (!anterior || (anterior.desativado && !e.desativado)) porId.set(e.id, e)
  }
  const comNumeros = [...porId.values()].filter((e) => !e.desativado)
    .map((e) => ({ ...e, obras: numero(contagens?.[e.id]?.obras), vozes: numero(contagens?.[e.id]?.vozes) }))
  // apelido que virou estúdio ativo de novo deixa de ser apelido
  for (const id of Object.keys(apelidos)) if (comNumeros.some((e) => e.id === id)) delete apelidos[id]
  return documento(comNumeros, agora, apelidos, epocas)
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
  const apelidos = { ...lerApelidosEstudios(doc) }
  const epocas = Object.fromEntries(Object.entries(doc?.epocas && typeof doc.epocas === 'object' ? doc.epocas : {}).filter(([, v]) => Array.isArray(v) && v[0] && v[1]))
  // { id, nomesAntigos }: as épocas desse estúdio são trocadas pelas novas; { id, remover }: saem
  const trocarEpocas = (id, nomes) => {
    for (const [k, v] of Object.entries(epocas)) if (v[0] === id) delete epocas[k]
    Object.assign(epocas, epocasDoEstudio(id, nomes))
  }
  for (const m of mudancas) {
    if (m?.apelido?.de && m.apelido.para) { apelidos[m.apelido.de] = [String(m.apelido.para), String(m.apelido.nome || m.apelido.de)]; continue }
    if (!m?.id) continue
    if (!m.remover) delete apelidos[m.id]
    if (m.remover) { porId.delete(m.id); trocarEpocas(m.id, []); continue }
    if (m.nomesAntigos !== undefined) trocarEpocas(m.id, m.nomesAntigos)
    const atual = porId.get(m.id) || { id: m.id, nome: '', logo: '', localizacao: '', fundacao: '', situacao: 'ativo' }
    const junto = { ...atual }
    for (const campo of ['nome', 'logo', 'localizacao', 'fundacao', 'situacao']) if (m[campo] !== undefined) junto[campo] = m[campo]
    const e = entradaDoEstudio({ ...junto, nome: junto.nome || m.id })
    // os números são da rotina de domingo: uma edição no meio da semana não os zera
    if (e) porId.set(m.id, { ...e, id: m.id, obras: numero(atual.obras), vozes: numero(atual.vozes) })
  }
  return documento([...porId.values()], agora, apelidos, epocas)
}

/* os números de um índice que já existe, para montar o novo sem perdê-los: { [slug]: { obras, vozes } } */
export const contagensDoIndice = (doc) => Object.fromEntries(lerIndiceEstudios(doc).map((e) => [e.id, { obras: e.obras, vozes: e.vozes }]))
