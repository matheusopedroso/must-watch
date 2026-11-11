/*
 * Seções da Início que a pessoa organiza (Ajustes → Conteúdo → Seções da Início): ordem e quais
 * aparecem. O padrão é a ordem abaixo, tudo ligado. Guarda só o que mudou (config.home):
 *   { ordem: ['estreias', 'sugestoes', …], ocultas: ['pluto'] }
 * Seção nova (que não está na ordem salva) entra sozinha na posição padrão; id que deixou de
 * existir é ignorado. Seção desligada nem é montada: não busca nada (TMDB/Firestore).
 * "sugestoes" (o carrossel) é fixa: muda de lugar, mas não desliga.
 * Testes em tests/secoes-inicio.test.mjs.
 */
import { moverPara } from './reordenar.js'

export const SECOES_INICIO = [
  { id: 'continuar', rotulo: 'Continuar assistindo', descricao: 'O que você começou a ver (com conta).' },
  { id: 'estreias', rotulo: 'Suas estreias', descricao: 'Episódios novos e estreias do que você acompanha.' },
  { id: 'saindo', rotulo: 'Saindo do streaming', descricao: 'Do seu Quero ver e das suas listas, o que sai do catálogo nos próximos 30 dias.' },
  { id: 'sugestoes', rotulo: 'Sugestões para você', descricao: 'Os títulos sorteados do dia.', fixa: true },
  // a dublagem logo depois do carrossel: é o que o app tem de exclusivo (antes vinha depois das coleções)
  { id: 'dublagem', rotulo: 'Com a voz de…', descricao: 'Títulos de um dublador em destaque na semana.' },
  { id: 'emAlta', rotulo: 'Em alta, com a voz de…', descricao: 'Os atores em alta na semana e quem dá voz a eles no Brasil.' },
  { id: 'porque', rotulo: 'Porque você viu…', descricao: 'Parecidos com algo que você assistiu.' },
  // o convite (uma linha): depois das faixas do que é seu, que abrem a página logo embaixo do banner
  { id: 'hoje', rotulo: 'O que eu quero ver hoje?', descricao: 'Três perguntas e o app escolhe por você.' },
  { id: 'colecoes', rotulo: 'Coleções', descricao: 'Franquias e coleções temáticas escolhidas pelo Must Watch.' },
  { id: 'pluto', rotulo: 'Agora na Pluto TV', descricao: 'Filmes passando agora, de graça.' },
  { id: 'gratis', rotulo: 'Filmes grátis nos streamings', descricao: 'Filmes de graça (com anúncios).' },
  { id: 'classicos', rotulo: 'Clássicos grátis', descricao: 'Filmes em domínio público para ver aqui mesmo.' },
]
export const HOME_PADRAO = { ordem: [], ocultas: [], listas: [] }
const PADRAO = SECOES_INICIO.map((s) => s.id)

/*
 * ─── Listas como seção ────────────────────────────────────────────────────────
 * Qualquer lista criada pela pessoa pode virar uma faixa da Início. O id da seção é
 * `lista:<id da lista>`, e quais foram promovidas fica em `home.listas`.
 *
 * Promover é entrar em `home.listas`; tirar é sair. Não usa `ocultas` de propósito: para as
 * seções do app, desligar é "não quero ver isto agora"; para uma lista, é "esta lista não é
 * uma seção" — e guardar uma lista desligada para sempre só deixaria lixo em quem apaga
 * listas. Lista apagada some da Início sozinha, porque `secoesOrdenadas` só monta seção para
 * lista que ainda existe.
 *
 * Limite: a Início não é a tela de Listas. Mais do que isso vira rolagem sem fim.
 */
export const PREFIXO_LISTA = 'lista:'
export const MAX_LISTAS_NA_INICIO = 5
export const ehSecaoDeLista = (id) => String(id || '').startsWith(PREFIXO_LISTA)
export const idDaLista = (secaoId) => String(secaoId || '').slice(PREFIXO_LISTA.length)
export const secaoDaLista = (listaId) => `${PREFIXO_LISTA}${listaId}`

/* as listas promovidas que ainda existem, na ordem em que foram promovidas */
function secoesDeListas(home, listas = []) {
  const existentes = new Map((listas || []).map((l) => [String(l.id), l]))
  return (home?.listas || [])
    .map(String)
    .filter((id, i, a) => existentes.has(id) && a.indexOf(id) === i)
    .slice(0, MAX_LISTAS_NA_INICIO)
    .map((id) => {
      const lista = existentes.get(id)
      const total = lista.itens?.length || 0
      return {
        id: secaoDaLista(id),
        rotulo: lista.nome,
        descricao: total ? `Sua lista, com ${total} ${total === 1 ? 'título' : 'títulos'}.` : 'Sua lista, ainda vazia.',
        daLista: true,
        listaId: id,
      }
    })
}

