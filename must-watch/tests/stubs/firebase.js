/* Stub dos módulos do Firebase (@/services/firebase/*) para os testes: sem rede, sem banco */
export async function chamarFuncaoFirebase() {
  throw new Error('Cloud Functions indisponíveis nos testes')
}
export async function carregarPessoasDesativadasFirebase() {
  return {}
}

/*
 * Histórico (stores/sincroniaHistorico.js). Padrão: como um app sem Firebase configurado — tudo
 * fica no aparelho. Um teste pode ligar um banco em memória com ligarBancoDeTeste(); `banco`
 * registra as gravações e pode falhar de propósito (banco.falhar = true).
 */
export let firebaseConfigurado = false
export const banco = {}
export function ligarBancoDeTeste({ uid = 'u1', historico = [], episodios = {}, removidos = null, resetEm = 0, listas = null } = {}) {
  firebaseConfigurado = true
  Object.assign(banco, {
    uid, resetEm, listas, falhar: false, gravacoes: [], leituras: [],
    historico: new Map(historico.map((i) => [i.chave, { ...i }])),
    episodios: { ...episodios },
    removidos: removidos || { historico: [], episodios: [] },
  })
}
export function desligarBancoDeTeste() { firebaseConfigurado = false }
const gravar = (acao, chave, fazer) => {
  if (banco.falhar) throw new Error('sem rede (teste)')
  banco.gravacoes.push(`${acao} ${chave}`)
  fazer()
}
export async function obterUsuarioFirebase() { return banco.uid ? { uid: banco.uid } : null }
export async function garantirUsuarioFirebase() { return banco.uid ? { uid: banco.uid } : null }
export async function carregarResetSincFirebase() { return banco.resetEm || 0 }
export async function carregarDadosFirebase(uid, { desde = null } = {}) {
  banco.leituras.push(desde ? 'incremental' : 'completa')
  return { historico: [...(banco.historico?.values() || [])], episodiosVistos: { ...(banco.episodios || {}) }, removidos: banco.removidos || { historico: [], episodios: [] }, marca: 5, completo: !desde }
}
export async function salvarHistoricoFirebase(uid, item) { gravar('salvar', item.chave, () => banco.historico.set(item.chave, { ...item })) }
export async function salvarHistoricoEmLoteFirebase(uid, itens) { for (const i of itens) await salvarHistoricoFirebase(uid, i) }
export async function removerHistoricoFirebase(uid, chave) { gravar('remover', chave, () => banco.historico.delete(chave)) }
export async function salvarEpisodioFirebase(uid, chave, quando) { gravar('salvar', chave, () => { banco.episodios[chave] = quando }) }
export async function salvarEpisodiosEmLoteFirebase(uid, pares) { for (const [chave, quando] of pares) await salvarEpisodioFirebase(uid, chave, quando) }
export async function removerEpisodioFirebase(uid, chave) { gravar('remover', chave, () => { delete banco.episodios[chave] }) }
export async function limparColecaoFirebase(uid, colecao) { gravar('limpar', colecao, () => banco.historico.clear()) }

/* Listas (stores/sincroniaListas.js): o mesmo banco em memória; `listas` null = a conta ainda não tem nada salvo */
export async function carregarListasFirebase() {
  banco.leituras.push('listas')
  if (!banco.listas) return { existe: false, queroVer: [], listas: [] }
  return { existe: true, queroVer: banco.listas.queroVer.map((i) => ({ ...i })), listas: banco.listas.listas.map((l) => ({ ...l, itens: [...l.itens] })) }
}
export async function salvarListasFirebase(uid, queroVer, listas, identidade) {
  gravar('salvar', 'listas', () => { banco.listas = { queroVer, listas, identidade } })
}

/* stores/conta.js: marca de sessão Google do aparelho (nos testes, nunca houve) */
export const haviaSessaoGoogle = () => false

/* o resto da conta (stores/config, progresso, acompanhamento): o repositório reexporta o módulo
   inteiro (src/repositorios/usuario.js), então os nomes precisam existir aqui — sem banco, nada */
export async function carregarConfigFirebase() { return null }
export async function salvarConfigFirebase() {}
export async function carregarProgressoFirebase() { return null }
export async function carregarAcompanhamentoFirebase() { return null }
export async function salvarAcompanhamentoFirebase() {}

// repositorios/pessoas.js (a página do dublador nos testes: stores/pessoas → repositorio)
export async function gerarIndicePessoasLocaisFirebase() { return null }
export async function buscarPessoasLocaisFirebase() { return null }
export async function listarDubladoresIncompletosFirebase() { return null }
export async function salvarAmostrasVozFirebase() { return [] }
export async function listarDubladoresFirebase() { return null }
export async function carregarPessoaFirebase() { return null }
export async function carregarPessoasFirebase() { return null }
export async function carregarPessoasComFotoDaWikiFirebase() { return null }
export async function salvarPessoaFirebase() { return null }
export async function definirPessoaDesativadaFirebase() { return null }
export async function listarDubladoresParaDescricaoFirebase() { return null }
export async function carregarObrasParaDescricaoFirebase() { return {} }
export async function salvarBiografiasEmLoteFirebase() { return null }
export async function gerarIndiceBuscaDubladoresFirebase() { return null }
export async function carregarIndiceBuscaDubladoresFirebase() { return null }
export async function carregarApelidosDublagemFirebase() { return null }
export async function salvarApelidoDublagemFirebase() { return null }
export async function removerApelidoDublagemFirebase() { return null }
export async function carregarNaoMesmaPessoaFirebase() { return {} }
export async function marcarNaoMesmaPessoaFirebase() { return false }

/* Coleções do Must Watch (repositorios/colecoes.js): sem banco, catálogo vazio */
export async function carregarCatalogoColecoesFirebase() { return {} }
export async function carregarColecaoFirebase() { return null }
export async function atualizarCatalogoColecoesFirebase() { return false }
export async function salvarColecaoFirebase() { return false }
export async function apagarColecaoFirebase() { return false }
