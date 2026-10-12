/*
 * O CÓDIGO das telas mais abertas, baixado com o navegador parado.
 *
 * Cada tela é um pedaço separado do build (import() nas rotas), baixado no primeiro clique. A
 * página do título é a mais aberta do app e a mais pesada — a primeira abertura esperava o
 * download antes de desenhar qualquer coisa. Os DADOS do título já são adiantados pelo
 * v-pre-carregar (diretivas/preCarregar.js); isto adianta o código, e os dois somados fazem a
 * primeira abertura sair na hora.
 *
 * Custo: os mesmos arquivos que seriam baixados no primeiro clique, só que antes — e em cache
 * do service worker dali em diante. Não roda com "economia de dados" ligada nem em conexão 2G.
 */

/* as telas que quase toda sessão abre: o título, e o episódio (Continuar assistindo) */
export const TELAS_FREQUENTES = ['detalhes', 'episodio']

/* vale adiantar nesta conexão? Sem a API de conexão (iPhone, Firefox), sim */
export function deveAdiantar(conexao) {
  if (conexao?.saveData) return false
  return !/(^|-)2g$/.test(String(conexao?.effectiveType || ''))
}

export function preCarregarTelas(router, nomes = TELAS_FREQUENTES) {
  if (typeof window === 'undefined' || !deveAdiantar(navigator.connection)) return
  const quandoParado = window.requestIdleCallback
    ? (fn) => window.requestIdleCallback(fn, { timeout: 4000 })
    : (fn) => setTimeout(fn, 2000) // Safari: sem requestIdleCallback, espera a abertura assentar
  quandoParado(() => {
    for (const nome of nomes) {
      const carregar = router.getRoutes().find((r) => r.name === nome)?.components?.default
      // o mesmo import() da rota: quando a pessoa clicar, o Vue Router recebe o módulo já pronto
      if (typeof carregar === 'function') Promise.resolve().then(carregar).catch(() => {})
    }
  })
}
