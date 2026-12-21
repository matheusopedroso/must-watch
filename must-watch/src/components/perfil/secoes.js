/*
 * Perfil e Configurações, num lugar só. Testes em tests/perfil-secoes.test.mjs.
 *
 *   SECOES          as abas de Configurações (/ajustes?aba=conta…), na ordem da tela
 *   itensDoPerfil   as linhas da lateral do Perfil (/ajustes sem ?aba): atalhos para as outras telas
 *   itensDoMenu     o menu da foto no topo do PC: curto (Perfil, Editar, Importar, Configurações…)
 *
 * O `id` da seção é o que vai para a URL (?aba=conta). Os endereços antigos continuam valendo:
 * /ajustes?aba=avisos é o link que as notificações já enviadas abrem (a aba hoje se chama
 * Notificações, o id ficou), ?aba=conteudo&abrir=streamings é o atalho do chip de streamings e
 * ?aba=conteudo&parte=aparencia (de quando eram uma seção só) abre a Aparência.
 *
 * `layout`: colunas (cartões em 2 colunas no computador) · lista (uma coluna, o feed de avisos) ·
 * largo (a largura toda: a matriz de planos).
 */
export const SECOES = [
  { id: 'conta', titulo: 'Conta', descricao: 'Seu perfil, a conta Google, o seu plano e os seus dados', icone: 'conta', layout: 'colunas' },
  { id: 'importar', titulo: 'Importar', descricao: 'Letterboxd e Netflix: traga o que você já viu', icone: 'importar', layout: 'colunas' },
  { id: 'conectar', titulo: 'Conectar', descricao: 'Trakt, Stremio e Nuvio: o Must Watch junto dos apps que você usa', icone: 'conectar', layout: 'colunas' },
  { id: 'conteudo', titulo: 'Conteúdo', descricao: 'Streamings, seções da Início, região e o que não mostrar', icone: 'conteudo', layout: 'colunas' },
  { id: 'aparencia', titulo: 'Aparência', descricao: 'Cor, cartões, abas da barra e a tela de abertura', icone: 'aparencia', layout: 'colunas' },
  { id: 'avisos', titulo: 'Notificações', descricao: 'Episódio novo, estreias, vozes e avisos no celular', icone: 'avisos', layout: 'lista' },
  { id: 'ajuda', titulo: 'Ajuda', descricao: 'Reportar um problema, suas sugestões, sobre e contato', icone: 'ajuda', layout: 'colunas' },
  { id: 'admin', titulo: 'Admin', descricao: 'Painel, planos e a matriz de recursos', icone: 'admin', layout: 'largo', soAdmin: true },
]

/* as abas que esta pessoa vê */
export const abasDeConfiguracao = (ehAdmin) => SECOES.filter((s) => !s.soAdmin || ehAdmin)

/* ?aba=x (e o ?parte antigo) → a seção; desconhecida ou de admin sem ser admin = null */
export function secaoDaUrl(query = {}, ehAdmin = false) {
  const aba = typeof query.aba === 'string' ? query.aba : ''
  const id = aba === 'conteudo' && query.parte === 'aparencia' ? 'aparencia' : aba
  const secao = SECOES.find((s) => s.id === id) || null
  return secao && (!secao.soAdmin || ehAdmin) ? secao : null
}

export const secaoPorId = (id) => SECOES.find((s) => s.id === id) || null
const aba = (id, extra = {}) => ({ name: 'ajustes', query: { aba: id, ...extra } })

/* as linhas que levam a algum lugar (Perfil e menu escolhem quais mostrar) */
const ITENS = {
  configuracoes: { id: 'configuracoes', titulo: 'Configurações', descricao: 'Conta, importar, conectar, conteúdo, aparência, notificações e ajuda', icone: 'ajustes', para: aba('conta') },
  editar: { id: 'editar', titulo: 'Editar perfil', descricao: 'Nome, foto e banner', icone: 'editar', para: aba('conta', { editar: '1' }), soGoogle: true },
  importar: { id: 'importar', titulo: 'Importar', descricao: 'Letterboxd e Netflix', icone: 'importar', para: aba('importar') },
  plano: {
    id: 'plano', titulo: 'Seu plano', descricao: 'O que está liberado para você e o que vem nos outros planos',
    icone: 'plano', para: { name: 'planos' },
    soAdmin: true, // a tela de planos está fechada para o público por enquanto
  },
  listas: { id: 'listas', titulo: 'Suas listas', descricao: 'As que você montou, as salvas e as populares', icone: 'listas', para: { name: 'listas' } },
  comecados: { id: 'comecados', titulo: 'Começados', descricao: 'O que você abriu no Stremio ou no Nuvio e não terminou', icone: 'comecados', para: { name: 'comecados' }, soGoogle: true },
  vozes: { id: 'vozes', titulo: 'Vozes que você segue', descricao: 'Título novo com a voz delas vira aviso', icone: 'vozes', para: { name: 'vozes' } },
  retrospectiva: { id: 'retrospectiva', titulo: 'Sua retrospectiva', descricao: 'O que você assistiu no mês e no ano, e a voz que mais te acompanhou', icone: 'retrospectiva', para: { name: 'retrospectiva' } },
  admin: { id: 'admin', titulo: 'Administração', descricao: 'Dublagens, convites e ferramentas internas', icone: 'admin', para: { name: 'admin' }, soAdmin: true },
}

/* a ordem da lateral do Perfil e a do menu da foto ("Sair" fica fora: é ação, não lugar) */
// as Listas saíram da barra do topo (nov/2026, Dubladores no lugar) e vêm primeiro aqui
export const ORDEM_PERFIL = ['listas', 'comecados', 'vozes', 'retrospectiva', 'configuracoes', 'plano', 'admin']
export const ORDEM_MENU = ['listas', 'editar', 'importar', 'configuracoes', 'plano', 'admin']

const montar = (ordem, { ehAdmin = false, comGoogle = true } = {}) => ordem
  .map((id) => ITENS[id])
  .filter((item) => item && (!item.soAdmin || ehAdmin) && (!item.soGoogle || comGoogle))

export const itensDoPerfil = (ehAdmin) => montar(ORDEM_PERFIL, { ehAdmin })
export const itensDoMenu = (ehAdmin, comGoogle = true) => montar(ORDEM_MENU, { ehAdmin, comGoogle })
