/*
 * Roda `fn` em cada item com no máximo `limite` ao mesmo tempo, mantendo a ordem do resultado.
 * Para trabalhos longos (ex.: procurar 1.000 filmes no TMDB) sem tomar a fila inteira do app.
 *
 *   const achados = await emParalelo(filmes, 4, (f) => procurar(f), { aoAvancar, parar })
 *     aoAvancar(feitos): depois de cada item
 *     parar(): true interrompe (os que faltam ficam undefined)
 *
 * Erro num item vira `undefined` para aquele item; os outros seguem.
 * Testes em tests/paralelo.test.mjs.
 */
export async function emParalelo(lista, limite, fn, { aoAvancar = () => {}, parar = () => false } = {}) {
  const itens = Array.from(lista || [])
  const resultados = Array.from({ length: itens.length }) // sem buracos: quem não rodou fica undefined
  let proximo = 0
  let feitos = 0
  async function trabalhador() {
    while (proximo < itens.length && !parar()) {
      const i = proximo++
      try {
        resultados[i] = await fn(itens[i], i)
      } catch {
        resultados[i] = undefined
      }
      aoAvancar(++feitos)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, itens.length)) }, trabalhador))
  return resultados
}
