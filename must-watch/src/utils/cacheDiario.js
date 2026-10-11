/*
 * "Uma leitura por aparelho por dia", para os documentos de `indices/` que quase nunca mudam.
 *
 * O app já fazia isso à mão em dois lugares (indices/dublagemDestaques e indices/planos, em
 * services/firebase/indices.js) e NÃO fazia nos dois índices que a Busca usa — pessoasLocais e
 * pessoasDesativadas —, que tinham cache só de memória por 10 minutos. Na prática: toda
 * recarga da página, a primeira busca pagava duas leituras de novo.
 *
 * O que fica guardado é `{ dia, dados }`, com `dia` sendo o `toDateString()` de quando foi
 * lido — o mesmo critério dos outros dois. Vira o dia, relê uma vez.
 *
 * Duas recusas de propósito:
 *   - documento que ainda não existe NÃO é guardado. Senão, o índice montado hoje pelo admin
 *     só apareceria amanhã para quem abriu o app antes.
 *   - documento acima de `maxBytes` NÃO é guardado. O índice de pessoas locais pode chegar a
 *     centenas de KB, e o localStorage é um orçamento só para o site inteiro (listas,
 *     histórico, cache do TMDB): encher tudo para poupar uma leitura é trocar caro por barato.
 *     Nesse caso só o cache de memória vale, e a leitura volta na próxima sessão.
 *
 * Testes em tests/cache-diario.test.mjs.
 */

export const diaDeHoje = (agora = Date.now()) => new Date(agora).toDateString()

const deposito = () => (typeof localStorage !== 'undefined' ? localStorage : null)

/* 250 KB: cabe um índice de milhares de nomes sem comprometer o resto do aparelho */
export const MAX_BYTES_PADRAO = 250_000

export function cacheDiario(chave, { maxBytes = MAX_BYTES_PADRAO, onde = null } = {}) {
  const alvo = () => onde || deposito()

  return {
    /* os dados de hoje, ou null (nunca guardado, de outro dia, ou cópia estragada) */
    ler(agora = Date.now()) {
      try {
        const salvo = JSON.parse(alvo()?.getItem(chave) || 'null')
        return salvo?.dia === diaDeHoje(agora) && salvo.dados !== undefined ? salvo.dados : null
      } catch { return null }
    },

    /* guarda os dados de hoje; devolve se guardou mesmo */
    guardar(dados, agora = Date.now()) {
      const onde2 = alvo()
      if (!onde2 || dados === null || dados === undefined) return false
      try {
        const texto = JSON.stringify({ dia: diaDeHoje(agora), dados })
        if (texto.length > maxBytes) return false
        onde2.setItem(chave, texto)
        return true
      } catch { return false }
    },

    /* o admin acabou de mexer no documento: a cópia do aparelho não pode ficar velha */
    esquecer() {
      try { alvo()?.removeItem(chave) } catch { /* nada a fazer */ }
    },
  }
}
