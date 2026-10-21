/*
 * Registro das ações do admin (Admin → Registro de ações): o que foi aprovado, recusado,
 * resolvido ou arquivado nas filas, por quem e quando — e o que dá para desfazer.
 * Desfazer = devolver o item à fila (o status de antes). Aprovar e aceitar mudam a dublagem,
 * então não voltam por aqui (para isso existe o Desfazer das edições).
 * Só regra. Testes em tests/registro-admin.test.mjs.
 */
export const ACOES_ADMIN = {
  'relato-resolvido': { texto: 'Resolveu o relato', colecao: 'relatos', volta: 'aberto' },
  'relato-arquivado': { texto: 'Arquivou o relato', colecao: 'relatos', volta: 'aberto' },
  'remocao-resolvido': { texto: 'Resolveu o pedido de remoção', colecao: 'remocoes', volta: 'pendente' },
  'remocao-arquivado': { texto: 'Arquivou o pedido de remoção', colecao: 'remocoes', volta: 'pendente' },
  'sugestao-aceita': { texto: 'Aceitou a sugestão', colecao: 'sugestoes', volta: null },
  'sugestao-recusada': { texto: 'Recusou a sugestão', colecao: 'sugestoes', volta: 'pendente' },
  'pedido-aprovado': { texto: 'Aprovou o pedido do editor', colecao: 'pedidosExclusao', volta: null },
  'pedido-recusado': { texto: 'Recusou o pedido do editor', colecao: 'pedidosExclusao', volta: 'pendente' },
  'edicao-desfeita': { texto: 'Desfez a edição do editor', colecao: 'edicoes', volta: null },
  // gravado pelo servidor (functions/falecimentos.js), não pelo app
  'falecimento-wikidata': { texto: 'Marcou como falecido (Wikidata)', colecao: 'pessoas', volta: null },
}

const limpar = (texto, max) => String(texto || '').replace(/\s+/g, ' ').trim().slice(0, max)

/* o registro a gravar (null = ação desconhecida) */
export function registroDaAcao({ acao, alvoId, rotulo = '', detalhe = '' } = {}, { uid = '', agora = Date.now() } = {}) {
  const regra = ACOES_ADMIN[acao]
  if (!regra || !alvoId) return null
  return { acao, colecao: regra.colecao, alvoId: String(alvoId), rotulo: limpar(rotulo, 120), detalhe: limpar(detalhe, 200), uid, em: agora }
}

export const textoDaAcao = (registro = {}) => ACOES_ADMIN[registro.acao]?.texto || registro.acao || 'Ação'

/* dá para devolver à fila? (não aprovado/aceito, e ainda não desfeito) */
export const podeDesfazer = (registro = {}) => Boolean(ACOES_ADMIN[registro.acao]?.volta) && !registro.desfeitoEm

/* o status para devolver o item à fila */
export const statusDeVolta = (registro = {}) => ACOES_ADMIN[registro.acao]?.volta || null
