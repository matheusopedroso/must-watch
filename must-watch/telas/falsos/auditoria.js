// A Auditoria com dados de mentira (telas/main.js → /auditoria): os problemas registrados pela automação.
export { GRUPO_DO_MOTIVO, idAuditoriaObra, idAuditoriaPagina } from '../../src/services/firebase/auditoria.js'

const agora = Date.UTC(2026, 11, 15, 11, 0)
const ITENS = {
  erro: [
    { id: 'o-filme-603', grupo: 'erro', motivo: 'divergencia', chave: 'filme:603', titulo: 'Matrix', origem: 'lote', ultimaEm: agora, tentativas: 1 },
    { id: 'o-serie-1399', grupo: 'erro', motivo: 'erro', chave: 'serie:1399', titulo: 'Game of Thrones', origem: 'automatica', ultimaEm: agora - 3600_000, tentativas: 2, mensagem: 'A wiki não respondeu (tempo esgotado).' },
  ],
  'sem-dublagem': [
    { id: 'p-O_Convite', grupo: 'sem-dublagem', motivo: 'sem-correspondencia', pagina: 'O Convite', origem: 'lote', ultimaEm: agora, tentativas: 1 },
  ],
}
export const contarProblemasDublagem = async () => ({ erro: ITENS.erro.length, 'sem-dublagem': ITENS['sem-dublagem'].length })
export const listarProblemasDublagem = async (grupo) => ({ itens: ITENS[grupo] || [], fim: true })
export const resolverProblemasDublagem = async () => {}
export const registrarProblemaDublagem = async () => {}
