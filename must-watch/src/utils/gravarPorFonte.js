/*
 * A gravação da prévia única (22/12/2026, composables/useGravarImportacao.js): as linhas marcadas de cada fonte com
 * a ficha DELA — a voz do DubLanet fica na versão do DubLanet, a da wiki na da wiki. Fonte por fonte, na ordem da
 * prioridade (utils/previaUnica.js), cada ficha somada à de antes (entradasDaImportacao → juntarFichas); um
 * definirLote só depois. Testes: tests/previa-unica.test.mjs.
 *   fontes: [{ id, fonte, resultado: { ficha } }] (já na ordem) · montar: listaImportacao.js → entradasDaImportacao
 */

/*
 * → { entradas, ficha (a final, ou null), vozesAdicionais (a lista final, ou null) }
 *   padraoDe(fonteId): o estúdio padrão DAQUELA fonte (o da wiki não vai para as vozes do DubLanet)
 *   vozes: as vozes adicionais escolhidas, cada uma com o fonteId de onde veio (sem ele: a 1ª fonte)
 * As vozes de cada fonte vão com a ficha dela; a lista vai somando (vozesAtuais da seguinte = a de antes).
 */
export function entradasPorFonte(selecionadas = [], fontes = [], padraoDe = () => null, fichaAtual = null, { vozes = [], vozesAtuais = [] } = {}, montar) {
  const entradas = []
  let fichaAteAqui = fichaAtual
  let ficha = null
  let vozesAteAqui = vozesAtuais
  let vozesAdicionais = null
  const fonteDaVoz = (v) => (fontes.some((x) => x.id === v.fonteId) ? v.fonteId : fontes[0]?.id)
  for (const f of fontes) {
    const daFonte = selecionadas.filter((l) => l.fonteId === f.id)
    const vozesDaFonte = vozes.filter((v) => fonteDaVoz(v) === f.id)
    if (!daFonte.length && !vozesDaFonte.length) continue
    const r = montar(daFonte, padraoDe(f.id), f.resultado?.ficha || null, fichaAteAqui, { vozes: vozesDaFonte, vozesAtuais: vozesAteAqui })
    entradas.push(...r.entradas)
    if (r.ficha) ficha = fichaAteAqui = r.ficha
    if (r.vozesAdicionais) vozesAdicionais = vozesAteAqui = r.vozesAdicionais
  }
  return { entradas, ficha, vozesAdicionais }
}

/* a fonte que a obra guarda (o crédito do topo): a da wiki se alguma linha dela entra; senão a da 1ª fonte com linha */
export function fonteDaObra(selecionadas = [], fontes = []) {
  const usadas = new Set(selecionadas.map((l) => l.fonteId))
  return (fontes.find((f) => f.id === 'wiki' && usadas.has('wiki')) || fontes.find((f) => usadas.has(f.id)) || fontes[0])?.fonte || null
}
