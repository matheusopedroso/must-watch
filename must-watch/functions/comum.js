/*
 * O que as funções chamáveis do Must Watch usam em comum: a região, o User-Agent que identifica o app
 * nas APIs de fora e as guardas de quem pode chamar — TODA função chamável começa por uma delas
 * (tests/funcoes-divididas.test.mjs confere):
 *   authRequired(request)            logado (e com o App Check, quando exigido) → uid
 *   acessoRequired(request, msg?)    logado e com acesso ao beta (admin ou convite) → uid
 *   adminRequired(request, msg?)     logado e admin → uid
 *   ehAdmin(request)                 só a pergunta, para quem faz uma coisa a mais para o admin
 * As de editor (editores/{uid}.ativo, no banco) ficam em quem usa, depois do authRequired.
 *
 * App Check: com EXIGIR_APP_CHECK=true (functions/.env.<projeto>), toda função chamável
 * recusa pedidos sem o token do app. Deixe false até o app publicado já enviar o token
 * (Console → App Check → métricas mostram a % de pedidos verificados).
 */
const { HttpsError } = require('firebase-functions/v2/https')
const { temAcesso } = require('./acesso')

const REGION_OPTIONS = { region: 'southamerica-east1' }
// O Trakt fica atrás do Cloudflare, que bloqueia (HTTP 403) requisições sem um
// User-Agent identificável. O fetch do Node manda só "node", o que não basta.
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch.com.br)'

const EXIGIR_APP_CHECK = process.env.EXIGIR_APP_CHECK === 'true'

function authRequired(request) {
  if (EXIGIR_APP_CHECK && !request.app) {
    throw new HttpsError('failed-precondition', 'Pedido não veio do app Must Watch.')
  }
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado no Firebase.')
  }
  return request.auth.uid
}

/* logado E com acesso ao beta (admin ou convite): para o que gasta cota de API ou trabalho */
function acessoRequired(request, mensagem = 'Sua conta ainda não tem acesso ao Must Watch.') {
  const uid = authRequired(request)
  if (!temAcesso(request.auth.token)) throw new HttpsError('permission-denied', mensagem)
  return uid
}

const ehAdmin = (request) => request?.auth?.token?.admin === true

/* logado E admin: as telas do Admin (resumos, rotinas "agora", testes) */
function adminRequired(request, mensagem = 'Só o admin.') {
  const uid = authRequired(request)
  if (!ehAdmin(request)) throw new HttpsError('permission-denied', mensagem)
  return uid
}

module.exports = { REGION_OPTIONS, USER_AGENT, EXIGIR_APP_CHECK, authRequired, acessoRequired, adminRequired, ehAdmin }
