/*
 * Conferência das importações antigas (09/12/2026): até a correção de utils/correspondenciaWiki.js →
 * mesmoPersonagem, a linha "Mãe do Hae Sung" casava com o ator do Hae Sung; e, com duas linhas no mesmo
 * ator, a 2ª sobrescrevia a 1ª na obra (utils/gravacoesDublagem.js → juntarEntradasDoMesmoAtor). O rastro
 * que fica: o nome brasileiro do personagem gravado no ator descreve um PARENTE/RELAÇÃO de alguém
 * ("Mãe do Hae Sung", "Pai da Nora", "Hae Sung's Mom").
 *
 * A rotina de domingo lista os candidatos com as obras que já leu (0 leituras a mais, nada gravado). Nem
 * todo candidato é erro: o ator que FAZ a mãe também tem esse nome. Para confirmar, compare com o
 * personagem do ator no TMDB (scripts/conferirCasamentos.mjs): se lá é "Hae Sung", é o erro.
 * Testes em tests/suspeitos-casamento.test.mjs.
 */
const RELACAO_PT = /^(m[ãa]e|pai|irm[ãa]o?|filh[oa]|av[óôo]|vov[óôo]|tio|tia|amig[oa]|espos[ao]|marido|mulher|namorad[oa]|prim[oa]|sobrinh[oa]|net[oa]|cunhad[oa]|sogr[oa]|madrasta|padrasto|entead[oa]|noiv[oa]|ex-(mulher|marido|namorad[oa]|espos[ao]))\s+(d[oae]s?)\s+\S/i
const RELACAO_EN = /['’]s\s+(mom|mum|mother|dad|father|wife|husband|friend|brother|sister|son|daughter|boyfriend|girlfriend|grandma|grandmother|grandpa|grandfather|uncle|aunt)\b/i

export const pareceRelacao = (personagem) => {
  const t = String(personagem || '').trim()
  return Boolean(t) && (RELACAO_PT.test(t) || RELACAO_EN.test(t))
}

/*
 * docs: [{ id, dados }] ou snapshots do Firestore (dublagens/) → [{ chave, atorId, personagem, dubladores }]
 * Fica de fora o ator só do app e o de fora do elenco: neles o personagem veio da própria linha (não houve casamento).
 */
export function suspeitosDeCasamento(docs = [], max = 200) {
  const saida = []
  for (const d of docs) {
    const dados = (typeof d?.data === 'function' ? d.data() : d?.dados) || {}
    const chave = dados.chave || d?.id
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      if (!valor || valor.local || valor.foraDoElenco || !pareceRelacao(valor.personagem)) continue
      if (saida.length >= max) return saida
      saida.push({ chave, atorId, personagem: String(valor.personagem).slice(0, 120), dubladores: (valor.lista || []).map((x) => x?.nome).filter(Boolean).slice(0, 4) })
    }
  }
  return saida
}
