/*
 * Índice de busca de dubladores (indices/dubladoresBusca), formato compacto (versão 2):
 *   { versao: 2, dados: texto JSON de { id: [nome, foto, nº de títulos, [estúdios], [títulos]] } }
 * É o documento que mais cresce (um item por dublador, limite de 1 MB), então cada item
 * leva só o que a Busca e a tela /dubladores mostram:
 *   - foto do TMDB sem "/" e ".jpg" ("/abc.jpg" → "abc"); link de outro site fica inteiro
 *   - até 2 estúdios (o 1º é o principal, que a Busca mostra) e 2 títulos de até 40 letras
 * O formato antigo ([nome, foto, obras, estúdio, [títulos], [estúdios]]) continua sendo lido.
 */
const MAX_ESTUDIOS = 2
const MAX_TITULOS = 2
const MAX_TITULO = 40

export const compactarFoto = (foto) => {
  const m = /^\/([A-Za-z0-9_-]+)\.jpg$/.exec(String(foto || ''))
  return m ? m[1] : foto || null
}
export const expandirFoto = (foto) => (!foto ? null : /^[A-Za-z0-9_-]+$/.test(foto) ? `/${foto}.jpg` : foto)

const cortar = (texto, max) => {
  const t = String(texto || '').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

// lista: [{ id, nome, foto, obras, titulos: [], estudios: [] }] → objeto para JSON
export function montarIndiceBusca(lista = []) {
  const pessoas = {}
  for (const d of lista) {
    if (!d?.id || !d?.nome) continue
    pessoas[d.id] = [
      String(d.nome).slice(0, 120),
      compactarFoto(d.foto),
      Number(d.obras) || 0,
      (d.estudios || []).filter(Boolean).slice(0, MAX_ESTUDIOS).map((e) => cortar(e, 60)),
      (d.titulos || []).filter(Boolean).slice(0, MAX_TITULOS).map((t) => cortar(t, MAX_TITULO)),
    ]
  }
  return pessoas
}

// documento lido → [{ id, nome, foto, obras, estudio, titulos, estudios }]
export function lerIndiceBusca(doc) {
  let pessoas = {}
  try {
    pessoas = typeof doc?.dados === 'string' ? JSON.parse(doc.dados) : doc?.pessoas || {} // pessoas: formato bem antigo
  } catch { pessoas = {} }
  const lista = (v) => (Array.isArray(v) ? v : [])
  const v2 = Number(doc?.versao) === 2
  return Object.entries(pessoas).map(([id, item]) => {
    const [nome, foto, obras] = item
    const estudios = v2 ? lista(item[3]) : (lista(item[5]).length ? lista(item[5]) : (item[3] ? [item[3]] : []))
    const titulos = lista(item[4])
    return { id, nome, foto: expandirFoto(foto), obras: Number(obras) || 0, estudio: estudios[0] || null, titulos, estudios }
  })
}
