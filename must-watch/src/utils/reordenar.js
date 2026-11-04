/*
 * Mudar a ordem de uma lista arrastando pela alça (composables/useReordenar.js). As contas ficam
 * aqui, sem DOM, para testar: tests/reordenar.test.mjs.
 *
 *   caixas  onde cada item estava quando o arrasto começou: [{ topo, altura }] (px, na página)
 *   de      o item arrastado
 *   dy      quanto ele andou desde então (negativo = para cima)
 */

/* tira o item de `de` e põe em `para` (os do meio andam uma casa); fora da lista, a mesma */
export function moverPara(lista, de, para) {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista
  const nova = [...lista]
  const [item] = nova.splice(de, 1)
  nova.splice(para, 0, item)
  return nova
}

const meio = (c) => c.topo + c.altura / 2

/* para onde vai: passa por um vizinho quando a borda do arrastado cruza o meio dele */
export function destinoDoArrasto(caixas, de, dy) {
  const cima = caixas[de].topo + dy
  const baixo = cima + caixas[de].altura
  let para = de
  for (let j = de + 1; j < caixas.length && baixo > meio(caixas[j]); j++) para = j
  if (para === de) for (let j = de - 1; j >= 0 && cima < meio(caixas[j]); j--) para = j
  return para
}

/* o vão entre um item e o seguinte (o gap da grade) */
export function vaoEntre(caixas) {
  if (caixas.length < 2) return 0
  return Math.max(0, caixas[1].topo - caixas[0].topo - caixas[0].altura)
}

/* quanto cada um anda para abrir o lugar do arrastado (o tamanho dele mais o vão); ele mesmo, 0 */
export function deslocamentos(caixas, de, para) {
  const passo = caixas[de].altura + vaoEntre(caixas)
  return caixas.map((_, j) => {
    if (de < para && j > de && j <= para) return -passo
    if (para < de && j >= para && j < de) return passo
    return 0
  })
}

/* perto da borda da tela, a página rola sozinha (px por quadro; mais rápido quanto mais perto) */
export function rolagemNaBorda(y, alturaTela, { zona = 96, maximo = 16 } = {}) {
  if (y < zona) return -Math.ceil(maximo * (1 - Math.max(y, 0) / zona))
  if (y > alturaTela - zona) return Math.ceil(maximo * (1 - Math.max(alturaTela - y, 0) / zona))
  return 0
}
