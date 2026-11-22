/*
 * O menu da administração (views/admin/AdminLayout.vue): as seções agrupadas, qual está aberta,
 * o título de cada tela e as filas com pendência (a "Precisa de você" da Visão geral).
 * Só regra, sem rede. Testes em tests/admin-menu.test.mjs.
 *
 * `pendente` é a chave da contagem que o AdminLayout busca ao abrir (sugestoes, remocoes, relatos,
 * lista-espera, editores). A lista de espera mora numa aba da Divulgação (?aba=lista).
 */
export const MENU_ADMIN = [
  {
    titulo: '',
    itens: [{ id: 'admin', rotulo: 'Visão geral', icone: 'painel', para: { name: 'admin' } }],
  },
  {
    titulo: 'Filas',
    itens: [
      { id: 'relatos', rotulo: 'Relatos', icone: 'reportar', para: { name: 'relatos' }, pendente: 'relatos', fila: 'relatos de problema' },
      { id: 'sugestoes', rotulo: 'Sugestões', icone: 'lampada', para: { name: 'sugestoes' }, pendente: 'sugestoes', fila: 'sugestões para revisar' },
      { id: 'remocoes', rotulo: 'Remoções', icone: 'excluir', para: { name: 'remocoes' }, pendente: 'remocoes', fila: 'pedidos de remoção' },
      { id: 'lista-espera', rotulo: 'Lista de espera', icone: 'envelope', para: { name: 'divulgacao', query: { aba: 'lista' } }, pendente: 'lista-espera', fila: 'pessoas esperando convite' },
    ],
  },
  {
    titulo: 'Conteúdo',
    itens: [
      { id: 'importacao-lote', rotulo: 'Importar dublagens', icone: 'importar', para: { name: 'importacao-lote' } },
      { id: 'completar-dubladores', rotulo: 'Completar dubladores', icone: 'microfone', para: { name: 'completar-dubladores' } },
      { id: 'nomes-dubladores', rotulo: 'Nomes dos dubladores', icone: 'trocar', para: { name: 'nomes-dubladores' } },
      { id: 'auditoria', rotulo: 'Auditoria', icone: 'visto-circulo', para: { name: 'auditoria' } },
      { id: 'fila-dublagem', rotulo: 'Fila de dublagem', icone: 'lista', para: { name: 'fila-dublagem' } },
      { id: 'base-dados', rotulo: 'Base de dados', icone: 'banco', para: { name: 'base-dados' } },
      { id: 'admin-colecoes', rotulo: 'Coleções', icone: 'carrossel', para: { name: 'admin-colecoes' } },
    ],
  },
  {
    titulo: 'Pessoas',
    itens: [
      { id: 'testadores', rotulo: 'Testadores', icone: 'pessoa', para: { name: 'testadores' } },
      { id: 'editores', rotulo: 'Editores', icone: 'editar', para: { name: 'editores' }, pendente: 'editores', fila: 'pedidos dos editores' },
    ],
  },
  {
    titulo: 'Divulgação',
    itens: [
      { id: 'divulgacao', rotulo: 'Cartões e convites', icone: 'compartilhar', para: { name: 'divulgacao' } },
      { id: 'admin-especiais', rotulo: 'Especiais', icone: 'estrela', para: { name: 'admin-especiais' } },
    ],
  },
  {
    titulo: 'Sistema',
    itens: [
      { id: 'analise', rotulo: 'Análise', icone: 'analise', para: { name: 'analise' } },
      { id: 'desempenho', rotulo: 'Desempenho', icone: 'grafico', para: { name: 'desempenho' } },
      { id: 'registro', rotulo: 'Registro de ações', icone: 'relogio', para: { name: 'registro' } },
      { id: 'sistema', rotulo: 'Tema e integrações', icone: 'ajustes', para: { name: 'sistema' } },
    ],
  },
]

const ITENS = MENU_ADMIN.flatMap((g) => g.itens)

/* as filas com pendência, na ordem do menu (Visão geral → "Precisa de você") */
export const FILAS_ADMIN = ITENS.filter((i) => i.pendente)

/* qual item do menu está aberto: a lista de espera é a aba "lista" da Divulgação */
export function itemAtivo(nomeRota, aba) {
  if (nomeRota === 'divulgacao' && aba === 'lista') return 'lista-espera'
  return ITENS.some((i) => i.id === nomeRota) ? String(nomeRota) : ''
}

/* o título no topo da tela: o rótulo do item ("Visão geral", "Testadores"…) */
export function tituloDaTela(nomeRota, aba) {
  return ITENS.find((i) => i.id === itemAtivo(nomeRota, aba))?.rotulo || 'Administração'
}

/* quantos pendentes no total (null = ainda contando) */
export function totalPendente(pendentes = {}) {
  const valores = FILAS_ADMIN.map((f) => pendentes[f.pendente])
  if (valores.every((v) => v == null)) return null
  return valores.reduce((soma, v) => soma + (Number(v) || 0), 0)
}
