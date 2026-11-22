/*
 * Admin → Análise → "Exportar": tudo o que a tela mostra num JSON só, para mandar de uma vez
 * (ao Claude, a quem for olhar o custo). Horários em Brasília e em texto, números crus.
 * O segredo do freio (a chave do endereço do aviso) nunca entra. Testes em tests/exportar-analise.test.mjs.
 */
const FUSO = 'America/Sao_Paulo'
const formato = new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
const quando = (ms) => (ms ? formato.format(new Date(ms)) : null) // "2026-11-22 10:28"

/* o nome do arquivo: analise-mustwatch-2026-11-22-1028.json */
export const nomeDaExportacao = (agora = Date.now()) => `analise-mustwatch-${quando(agora).replace(' ', '-').replace(':', '')}.json`

/* { resumo, horas, previa } do consumo; { funcoes, erros, storage } da análise; o freio → o objeto exportado */
export function montarExportacao({ resumo = null, horas = null, previa = null, analise = null, freio = null, agora = Date.now() } = {}) {
  const porHora = (lista = []) => lista.map((h) => ({ hora: quando(h.inicio), n: h.n }))
  const { chave: _segredo, ...freioSemChave } = freio || {}
  return {
    geradoEm: quando(agora),
    fuso: FUSO,
    firestore: resumo ? {
      hoje: { ...resumo.hoje, vira: quando(resumo.hoje?.vira) },
      mes: resumo.mes,
      porDia: resumo.porDia,
      ultimas24h: { leituras: porHora(horas?.leituras), gravacoes: porHora(horas?.gravacoes) },
    } : null,
    funcoes: analise?.funcoes ?? null,
    erros: analise?.erros ?? null,
    storage: analise?.storage ?? null,
    previaDasPaginas: previa,
    freioDeCusto: freio ? {
      ...freioSemChave,
      desde: quando(freioSemChave.desde),
      ultimo: freioSemChave.ultimo ? { ...freioSemChave.ultimo, em: quando(freioSemChave.ultimo.em) } : null,
    } : null,
  }
}
