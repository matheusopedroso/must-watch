/*
 * Vozes adicionais da obra ("Outras vozes" da ficha / DubLanet, "Vozes adicionais" da wiki): os
 * dubladores que fizeram vozes sem personagem nem ator no elenco. Ficam num campo próprio da obra,
 * fora dos atores (que são do TMDB):
 *   dublagens/{obra}.vozesAdicionais → [{ id, local, nome, foto, estudio, versoes, origem }]
 * Aparecem na aba "Vozes adicionais" do Elenco (components/titulo/AbaElenco.vue). A importação
 * SOMA às que já estavam (pela pessoa), como a ficha (utils/fichaDublagem.js → juntarFichas).
 * Só regra; testes em tests/vozes-adicionais.test.mjs.
 */
import { idLocalDe } from '@/utils/pessoaLocal'
import { origemValida } from '@/utils/origemDublagem'
import { limparVersoesDoDublador, trocarIdsDasVersoes } from '@/utils/versoesDublagem'

export const MAX_VOZES_ADICIONAIS = 80
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
const idTmdb = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

/* a mesma pessoa, com ou sem TMDB (a mesma conta do resto da dublagem) */
export const pessoaDaVoz = (v) => (idTmdb(v?.id) ? `t${idTmdb(v.id)}` : `l${v?.local || idLocalDe(v?.nome) || ''}`)

/* uma voz no formato gravado (sem nome, não entra) */
export function limparVoz(v = {}) {
  const nome = texto(v.nome, 120)
  if (!nome) return null
  const id = idTmdb(v.id)
  return {
    id,
    local: id ? null : (texto(v.local, 120) || idLocalDe(nome)),
    nome,
    foto: texto(v.foto, 300),
    estudio: texto(v.estudio, 120),
    versoes: limparVersoesDoDublador(v.versoes),
    origem: origemValida(v.origem),
    nota: texto(v.nota, 80), // os episódios da ficha ("ep. 1-2, 7-9"), à parte do nome
  }
}

export const limparVozes = (lista) => (Array.isArray(lista) ? lista : []).map(limparVoz).filter(Boolean).slice(0, MAX_VOZES_ADICIONAIS)

/*
 * As vozes que já estavam + as que vieram na importação (pela pessoa: não repete). Os ids de versão
 * das que vieram são os da ficha importada → `mapa` leva aos da ficha final; ficha de uma versão só
 * (`unica`) = todas nela. Quem já estava ganha a versão nova (fez vozes nas duas dublagens).
 */
export function juntarVozes(atuais = [], novas = [], { mapa = null, unica = null } = {}) {
  const versoesDaNova = (v) => {
    if (!mapa) return limparVersoesDoDublador(v.versoes)
    const ids = trocarIdsDasVersoes(v.versoes, mapa)
    return ids.length ? ids : unica ? [unica] : []
  }
  const saida = limparVozes(atuais)
  const indice = new Map(saida.map((v, i) => [pessoaDaVoz(v), i]))
  for (const bruta of novas || []) {
    const v = limparVoz(bruta)
    if (!v) continue
    const versoes = versoesDaNova({ ...bruta, versoes: v.versoes })
    const i = indice.get(pessoaDaVoz(v))
    if (i === undefined) {
      if (saida.length >= MAX_VOZES_ADICIONAIS) continue
      indice.set(pessoaDaVoz(v), saida.push({ ...v, versoes }) - 1)
      continue
    }
    const atual = saida[i]
    saida[i] = {
      ...atual,
      foto: atual.foto || v.foto,
      estudio: atual.estudio || v.estudio,
      nota: v.nota || atual.nota || null,
      // sem versão marcada valia para todas: continua assim
      versoes: atual.versoes.length && versoes.length ? [...new Set([...atual.versoes, ...versoes])].sort() : (atual.versoes.length ? atual.versoes : []),
    }
  }
  return saida
}

/* tirar uma voz (admin, na aba): pela pessoa */
export const semAVoz = (vozes = [], pessoa) => limparVozes(vozes).filter((v) => pessoaDaVoz(v) !== pessoa)

/*
 * O que aparece embaixo do nome na aba: com mais de uma dublagem na ficha, a(s) versão(ões) da voz
 * (versoes = versoesParaExibir da ficha: [{ id, rotulo }]); senão, o estúdio, ou "Vozes adicionais" — e os
 * episódios da ficha (voz.nota), quando ela diz.
 */
export function legendaDaVoz(v, versoes = []) {
  let base = v?.estudio || 'Vozes adicionais'
  if (versoes.length > 1 && v?.versoes?.length) {
    const rotulos = versoes.filter((x) => v.versoes.includes(x.id)).map((x) => x.rotulo)
    if (rotulos.length) base = rotulos.join(' · ')
  }
  // os episódios da ficha, quando ela diz ("Delart · ep. 1-2, 7-9")
  return v?.nota ? `${base} · ${v.nota}` : base
}

/*
 * "Vincular a um personagem" (admin, na aba): a voz adicional vira dubladora de um ator do elenco.
 * → a lista do ator com a pessoa no fim (já estava: a lista volta igual), com o estúdio e a versão
 *   que ela tinha nas vozes adicionais.
 */
export function listaComAVoz(lista = [], voz = {}) {
  const v = limparVoz(voz)
  if (!v) return lista
  if (lista.some((d) => pessoaDaVoz(d) === pessoaDaVoz(v))) return lista
  return [...lista, { id: v.id, local: v.local, nome: v.nome, foto: v.foto, estudio: v.estudio, temporadas: [], versoes: v.versoes, origem: v.origem || 'manual' }]
}

/*
 * "Transferir dublagens" / "Juntar com…" / "Não é dublador" (admin): a voz adicional de `origem`
 * (pessoaDaVoz: 't123' ou 'lmw-nome') passa a ser de `destino` ({ id, local, nome, foto }), com o
 * estúdio e as versões que tinha. Se o destino já estava na lista, as duas viram uma (versões
 * somadas; sem versão marcada valia para todas e continua assim).
 * → { vozes, mudou }
 */
export function trocarPessoaNasVozes(vozes = [], origem, destino = {}) {
  const lista = limparVozes(vozes)
  const i = lista.findIndex((v) => pessoaDaVoz(v) === origem)
  const nova = i < 0 ? null : limparVoz({ ...lista[i], id: destino.id, local: destino.id ? null : destino.local, nome: destino.nome, foto: destino.foto || null })
  if (!nova || pessoaDaVoz(nova) === origem) return { vozes: lista, mudou: false }
  const j = lista.findIndex((v) => pessoaDaVoz(v) === pessoaDaVoz(nova))
  if (j < 0) {
    lista[i] = nova
    return { vozes: lista, mudou: true }
  }
  const jaEstava = lista[j]
  lista[j] = {
    ...jaEstava,
    foto: jaEstava.foto || nova.foto,
    estudio: jaEstava.estudio || nova.estudio,
    versoes: jaEstava.versoes.length && nova.versoes.length ? [...new Set([...jaEstava.versoes, ...nova.versoes])].sort() : [],
  }
  return { vozes: lista.filter((_, k) => k !== i), mudou: true }
}
