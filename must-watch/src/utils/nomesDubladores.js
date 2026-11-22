/*
 * Admin → Nomes dos dubladores (views/admin/NomesDubladoresView.vue): o "arquivo de correções"
 * dentro do app. Cada correção diz para onde vai um nome quando a importação (wiki, DubLanet,
 * ficha colada) o encontra:
 *   - para uma pessoa: "Mauro Rams" é o Mauro Ramos (a grafia errada vai para a pessoa certa);
 *   - à parte (separado): "Mauro Rames" é OUTRA pessoa — a importação não junta com o parecido
 *     de uma letra e procura no TMDB pelo nome como veio.
 * Gravadas em indices/apelidosDublagem (services/firebase/pessoas.js), que a importação lê antes
 * de tudo (services/importarDublagem.js). As fixas no código (dados/correcoesDeNomes.js) aparecem
 * na lista só para consulta.
 * Só regra, sem rede. Testes em tests/nomes-dubladores.test.mjs.
 */
import { paraComparar } from './texto.js'
import { dubladorDoApp, mesmaPessoaProvavel, mesmoPeloApelido, nomesParecidos, normalizarParaComparar } from './dubladorParecido.js'

const MAX_PARECIDOS = 8

/* a chave da correção: a mesma normalização da importação (services/dublagemWiki/marcacao.js → normalizarNome) */
export const chaveDoNome = (nome) => paraComparar(nome)

/*
 * Os dubladores do app que a importação poderia confundir com `nome` ([{ id, nome, obras }]):
 * nome igual, mesmo apelido, uma letra de diferença ou o mesmo nome escrito de outro jeito.
 * → [{ dublador, motivo, automatico }] — `automatico`: o que a importação escolheria hoje sozinha.
 */
export function parecidosNoApp(nome, lista = [], desativado = () => false) {
  const alvo = normalizarParaComparar(nome)
  if (alvo.length < 3) return []
  const escolhido = dubladorDoApp(nome, lista, desativado)
  const achados = []
  for (const d of lista) {
    if (!d?.nome || desativado(d.id)) continue
    const outro = normalizarParaComparar(d.nome)
    let motivo = ''
    if (outro === alvo) motivo = 'Nome igual'
    else if (mesmoPeloApelido(nome, d.nome)) motivo = 'Mesmo apelido'
    else if (nomesParecidos(nome, d.nome)) motivo = 'Uma letra de diferença'
    else if (mesmaPessoaProvavel(nome, d.nome)) motivo = 'Nome parecido'
    if (motivo) achados.push({ dublador: d, motivo, automatico: escolhido?.id === d.id })
  }
  return achados
    .sort((a, b) => Number(b.automatico) - Number(a.automatico) || (Number(b.dublador.obras) || 0) - (Number(a.dublador.obras) || 0))
    .slice(0, MAX_PARECIDOS)
}

/*
 * As correções para a lista da tela, em ordem do nome certo:
 *   aprendidas: { chave: { id, local, nome, de?, separado? } } (indices/apelidosDublagem)
 *   fixas: { 'nome errado': 'nome certo' } (dados/correcoesDeNomes.js)
 * → [{ chave, de, para, id, local, separado, fixa }]
 */
export function correcoesParaLista(aprendidas = {}, fixas = {}) {
  const linhas = Object.entries(aprendidas || {})
    .filter(([, p]) => p?.nome)
    .map(([chave, p]) => ({
      chave,
      de: p.de || chave,
      para: p.nome,
      id: p.id || null,
      local: p.local || null,
      separado: p.separado === true,
      fixa: false,
    }))
  const jaTem = new Set(linhas.map((l) => l.chave))
  for (const [de, para] of Object.entries(fixas || {})) {
    const chave = chaveDoNome(de)
    if (!jaTem.has(chave)) linhas.push({ chave, de, para, id: null, local: null, separado: false, fixa: true })
  }
  return linhas.sort((a, b) => a.para.localeCompare(b.para, 'pt-BR') || a.de.localeCompare(b.de, 'pt-BR'))
}

/* filtra a lista pelo que foi digitado (no nome como vem ou no nome certo) */
export function filtrarCorrecoes(linhas = [], termo = '') {
  const t = normalizarParaComparar(termo)
  if (!t) return linhas
  return linhas.filter((l) => normalizarParaComparar(`${l.de} ${l.para}`).includes(t))
}

/* o que se grava para uma correção (pessoa: { id, local, nome } ou null = à parte) */
export function registroDaCorrecao(nomeComoVem, pessoa) {
  const de = String(nomeComoVem || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  if (!de) return null
  if (!pessoa) return { id: null, local: null, nome: de, de, separado: true }
  if (!pessoa.nome) return null
  return { id: pessoa.id || null, local: pessoa.local || null, nome: String(pessoa.nome).slice(0, 120), de, separado: false }
}
