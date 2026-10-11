/*
 * Planos do Must Watch. Este arquivo é a ÚNICA fonte do que cada plano libera: mudar o que é
 * pago é mexer nas duas tabelas abaixo, e nenhum componente precisa saber disso.
 *
 * ─── De onde vem o plano ──────────────────────────────────────────────────────
 * De uma custom claim do Firebase Auth (`plano`), como já acontece com `admin` e `testador`.
 * A claim só é escrita pelo Admin SDK, em function; o cliente lê o token e nunca consegue se
 * promover. Plano guardado no documento de configurações NÃO serviria: aquele documento a
 * própria pessoa escreve (ver firestore.rules), então seria o mesmo que não ter plano.
 *
 * ─── Onde o bloqueio acontece ─────────────────────────────────────────────────
 * Duas coisas diferentes, por motivos diferentes:
 *
 * 1. CUSTOMIZAÇÃO (cor, banner, abas, abertura, agenda) — bloqueio só na interface. As
 *    preferências vivem num documento que a pessoa pode escrever pelo SDK, então quem abrir
 *    o devtools troca a cor sem pagar. Tudo bem: o prejuízo é zero, e endurecer as regras do
 *    Firestore campo a campo custaria mais do que vale.
 * 2. CUSTO DE VERDADE (frequência do Trakt, e amanhã a IA) — bloqueio na Cloud Function,
 *    lendo a claim do token. Aí a conta chega de verdade, e cliente não é lugar de confiar.
 *    A tabela do servidor está em functions/planos.js (mesmos números, veja o comentário lá).
 *
 * ─── A trava fica na LEITURA, não na gravação ─────────────────────────────────
 * Quem está no grátis e tinha escolhido coral continua com 'coral' GUARDADO; o app é que lê
 * 'dourado' enquanto o plano não permite. Assim, assinar devolve a escolha na hora, e cancelar
 * não apaga nada de ninguém. É por isso que as funções de aparência e agenda recebem `plano`
 * em vez de alguém limpar o valor salvo.
 *
 * Testes em tests/planos.test.mjs.
 */
export const PLANOS = [
  { id: 'gratis', nome: 'Grátis', nivel: 0 },
  { id: 'pro', nome: 'Pro', nivel: 1 },
  { id: 'cinefilo', nome: 'Cinéfilo', nivel: 2 },
]

export const PLANO_PADRAO = 'gratis'

/*
 * O que cada recurso exige. `nome` é o que a interface mostra no selo e na mensagem
 * ("Cores de destaque é do Pro"), então escreva pensando em quem vai ler.
 */
export const RECURSOS = {
  cores: { nome: 'Cores de destaque', minimo: 'pro' },
  banner: { nome: 'Sugestões em banner', minimo: 'pro' },
  abas: { nome: 'Abas da barra', minimo: 'pro' },
  abertura: { nome: 'Tela de abertura', minimo: 'pro' },
  agenda: { nome: 'Agenda da semana', minimo: 'pro' },
  ia: { nome: 'Indicação por IA', minimo: 'cinefilo' },
}

/* `null` = sem limite. `traktMinutos` é o que a function cobra de verdade. */
export const LIMITES = {
  gratis: { listas: 3, titulosOcultos: 10, traktMinutos: 60 },
  pro: { listas: 30, titulosOcultos: 200, traktMinutos: 15 },
  cinefilo: { listas: null, titulosOcultos: null, traktMinutos: 5 },
}

const porId = (id) => PLANOS.find((p) => p.id === id) || PLANOS[0]

export const nivelDe = (plano) => porId(plano).nivel
export const nomeDoPlano = (plano) => porId(plano).nome

/* o plano existe mesmo? (claim estranha, plano renomeado…) */
export const planoValido = (plano) => PLANOS.some((p) => p.id === plano)

/*
 * O plano da conta. Admin vale como Cinéfilo — senão não dá para conferir o que a assinatura
 * libera sem assinar. Quem não tem claim nenhuma é grátis.
 */
export function planoDaConta(usuario) {
  if (usuario?.admin) return 'cinefilo'
  return planoValido(usuario?.plano) ? usuario.plano : PLANO_PADRAO
}

export function pode(plano, recurso) {
  const exigido = RECURSOS[recurso]?.minimo
  if (!exigido) return true // recurso que não está na tabela é livre
  return nivelDe(plano) >= nivelDe(exigido)
}

/* qual plano a pessoa precisa para liberar isto (para a mensagem da interface) */
export const planoQueLibera = (recurso) => RECURSOS[recurso]?.minimo || PLANO_PADRAO

export function limiteDe(plano, chave) {
  const tabela = LIMITES[porId(plano).id] || LIMITES.gratis
  return chave in tabela ? tabela[chave] : null
}

/* já bateu no teto? (`null` = sem limite, então nunca bate) */
export function atingiuLimite(plano, chave, quantidade) {
  const teto = limiteDe(plano, chave)
  return teto !== null && Number(quantidade) >= teto
}
