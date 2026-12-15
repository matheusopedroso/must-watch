// o repositório do consumo de mentira (o cartão "Lote do DubLanet" do painel): ?pausado mostra o lote pausado
const pausado = new URLSearchParams(location.search).has('pausado')
export const lerLoteDublanet = async () => ({
  naFila: 11346, pausado, montadaEm: Date.now() - 3600_000,
  // o dia da cota de hoje (Pacífico): o cartão só mostra o gasto do dia certo
  hoje: { dia: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), gravacoes: 4210 },
  totais: { importadas: 64, vozes: 2810, gravacoes: 9800, naoImportadas: 21 },
  ultimaRodada: { em: Date.now() - 1800_000, feitas: 15, importadas: 11, parou: 'chegou ao máximo da rodada (15 obras)' },
  ultimas: [{ chave: 'serie:39793', titulo: 'Chame a Parteira', vozes: 201, em: Date.UTC(2026, 11, 15, 11, 20) }, { chave: 'filme:490132', titulo: 'Green Book: O Guia', vozes: 49 }],
})
export const pausarLoteDublanet = async () => {}
export const lerConsumoFirestore = async () => ({})
export const lerAnaliseProjeto = async () => ({})
export const lerFreioDeCusto = async () => ({})
export const mexerNoFreioDeCusto = async () => {}
