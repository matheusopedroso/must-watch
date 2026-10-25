/*
 * A grade de notas dos episódios (components/titulo/ModalNotasEpisodios.vue): uma coluna por
 * temporada, uma linha por episódio, cada nota pintada pela faixa dela, e a média de cada
 * temporada embaixo. Só regra; testes em tests/notas-episodios.test.mjs.
 *
 * Episódio que ainda não foi ao ar, ou com poucos votos (a nota de 2 pessoas engana; só o TMDB
 * manda a contagem), fica sem nota ("—") e não entra na média. Especiais (temporada 0) ficam de fora.
 */
export const MIN_VOTOS = 5

/* as faixas, da melhor para a pior; a cor fica no CSS (--nota-<id>) */
export const FAIXAS_NOTA = [
  { id: 'absoluto', rotulo: 'Obra-prima', minimo: 9.3 },
  { id: 'incrivel', rotulo: 'Incrível', minimo: 8.8 },
  { id: 'otimo', rotulo: 'Ótimo', minimo: 8 },
  { id: 'bom', rotulo: 'Bom', minimo: 7 },
  { id: 'mediano', rotulo: 'Mediano', minimo: 6 },
  { id: 'ruim', rotulo: 'Ruim', minimo: 0 },
]

export const faixaDaNota = (nota) => (nota === null || nota === undefined || Number.isNaN(Number(nota))
  ? null
  : FAIXAS_NOTA.find((f) => Number(nota) >= f.minimo)?.id || 'ruim')

const umaCasa = (n) => Math.round(n * 10) / 10

/*
 * temporadas: [{ numero, episodios: [{ numero, nota, votos, data, nome }] }] (services/tmdb/series.js)
 *   → { temporadas: [{ numero, episodios: [{ numero, nome, nota, faixa }], media, faixaMedia }], linhas }
 * `linhas`: quantas linhas a grade tem (a temporada mais longa).
 */
export function gradeDeNotas(temporadas, hoje = new Date().toISOString().slice(0, 10)) {
  const lista = (temporadas || [])
    .filter((t) => Number(t?.numero) > 0 && t.episodios?.length)
    .sort((a, b) => a.numero - b.numero)
    .map((t) => {
      const episodios = [...t.episodios]
        .sort((a, b) => a.numero - b.numero)
        .map((e) => {
          // `votos` null = a fonte não manda a contagem (o IMDb, pelo OMDb): vale a nota
          const votosOk = e.votos === null || e.votos === undefined || Number(e.votos) >= MIN_VOTOS
          const valeu = (!e.data || e.data <= hoje) && votosOk && Number(e.nota) > 0
          const nota = valeu ? umaCasa(Number(e.nota)) : null
          return { numero: e.numero, nome: e.nome || '', nota, faixa: faixaDaNota(nota) }
        })
      const comNota = episodios.filter((e) => e.nota !== null)
      const media = comNota.length ? umaCasa(comNota.reduce((s, e) => s + e.nota, 0) / comNota.length) : null
      return { numero: t.numero, episodios, media, faixaMedia: faixaDaNota(media) }
    })
  return { temporadas: lista, linhas: Math.max(0, ...lista.map((t) => t.episodios.length)) }
}
