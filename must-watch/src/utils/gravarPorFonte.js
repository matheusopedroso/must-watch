/*
 * A gravação da prévia única (22/12/2026, composables/useGravarImportacao.js): as linhas marcadas de cada fonte com
 * a ficha DELA — a voz do DubLanet fica na versão do DubLanet, a da wiki na da wiki. Fonte por fonte, na ordem da
 * prioridade (utils/previaUnica.js), cada ficha somada à de antes (entradasDaImportacao → juntarFichas); um
 * definirLote só depois. Testes: tests/previa-unica.test.mjs.
 *   fontes: [{ id, fonte, resultado: { ficha } }] (já na ordem) · montar: listaImportacao.js → entradasDaImportacao
 */

/* → { entradas, ficha (a final, ou null), vozesAdicionais (na 1ª fonte com linha marcada) } */
export function entradasPorFonte(selecionadas = [], fontes = [], padrao = null, fichaAtual = null, opcoesVozes = {}, montar) {
  const entradas = []
  let fichaAteAqui = fichaAtual
  let ficha = null
  let vozesAdicionais = null
  let vozesFeitas = false
  for (const f of fontes) {
    const daFonte = selecionadas.filter((l) => l.fonteId === f.id)
    if (!daFonte.length) continue
    const r = montar(daFonte, padrao, f.resultado?.ficha || null, fichaAteAqui, vozesFeitas ? {} : opcoesVozes)
    entradas.push(...r.entradas)
    if (r.ficha) ficha = fichaAteAqui = r.ficha
    if (!vozesFeitas) { vozesAdicionais = r.vozesAdicionais; vozesFeitas = true }
  }
  return { entradas, ficha, vozesAdicionais }
}

/* a fonte que a obra guarda (o crédito do topo): a da wiki se alguma linha dela entra; senão a da 1ª fonte com linha */
export function fonteDaObra(selecionadas = [], fontes = []) {
  const usadas = new Set(selecionadas.map((l) => l.fonteId))
  return (fontes.find((f) => f.id === 'wiki' && usadas.has('wiki')) || fontes.find((f) => usadas.has(f.id)) || fontes[0])?.fonte || null
}
