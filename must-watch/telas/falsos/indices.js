// O repositório de índices de verdade, com o índice das obras dubladas de mentira.
export * from '../../src/repositorios/indices.js'
export async function carregarObrasDubladas() { return new Set(['f490132', 's39793', ...Array.from({ length: 13417 }, (_, i) => `f${i + 1}`)]) }
export async function carregarCreditosFicha(nome) {
  return nome === 'Diretora Fulana' ? { direcao: [{ chave: 'filme:3' }], traducao: [] } : { direcao: [], traducao: [] }
}
