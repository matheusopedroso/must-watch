/*
 * Quantas gravações de dublagem este navegador fez hoje (no "dia" da franquia do Firestore,
 * utils/franquiaDiaria.js). Anotado por services/firebase/dublagens/obra.js a cada lote gravado;
 * lido pela importação em lote para pausar antes de passar da franquia gratuita.
 * Fica no localStorage: sem leitura nem gravação no banco.
 */
import { gravacoesDoDia, somarGravacoes } from '@/utils/franquiaDiaria'

const CHAVE = 'mustwatch:gravacoes-do-dia'

function ler() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || 'null') } catch { return null }
}

export function anotarGravacoes(n) {
  try { localStorage.setItem(CHAVE, JSON.stringify(somarGravacoes(ler(), n))) } catch { /* sem localStorage: só não conta */ }
}

export const gravacoesDeHoje = () => gravacoesDoDia(ler())
