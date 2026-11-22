/*
 * Quem tem conta no servidor: o MESMO critério da função temAcesso() do firestore.rules.
 *   - conta Google (e-mail verificado no token: a anônima, criada para todo visitante, não tem);
 *   - admin, ou quem resgatou um convite no beta fechado (claim `testador`: as contas anônimas
 *     antigas que entraram por código continuam valendo).
 * A dublagem é aberta a todos; a conta é para organizar o que se assiste (listas, histórico…).
 * As regras protegem o Firestore; isto protege as funções que gastam cota (OMDb, Trakt).
 * Testes em tests/acesso-servidor.test.mjs (que também confere as regras).
 */
const temAcesso = (token) => token?.admin === true || token?.testador === true || token?.email_verified === true

/*
 * Pelo cadastro (getAuth().getUser), quando não há token no pedido (addon e calendário, chamados
 * por link): as claims do convite ou uma conta Google ligada.
 */
const usuarioTemAcesso = (usuario) => temAcesso(usuario?.customClaims || {})
  || Boolean(usuario?.providerData?.some((p) => p?.providerId === 'google.com'))

module.exports = { temAcesso, usuarioTemAcesso }
