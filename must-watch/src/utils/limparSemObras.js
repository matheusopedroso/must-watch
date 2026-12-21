/*
 * "Limpar sem obras" (admin, filtro "Sem obras" da tela Dubladores; 21/12/2026). O índice da Busca diz
 * quem tem 0 títulos, mas ele conta só as obras com personagem (não as vozes adicionais) e é refeito
 * no domingo. Por isso cada candidato é conferido no próprio documento (dubladores/{id}) e nos créditos
 * de direção/tradução (indices/creditosFicha) antes de virar "pode apagar".
 *   motivoParaFicar → null (pode apagar) | 'obras' | 'vozes' | 'creditos' | 'erro' (a leitura falhou: nunca apaga)
 * Testes em tests/limpar-sem-obras.test.mjs.
 */
export const GRUPOS_SEM_OBRAS = ['apagar', 'obras', 'vozes', 'creditos', 'erro']

export const candidatosSemObras = (itens = []) => itens
  .filter((d) => d && !(Number(d.obras) > 0))
  .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))

const temAlgo = (v) => Array.isArray(v) && v.length > 0

export function motivoParaFicar({ obras, vozesAdicionais, creditos, erro } = {}) {
  if (erro) return 'erro'
  if (temAlgo(obras)) return 'obras'
  if (temAlgo(vozesAdicionais)) return 'vozes'
  if (temAlgo(creditos?.direcao) || temAlgo(creditos?.traducao)) return 'creditos'
  return null
}
