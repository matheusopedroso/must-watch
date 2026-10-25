/*
 * Perfil → Filmes / Séries (views/BibliotecaView.vue): tudo o que a pessoa tem de um tipo, num
 * lugar só — o que já viu ou está vendo (histórico), as séries pausadas e o Quero ver (o "Para
 * assistir"). Só regra; testes em tests/biblioteca.test.mjs.
 */
export const BIBLIOTECAS = {
  filmes: { tipo: 'filme', titulo: 'Filmes', rotulos: {} },
  series: { tipo: 'serie', titulo: 'Séries', rotulos: { assistidos: 'Concluídas' } },
}
export const IDS_BIBLIOTECA = Object.keys(BIBLIOTECAS)

/*
 * Um título aparece uma vez só. Vale a entrada do histórico (tem a nota, as datas e como
 * assistiu); da pausa e do Quero ver vêm só os que não estão nele.
 */
export function itensDaBiblioteca({ historico = [], pausadas = [], queroVer = [] } = {}, tipo) {
  const vistos = new Set()
  const lista = []
  for (const i of [...historico, ...pausadas, ...queroVer]) {
    if (!i?.chave || i.tipo !== tipo || vistos.has(i.chave)) continue
    vistos.add(i.chave)
    lista.push(i)
  }
  return lista
}
