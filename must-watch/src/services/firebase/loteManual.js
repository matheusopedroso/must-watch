/*
 * O Lote do DubLanet à mão (Admin → Importação em lote → "Lote do DubLanet"): a função do servidor
 * functions/loteManual.js → importarDoLoteDublanet. Uma chamada = uma obra da fila (ou só os números, com contar).
 */
import { chamarFuncaoFirebase } from '@/services/firebase/base'

export const contarLoteDublanetFirebase = () => chamarFuncaoFirebase('importarDoLoteDublanet', { contar: true })
export const importarDoLoteDublanetFirebase = (tipo = 'tudo') => chamarFuncaoFirebase('importarDoLoteDublanet', { tipo })
// "Importar de todas as fontes" no título: ESTA obra pelo mesmo motor (todas as versões do DubLanet; completa, nunca troca)
export const importarObraDoDublanetFirebase = (chave) => chamarFuncaoFirebase('importarDoLoteDublanet', { chave })
