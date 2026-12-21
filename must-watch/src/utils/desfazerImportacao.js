/*
 * Desfazer importação (21/12/2026): antes de gravar, o "retrato" do que a importação vai mexer — a lista de
 * dubladores de cada ator tocado (vazia também), as vozes adicionais, a ficha e a revisão. O "Desfazer" (no
 * aviso, components/ModalImportarDublagem.vue) grava esse retrato de volta pelo MESMO caminho da importação
 * (dublagens.definirLote, que acerta os índices dos dubladores; salvarVozesAdicionais; salvarFicha) — sem
 * documento extra no banco. Fica de fora: pendências e nomes aprendidos (não mudam o que aparece).
 * Testes em tests/desfazer-importacao.test.mjs.
 */
const copia = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)))

/* entradas: as da importação ([{ ator, lista }]); dubladoresDe(chave, atorId): o que está gravado agora */
export function retratoAntes(chave, entradas = [], { dubladoresDe = () => [], vozes = [], ficha = null, revisao = null } = {}) {
  const vistos = new Set()
  const atores = []
  for (const e of entradas) {
    if (!e?.ator?.id || vistos.has(String(e.ator.id))) continue
    vistos.add(String(e.ator.id))
    atores.push({ ator: copia(e.ator), lista: copia(dubladoresDe(chave, e.ator.id) || []) })
  }
  return { chave, atores, vozes: copia(vozes || []), ficha: copia(ficha), revisao: revisao?.status || null }
}

/* → o que gravar para voltar: definirLote(chave, entradas, obra, extras) */
export function planoDeDesfazer(retrato) {
  return {
    entradas: retrato.atores.map((a) => ({ ator: a.ator, lista: a.lista })),
    extras: retrato.revisao ? { revisao: retrato.revisao } : {},
  }
}

export const mudouAlgo = (antes, agora) => JSON.stringify(antes ?? null) !== JSON.stringify(agora ?? null)
