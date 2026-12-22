/*
 * Os trabalhos de um dublador no formato da API privada (v1): /api/v1/voice_actor/{id}?page=N
 * (cloudflare/borda.js → apiDublagem). Uma página = uma parte do índice (dubladores/{id}/partes/{n},
 * utils/indiceCompacto.js); o dublador não dividido tem uma página só. Medição de 21/12: o Mauro Ramos
 * inteiro (3 partes, 2.210 obras) gasta ~14 ms de CPU, acima dos 10 ms do Worker grátis; uma parte, ~3 ms.
 * Como a rota da obra (utils/dublagemParaApi.js): só ids e o que é NOSSO — título, nome do ator,
 * personagem, pôster e fotos (vindos do TMDB) ficam de fora; quem consome busca no TMDB pelo id.
 *   doc: dubladores/{id} convertido · obras: as entradas desta página (do documento ou da parte)
 * Sem imports com "@": o Worker empacota. Testes em tests/dublador-para-api.test.mjs.
 */
import { entradaExpandida } from './indiceCompacto.js'

const FONTE = { wiki: 'dublagem_wiki', dublanet: 'dublanet', anilist: 'anilist', ficha: 'ficha', manual: 'manual' }
const texto = (v) => (v === undefined || v === null || v === '' ? null : String(v))
const lista = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined && x !== '') : [])
const tipoDaApi = (tipo) => (tipo === 'serie' ? 'tv' : 'movie')
const estudiosDe = (e) => (lista(e?.estudios).length ? lista(e.estudios).map(String) : (e?.estudio ? [String(e.estudio)] : []))
const pessoa = (id) => (/^\d+$/.test(String(id ?? '')) ? { tmdb_id: Number(id), mw_id: null } : { tmdb_id: null, mw_id: texto(id) })
// "só o personagem" (sem ator: pessoaLocal.js): actor null e o personagem da dublagem (nosso, da wiki), que é o que identifica o papel
const soPersonagem = (id) => String(id ?? '').startsWith('mw-personagem-')

export function dubladorParaApi(doc = {}, { id, pagina = 1, totalPaginas = 1, obras = {} } = {}) {
  const works = []
  for (const [chave, entrada] of Object.entries(obras && typeof obras === 'object' ? obras : {})) {
    const e = entradaExpandida(chave, entrada)
    if (!e || !/^(filme|serie)$/.test(e.tipo) || !Number(e.id)) continue
    works.push({
      media_type: tipoDaApi(e.tipo), id: Number(e.id),
      ...(soPersonagem(e.atorId) ? { actor: null, character: texto(e.personagem) } : { actor: pessoa(e.atorId) }),
      studios: estudiosDe(e), seasons: lista(e.temporadas), note: texto(e.observacao),
      dubbing_year: Number(e.anoDublagem) || null, source: FONTE[e.origem] || 'manual',
    })
  }
  const vozes = pagina === 1 && doc?.vozesAdicionais && typeof doc.vozesAdicionais === 'object' ? Object.values(doc.vozesAdicionais) : []
  return {
    id: String(id), ...pessoa(id), name: texto(doc?.nome),
    deceased: Boolean(doc?.falecido), active: doc?.emAtividade === undefined ? null : Boolean(doc.emAtividade),
    page: pagina, total_pages: totalPaginas,
    works,
    additional_voices: vozes.filter((v) => /^(filme|serie)$/.test(v?.tipo) && Number(v?.id))
      .map((v) => ({ media_type: tipoDaApi(v.tipo), id: Number(v.id), studios: estudiosDe(v) })),
  }
}
