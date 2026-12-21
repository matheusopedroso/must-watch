// O repositório de dubladores de verdade, com a leitura do cadastro de mentira ("Limpar sem obras").
export * from '../../src/repositorios/dublagens/dubladores.js'

export async function carregarPerfilEDublagensDoDublador(id) {
  if (id === 'mw-leitura-falha') throw new Error('sem rede')
  if (id === '501') return { obras: [], perfil: null, vozesAdicionais: [{ chave: 'filme:1' }] }
  if (id === '502') return { obras: [{ chave: 'filme:2', id: 2 }], perfil: null, vozesAdicionais: [] }
  return { obras: [], perfil: null, vozesAdicionais: [] }
}
