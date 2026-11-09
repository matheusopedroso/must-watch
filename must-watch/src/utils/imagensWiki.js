/*
 * As fotos de personagem da Dublagem Wiki: a resposta do imageinfo (prop=imageinfo, iiprop=url|size)
 * → Map(arquivo → endereço), já SEM as fotos pequenas demais. Algumas fichas usam miniaturas de 65×65
 * que ficam borradas nos cards (de 160 a 240px de largura): sem foto, o card mostra o pôster da obra.
 * Um lugar só para o app (services/dublagemWiki/api.js) e os scripts do GitHub Actions
 * (scripts/fichasDosPersonagens.mjs e refazerFotosPersonagens.mjs).
 */
export const FOTO_MINIMA = 180 // px no lado menor

/* "Arquivo:Luffy 1.png" → "Luffy 1.png" */
export const nomeDoArquivo = (a) => String(a || '').replace(/^(Arquivo|File|Imagem|Image):/i, '').trim()

/* os nomes, sem repetir, prontos para a consulta (de 50 em 50: o limite da wiki) */
export const nomesDosArquivos = (arquivos = []) => [...new Set((arquivos || []).map(nomeDoArquivo).filter(Boolean))]

/* pequena demais (sem o tamanho na resposta, passa: melhor uma foto que nenhuma) */
export function fotoPequena(info) {
  const largura = Number(info?.width)
  const altura = Number(info?.height)
  return largura > 0 && altura > 0 && Math.min(largura, altura) < FOTO_MINIMA
}

/*
 * A resposta de um lote → Map(arquivo do lote → { url, pequena }). A wiki devolve o título
 * normalizado ("File:Luffy_1.png" → "Arquivo:Luffy 1.png"): casa pelo nome sem prefixo.
 */
export function imagensDaResposta(dados, lote = []) {
  const achadas = new Map()
  const normalizados = new Map((dados?.query?.normalized || []).map((n) => [n.to, n.from]))
  for (const pagina of Object.values(dados?.query?.pages || {})) {
    const info = pagina?.imageinfo?.[0]
    if (!info?.url) continue
    const original = (normalizados.get(pagina.title) || pagina.title || '').replace(/^[^:]+:/, '')
    const achado = lote.find((n) => n === original || n.replace(/_/g, ' ') === original.replace(/_/g, ' '))
    if (achado) achadas.set(achado, { url: info.url, pequena: fotoPequena(info) })
  }
  return achadas
}

/* só as que servem: Map(arquivo → endereço) */
export const urlsBoas = (achadas) => new Map([...achadas].filter(([, v]) => !v.pequena).map(([k, v]) => [k, v.url]))

/* os parâmetros da consulta de um lote */
export const consultaDoLote = (lote) => ({ action: 'query', titles: lote.map((n) => `File:${n}`).join('|'), prop: 'imageinfo', iiprop: 'url|size' })
