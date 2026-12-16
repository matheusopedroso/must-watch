// O Lote do DubLanet à mão com a função de mentira (telas/main.js → /lote-dublanet-manual)
const FILA = { total: 17421, filmes: 9100, series: 8321, versoes: 1275 }
export const contarLoteDublanet = async () => ({ fila: FILA, hoje: { gravacoes: 1993, limite: 10000, sobra: 8007 } })
export const importarDoLoteDublanet = async () => ({ fila: FILA, hoje: { gravacoes: 1993, limite: 10000, sobra: 8007 }, parou: 'a fila não tem mais obras com versões' })
