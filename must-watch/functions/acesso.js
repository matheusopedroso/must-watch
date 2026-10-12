/*
 * Beta fechado no servidor: o MESMO critério da função temAcesso() do firestore.rules —
 * admin ou quem resgatou um convite (claim `testador`, gravada por resgatarConvite).
 * As regras protegem o Firestore; isto protege as funções que gastam cota (OMDb, Trakt).
 * Testes em tests/acesso-servidor.test.mjs (que também confere as regras).
 */
const temAcesso = (token) => token?.admin === true || token?.testador === true

module.exports = { temAcesso }
