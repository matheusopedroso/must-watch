// Completar dubladores (telas/main.js): a lista sem foto e o que a busca automática já viu
export const ESTADO_COMPLETAR = {
  fila: [],
  listadoEm: Date.UTC(2026, 11, 18, 11, 0),
  totais: { processados: 3, completados: 1, campos: 2, nadaNovo: 1, semPagina: 1, erros: 0 },
  semFoto: [
    { id: 'mw-ana-lucia', nome: 'Ana Lúcia Menezes', obras: 312 },
    { id: '1234', nome: 'Carlos Seidl', obras: 120 },
    { id: 'mw-ainda-nao', nome: 'Ainda Não Visto', obras: 90 },
    { id: '5678', nome: 'Marcela Duarte', obras: 1 },
  ],
}
export const VISTOS_COMPLETAR = {
  'mw-ana-lucia': { status: 'sem-pagina', em: Date.UTC(2026, 11, 18) },
  1234: { status: 'nada-novo', em: Date.UTC(2026, 11, 18) },
  5678: { status: 'completado', em: Date.UTC(2026, 11, 18) },
}
