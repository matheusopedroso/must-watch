/*
 * O que foi marcado sem internet e ainda não chegou ao banco: cada parte da conta registra aqui
 * como subir o que ficou pendente (histórico e episódios, listas, séries acompanhadas, avaliações).
 * Quando a conexão volta (components/AvisoConexao.vue), sobe tudo na hora — antes, só na próxima
 * vez que o app abrisse, e as listas e as séries acompanhadas eram trocadas pelas do banco.
 *
 *   registrarPendentes('listas', async () => quantosSubiram)
 *   await sincronizarPendentes()  // → total que subiu (o aviso diz quantas alterações)
 */
const sincronizadores = new Map()

export function registrarPendentes(nome, subir) {
  if (typeof subir === 'function') sincronizadores.set(nome, subir)
}

export async function sincronizarPendentes() {
  let total = 0
  for (const subir of sincronizadores.values()) {
    try {
      total += Number(await subir()) || 0
    } catch {
      /* continua pendente: tenta de novo na próxima vez que a conexão voltar ou o app abrir */
    }
  }
  return total
}
