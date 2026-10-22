/*
 * "Mandar este caso" na prévia da importação (ModalImportarDublagem.vue): o que deu errado numa
 * página da wiki (ou numa ficha colada) chega ao admin em Relatos, com o texto inteiro da página
 * e as linhas que não acharam o ator — para virar correção e teste. Só regra.
 * Testes em tests/caso-importacao.test.mjs.
 */
export const MAX_WIKITEXTO_CASO = 300000 // ~300 KB: as páginas da wiki ficam bem abaixo disso
export const MAX_LINHAS_CASO = 60

/* uma linha da prévia como estava na página: "Jim Henshaw/ Denny Delk (Wicket): Oberdan Júnior" */
export function linhaComoTexto(l = {}) {
  const atores = (l.linha?.originais?.length ? l.linha.originais : [l.linha?.original]).filter(Boolean).join(' / ')
  const personagem = l.linha?.personagem ? ` (${l.linha.personagem})` : ''
  const vozes = (l.dubladores || []).map((d) => d.nome).filter(Boolean).join(', ')
  return `${atores}${personagem}: ${vozes}`.slice(0, 300)
}

/*
 * → { texto, caso } para o relato (tipo "importacao")
 *   midia: { chave, titulo } · fonte: { titulo, url } da página (null: ficha colada)
 *   linhas: as da prévia · nota: o que a pessoa escreveu (opcional)
 */
export function montarCasoImportacao({ midia = {}, fonte = null, wikitexto = '', linhas = [], nota = '' } = {}) {
  const semAtor = linhas.filter((l) => l.situacao === 'sem-ator').map(linhaComoTexto).slice(0, MAX_LINHAS_CASO)
  const onde = fonte?.titulo ? `página "${fonte.titulo}"` : 'ficha colada'
  const resumo = [
    `Importação de ${midia.titulo || midia.chave || 'um título'} (${onde}).`,
    semAtor.length ? `${semAtor.length} ${semAtor.length === 1 ? 'linha ficou' : 'linhas ficaram'} sem ator no elenco do TMDB.` : '',
    String(nota || '').trim(),
  ].filter(Boolean).join(' ')
  return {
    texto: resumo.slice(0, 2000),
    caso: {
      chave: String(midia.chave || '').slice(0, 40),
      titulo: String(midia.titulo || '').slice(0, 200),
      pagina: String(fonte?.titulo || '').slice(0, 300),
      url: String(fonte?.url || '').slice(0, 500),
      wikitexto: String(wikitexto || '').slice(0, MAX_WIKITEXTO_CASO),
      semAtor,
    },
  }
}
