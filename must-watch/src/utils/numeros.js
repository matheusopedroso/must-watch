/*
 * Números em pt-BR, num lugar só (como as datas em utils/datas.js): cada formato vira um
 * Intl.NumberFormat criado uma vez e reaproveitado — o toLocaleString com opções monta um novo a
 * cada chamada. Todas aceitam número ou texto ("6012") e tratam vazio como 0.
 *   numero(6012)            "6.012"     (até 3 casas, como o toLocaleString: 7,25 → "7,25")
 *   numero(7.25, 1)         "7,3"       (até 1 casa: 7 → "7")
 *   decimal(7.4)            "7,4"       (sempre 1 casa: 7 → "7,0"; a nota)
 *   plural(1234, 'título', 'títulos')   "1.234 títulos"
 *   numeroRedondo(3491)     "3,4 mil"   (para baixo: "mais de")
 *   milhoes(1_500_000)      "1,5 milhão"
 *   tamanho(1_300_000)      "1,2 MB"    (bytes → KB ou MB)
 * Sem o atalho @/ nos imports: o vite.config.js e as funções podem chegar aqui.
 * Testes em tests/numeros.test.mjs.
 */
const LOCAL = 'pt-BR'
const formatadores = new Map()
function formatador(min, max) {
  const chave = `${min}:${max}`
  if (!formatadores.has(chave)) {
    formatadores.set(chave, new Intl.NumberFormat(LOCAL, { minimumFractionDigits: min, maximumFractionDigits: max }))
  }
  return formatadores.get(chave)
}
const valor = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)

/* 6012 → "6.012"; com `casas`, até tantas casas depois da vírgula (3, como o toLocaleString) */
export const numero = (n, casas = 3) => formatador(0, casas).format(valor(n))

/* sempre com `casas` casas: 7 → "7,0" (a nota média, o atraso da legenda) */
export const decimal = (n, casas = 1) => formatador(casas, casas).format(valor(n))

/* "1 título", "1.234 títulos" */
export const plural = (n, um, varios) => `${numero(n)} ${valor(n) === 1 ? um : varios}`

/* 6012 → "6 mil"; 3491 → "3,4 mil"; 812 → "812" (arredonda para baixo: "mais de") */
export function numeroRedondo(n = 0) {
  const v = valor(n)
  if (v < 1000) return numero(v)
  const mil = Math.floor(v / 100) / 10
  return `${numero(mil, mil >= 10 ? 0 : 1)} mil`
}

/* 1.500.000 → "1,5 milhão"; 2.000.000 → "2 milhões" */
export function milhoes(n = 0) {
  const m = valor(n) / 1e6
  return `${numero(m, 1)} ${m < 2 ? 'milhão' : 'milhões'}`
}

/* bytes → "640 KB" / "1,2 MB" (nunca "0 KB": um arquivo que existe tem pelo menos 1) */
export function tamanho(bytes = 0) {
  const kb = valor(bytes) / 1024
  if (kb >= 1024 * 1024) return `${numero(kb / 1024 / 1024, 1)} GB`
  return kb >= 1024 ? `${numero(kb / 1024, 1)} MB` : `${numero(Math.max(1, Math.round(kb)))} KB`
}