/*
 * → [{ ...seção, ligada }] na ordem escolhida (com as novas encaixadas na posição padrão).
 * `listas` são as listas da pessoa ([{ id, nome, itens }]), para montar as seções de lista.
 */
export function secoesOrdenadas(home = HOME_PADRAO, listas = []) {
  const deListas = secoesDeListas(home, listas)
  const disponiveis = [...SECOES_INICIO, ...deListas]
  const idsValidos = disponiveis.map((s) => s.id)
  const salvas = (home?.ordem || []).filter((id, i, a) => idsValidos.includes(id) && a.indexOf(id) === i)
  const ordem = [...salvas]
  // lista promovida que ainda não está na ordem entra no fim
  for (const s of deListas) if (!ordem.includes(s.id)) ordem.push(s.id)
  for (const id of PADRAO) {
    if (ordem.includes(id)) continue
    // entra logo depois de todas as que vêm antes dela no padrão (ou no começo)
    const posicoes = PADRAO.slice(0, PADRAO.indexOf(id)).map((a) => ordem.indexOf(a)).filter((i) => i >= 0)
    ordem.splice(posicoes.length ? Math.max(...posicoes) + 1 : 0, 0, id)
  }
  const ocultas = new Set(home?.ocultas || [])
  return ordem.map((id) => {
    const s = disponiveis.find((x) => x.id === id)
    return { ...s, ligada: s.fixa || !ocultas.has(id) }
  })
}

/*
 * A faixa do tema do momento (components/tema/FaixaTema.vue) não é organizável: entra sozinha
 * logo depois das Sugestões (ou no começo, com as Sugestões em banner fora da ordem) enquanto
 * um tema vale, e sai quando ele acaba.
 */
export const SECAO_TEMA = 'tema'
// o especial em destaque (Admin → Especiais → "Destacar na Início"): antes da faixa do tema
export const SECAO_ESPECIAL = 'especial'
export function comFaixaDoTema(ids = [], comTema = false, comEspecial = false) {
  const extras = [comEspecial && SECAO_ESPECIAL, comTema && SECAO_TEMA].filter(Boolean)
  if (!extras.length) return ids
  const depois = ids.indexOf('sugestoes') + 1
  return [...ids.slice(0, depois), ...extras, ...ids.slice(depois)]
}

/* ids que a Início mostra, em ordem */
export const secoesVisiveis = (home, listas = []) => secoesOrdenadas(home, listas).filter((s) => s.ligada).map((s) => s.id)

/* leva a seção do lugar `de` para `para` (arrastando, ou as setas na alça) → novo config.home.
   Os lugares são os da lista à vista: `pular` é a seção que não está nela (as Sugestões em banner,
   fixas no topo), que fica onde estava */
export function moverSecao(home, de, para, listas = [], { pular = null } = {}) {
  const ordem = secoesOrdenadas(home, listas).map((s) => s.id)
  const fixa = pular ? ordem.indexOf(pular) : -1
  const visiveis = fixa >= 0 ? ordem.filter((id) => id !== pular) : ordem
  const nova = moverPara(visiveis, de, para)
  if (nova === visiveis) return home
  if (fixa >= 0) nova.splice(fixa, 0, pular)
  return { ...home, ordem: igualAoPadrao(nova) && !(home?.listas || []).length ? [] : nova }
}

/* promove uma lista a seção da Início (ou tira) → novo config.home */
export function promoverLista(home, listaId, promover) {
  const atuais = (home?.listas || []).map(String)
  const id = String(listaId)
  if (promover) {
    if (atuais.includes(id) || atuais.length >= MAX_LISTAS_NA_INICIO) return home
    return { ...home, listas: [...atuais, id] }
  }
  if (!atuais.includes(id)) return home
  return {
    ...home,
    listas: atuais.filter((x) => x !== id),
    // sai da ordem junto, senão voltar a promover a devolveria ao lugar antigo sem querer
    ordem: (home?.ordem || []).filter((x) => x !== secaoDaLista(id)),
  }
}

/* liga/desliga (a fixa não desliga) → novo config.home */
export function alternarSecao(home, id, ligada) {
  if (ehSecaoDeLista(id)) return promoverLista(home, idDaLista(id), ligada)
  if (SECOES_INICIO.find((s) => s.id === id)?.fixa) return home
  const ocultas = new Set(home?.ocultas || [])
  if (ligada) ocultas.delete(id)
  else ocultas.add(id)
  return { ...home, ocultas: [...ocultas] }
}

export const ehPadrao = (home) => !(home?.ocultas || []).length && !(home?.listas || []).length
  && igualAoPadrao(secoesOrdenadas(home).map((s) => s.id))
const igualAoPadrao = (ordem) => ordem.every((id, i) => id === PADRAO[i])
