/*
 * Os filtros de uma lista de títulos (16/12/2026: "Títulos dublados" da pessoa, pessoa/AbaTitulosDublados.vue, com o
 * botão "Filtros" de components/FiltrosDosTitulos.vue). Hoje só o ANO, por década, que o índice do dublador já traz.
 *
 * Para INCREMENTAR (gênero, classificação, estúdio…): mais um item em FILTROS_DE_TITULOS —
 *   { id, rotulo, valorDe(titulo) → string (o valor da opção), rotuloDe(valor) → string, ordem?(a, b) }
 * A tela monta as opções sozinha (só mostra o filtro com 2+ opções), cada opção com quantos títulos ela deixa, e um
 * filtro com várias opções escolhidas vale "qualquer uma delas" (e os filtros entre si, "todos"). Se o dado não está
 * no título (o gênero, por exemplo), ele entra antes no índice ou num índice do catálogo, e valorDe lê de lá.
 * Só regra; testes em tests/filtros-de-titulos.test.mjs.
 */

/* a década do ano ('2023', 2019, '1999-05-01'); antes de 1970 tudo junto; sem ano à parte */
export function decadaDe(ano) {
  const n = parseInt(String(ano ?? '').slice(0, 4), 10)
  if (!Number.isFinite(n) || n < 1800) return 'sem-ano'
  if (n < 1970) return 'antes-1970'
  return String(Math.floor(n / 10) * 10)
}
export function rotuloDaDecada(valor) {
  if (valor === 'sem-ano') return 'Sem ano'
  if (valor === 'antes-1970') return 'Antes de 1970'
  return Number(valor) < 2000 ? `Anos ${String(valor).slice(2)}` : `Anos ${valor}`
}
// a mais recente primeiro; "antes de 1970" e "sem ano" no fim
const pesoDaDecada = (v) => (v === 'sem-ano' ? -2 : v === 'antes-1970' ? -1 : Number(v))

export const FILTROS_DE_TITULOS = [
  { id: 'decada', rotulo: 'Ano', valorDe: (t) => decadaDe(t?.ano), rotuloDe: rotuloDaDecada, ordem: (a, b) => pesoDaDecada(b) - pesoDaDecada(a) },
]

/* o título passa? escolhidos: { [id do filtro]: [valores] } (vazio = não filtra) */
export function passaNosFiltros(titulo, escolhidos = {}, filtros = FILTROS_DE_TITULOS) {
  return filtros.every((f) => {
    const valores = escolhidos[f.id]
    return !valores?.length || valores.includes(f.valorDe(titulo))
  })
}

/*
 * As opções de cada filtro, com quantos títulos cada uma deixa (contando os OUTROS filtros já escolhidos, como as
 * lojas fazem). Só os filtros com 2+ opções. → [{ id, rotulo, opcoes: [{ valor, rotulo, total }] }]
 */
export function opcoesDosFiltros(titulos = [], escolhidos = {}, filtros = FILTROS_DE_TITULOS) {
  const saida = []
  for (const f of filtros) {
    const outros = { ...escolhidos, [f.id]: [] }
    const contagem = new Map()
    for (const t of titulos) {
      if (!passaNosFiltros(t, outros, filtros)) continue
      const v = f.valorDe(t)
      contagem.set(v, (contagem.get(v) || 0) + 1)
    }
    // a opção já escolhida fica, mesmo com 0 (para dar para desmarcar)
    for (const v of escolhidos[f.id] || []) if (!contagem.has(v)) contagem.set(v, 0)
    if (contagem.size < 2) continue
    const valores = [...contagem.keys()].sort(f.ordem || ((a, b) => String(a).localeCompare(String(b), 'pt-BR')))
    saida.push({ id: f.id, rotulo: f.rotulo, opcoes: valores.map((valor) => ({ valor, rotulo: f.rotuloDe(valor), total: contagem.get(valor) })) })
  }
  return saida
}

export const quantosEscolhidos = (escolhidos = {}) => Object.values(escolhidos).reduce((s, v) => s + (v?.length || 0), 0)
