/*
 * As listas do admin sobre os dubladores (Completar dubladores e Biografias em lote), montadas a partir
 * do índice da Busca (indices/dubladoresBusca → utils/indiceBusca.js → lerIndiceBusca) e dos
 * complementos (pessoas/{id}) — sem ler dubladores/ inteira. Funções puras: o banco fica em
 * services/firebase/pessoas.js. Testes em tests/listas-admin-dubladores.test.mjs.
 *
 *   dubladores:   [{ id, nome, obras }]  (o índice; obras = nº de títulos)
 *   complementos: Map id → dados de pessoas/{id}
 */

// campos que a wiki pode preencher; perfilDublagem: o perfil profissional
export const CAMPOS_PERFIL_WIKI = ['foto', 'biografia', 'nascimento', 'localNascimento', 'situacao', 'perfilDublagem']

const nomeDe = (dublador, complemento) => String(complemento?.nome || dublador?.nome || '').trim().slice(0, 120)
const porObras = (a, b) => b.obras - a.obras || a.nome.localeCompare(b.nome, 'pt-BR')

/* Completar dubladores → [{ id, nome, faltando: [campos], obras }], quem tem mais obras primeiro */
export function dubladoresIncompletos(dubladores = [], complementos = new Map()) {
  const lista = []
  for (const d of dubladores) {
    if (!d?.id) continue
    const complemento = complementos.get(String(d.id)) || {}
    const nome = nomeDe(d, complemento)
    if (!nome) continue
    const faltando = CAMPOS_PERFIL_WIKI.filter((c) => !complemento[c])
    // falecido sem a data: a wiki pode ter ao menos o ano (o "Em memória" mostra)
    if (complemento.situacao === 'falecido' && !complemento.falecimento) faltando.push('falecimento')
    // sem o código do Wikidata: também entra (é ele que traz os links e avisa de falecimento)
    if (!complemento.wikidata) faltando.push('wikidata')
    if (!faltando.length) continue
    lista.push({ id: String(d.id), nome, faltando, obras: Number(d.obras) || 0 })
  }
  return lista.sort(porObras)
}

/* Biografias em lote, 1ª etapa → [{ id, nome, local, biografia, origemBiografia, obras }] (sem as obras ainda) */
export function dubladoresParaDescricao(dubladores = [], complementos = new Map()) {
  const lista = []
  for (const d of dubladores) {
    if (!d?.id || !(Number(d.obras) > 0)) continue
    const id = String(d.id)
    const complemento = complementos.get(id) || {}
    const nome = nomeDe(d, complemento)
    if (!nome) continue
    lista.push({
      id,
      nome,
      local: id.startsWith('mw-'),
      biografia: String(complemento.biografia || ''),
      origemBiografia: complemento.origemBiografia || null,
      obras: Number(d.obras) || 0,
    })
  }
  return lista.sort(porObras)
}

/* Biografias em lote, 2ª etapa: as obras de um documento de dubladores/ (já expandido), sem repetir a obra */
export function obrasParaDescricao(dublador = {}) {
  const obras = dublador.obras && typeof dublador.obras === 'object' ? Object.values(dublador.obras) : []
  return obras
    .filter((o) => o?.chave && o?.titulo)
    .map((o) => ({
      chave: o.chave, tipo: o.tipo, titulo: o.titulo, ano: o.ano || null,
      atorNome: o.atorNome || null, personagem: o.personagem || null, estudio: o.estudio || null,
    }))
}

/*
 * Quem recebe texto, pelos filtros da tela (antes de ter as obras): biografia escrita à mão nunca entra.
 * filtros: { semBiografia, daWiki, gerada, comTmdb }
 */
export function entraNaDescricao(d, { semBiografia = true, daWiki = true, gerada = false, comTmdb = false } = {}) {
  if (!comTmdb && !d.local) return false
  if (!d.biografia) return semBiografia
  if (d.origemBiografia === 'wiki') return daWiki
  if (d.origemBiografia === 'gerada') return gerada
  return false // manual ou sem origem conhecida
}
