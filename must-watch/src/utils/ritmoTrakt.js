/*
 * Quando vale a pena chamar a sincronização do Trakt, e o que fazer com a resposta.
 *
 * Fora do store porque é a parte fácil de errar e a única que dá para testar sem rede: são
 * decisões de "chamar ou não" que, erradas, custam invocação de função e leitura no Firestore
 * a cada vez que o app volta para a frente.
 *
 * Três relógios, e eles NÃO são a mesma coisa:
 *   proximaPermitida  o PLANO. O servidor é quem manda: ele devolve de quantos em quantos
 *                     minutos aceita, e recusa antes disso. O app guardava um mínimo fixo de
 *                     5 minutos e ignorava o do servidor — num plano de 60, isso era chamar a
 *                     função doze vezes por hora para ouvir "ainda não".
 *   pausadoAte        o TRAKT fora do ar. Pausa longa, para não insistir num serviço caído.
 *                     Tratar o limite do plano como indisponibilidade punia justamente quem
 *                     paga pelo intervalo curto com a espera de meia hora.
 *   ultima + minimo   a rede de segurança de sempre, para antes de o servidor dizer o dele.
 *
 * Testes em tests/ritmo-trakt.test.mjs.
 */

/* o botão "Sincronizar agora" passa por cima de tudo: foi a pessoa que pediu */
export function podeSincronizar({
  forcar = false,
  agora = Date.now(),
  proximaPermitida = 0,
  pausadoAte = 0,
  ultima = 0,
  minimo = 0,
} = {}) {
  if (forcar) return true
  if (agora < Number(proximaPermitida || 0)) return false
  if (agora < Number(pausadoAte || 0)) return false
  if (ultima && agora - Number(ultima) < Number(minimo || 0)) return false
  return true
}

/* a resposta diz o intervalo do plano: daqui a quanto o servidor volta a aceitar */
export function proximaApos(quando, minutos) {
  const m = Number(minutos || 0)
  const q = Number(quando || 0)
  return m > 0 && q > 0 ? q + m * 60 * 1000 : 0
}

/*
 * O código de erro de uma função chamável vem como "functions/resource-exhausted": com
 * prefixo e com hífen. Comparar com a constante crua ('RESOURCE_EXHAUSTED', por igualdade)
 * nunca dá certo — era assim que estava, e por isso nenhuma das duas proteções abaixo chegava
 * a ligar. Aqui o código é normalizado uma vez e comparado por "contém".
 */
export const temCodigo = (erro, ...codigos) => {
  const codigo = String(erro?.code || '').toUpperCase().replace(/-/g, '_')
  return codigos.some((c) => codigo.includes(String(c).toUpperCase().replace(/-/g, '_')))
}

/* Trakt (ou a função) fora do ar, bloqueando ou limitando — não é a conta nem o plano */
export const eIndisponivel = (erro) =>
  !esperaDoPlano(erro) && temCodigo(erro, 'UNAVAILABLE', 'DEADLINE_EXCEEDED', 'INTERNAL', '503', '429', '502', '504')

/* a recusa por plano carrega os minutos que faltam; qualquer outro erro devolve 0 */
export function esperaDoPlano(erro) {
  if (!temCodigo(erro, 'RESOURCE_EXHAUSTED')) return 0
  const minutos = Number(erro?.details?.espera || 0)
  return minutos > 0 ? minutos * 60 * 1000 : 0
}

/*
 * Reler o "parei no meio"? Só quando a assinatura da resposta é diferente da última que ESTE
 * aparelho leu — assim também pega a mudança feita em outro aparelho, que para o servidor não
 * é mudança nenhuma. Função antiga no ar (sem assinatura): relê, como antes.
 */
export function precisaRelerPlayback(assinatura, jaLida) {
  if (typeof assinatura !== 'string' || !assinatura) return true
  return assinatura !== jaLida
}
