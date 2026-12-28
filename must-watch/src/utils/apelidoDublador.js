/*
 * O apelido do dublador ("Conhecido como": Carlinhos Silveira) também na IMPORTAÇÃO (28/12/2026): salvo o apelido,
 * ele aponta para a pessoa em indices/apelidosDublagem, que a importação lê antes de tudo — a ficha com "Carlinhos
 * Silveira" cai no Carlos Silveira, sem cadastro novo. Regra pura (composables/useAdminPessoa.js → salvarComplemento).
 */
import { ehIdLocal } from '@/utils/pessoaLocal'

/* a pessoa como a lista de apelidos guarda: o id do TMDB (número) ou o local ("mw-…") */
export const quemEh = (id, nome) => (ehIdLocal(id)
  ? { id: null, local: String(id), nome }
  : { id: Number(id), local: null, nome })

const mesma = (a, b) => Boolean(a && b) && (b.local ? a.local === b.local : Number(a.id) === Number(b.id))

/*
 * O que mudar na lista ao trocar o apelido de `antes` para `depois` (normalizar: o mesmo da importação).
 * → { salvar: [chave, pessoa] | null, remover: chave | null, conflito?: nome de quem já tem esse apelido }
 * Só tira a entrada antiga se ela for desta pessoa; não toma o apelido que já aponta para outra.
 */
export function mudancaDeApelido(antes, depois, pessoa, atuais = {}, normalizar) {
  const velho = normalizar(antes)
  const novo = normalizar(depois)
  const saida = { salvar: null, remover: null }
  // o mesmo apelido já registrado para ela: nada a fazer (o que ainda não está na lista é registrado abaixo)
  if (velho === novo && (!novo || mesma(atuais[novo], pessoa))) return saida
  if (velho && velho !== novo && mesma(atuais[velho], pessoa)) saida.remover = velho
  if (novo && novo !== normalizar(pessoa.nome)) {
    const dono = atuais[novo]
    if (dono && !mesma(dono, pessoa)) return { ...saida, conflito: dono.nome }
    saida.salvar = [novo, pessoa]
  }
  return saida
}
