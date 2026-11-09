/*
 * Os personagens de uma obra, cada um com as vozes brasileiras dele — a base da página do personagem
 * (views/PersonagemView.vue, /personagem/:tipo/:id/:slug).
 *
 * Vem do elenco (TMDB) e da dublagem já carregada (dublagens/{obra}.atores): o personagem do ator
 * (o nome brasileiro da ficha, quando há; senão o do crédito, sem "(voz)") com os dubladores DELE, e
 * cada outro papel do mesmo ator (anime: a seiyū da Nami também faz o Gonbe) como personagem à parte
 * (utils/papelDublador.js → gruposPorPapel). O mesmo personagem em dois atores (o Luffy e o Luffy
 * criança têm nomes diferentes; dois atores com o MESMO nome viram um só) junta atores e vozes.
 * Nenhuma leitura: só regra. Testes em tests/personagens-da-obra.test.mjs.
 */
import { gruposPorPapel } from '@/utils/papelDublador'
import { paraSlug } from '@/utils/texto'
import { idDaPessoa } from '@/utils/pessoaLocal'

/* "Nami (voz)" → "Nami" */
export const limparPersonagem = (texto) => String(texto || '')
  .replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, ' ')
  .replace(/\s+/g, ' ').trim()

// papéis que não são personagem (o próprio ator, figuração)
const NAO_PERSONAGEM = /^(ele|ela|eles|elas|si) mesm[oa]s?$|^(self|himself|herself|themselves)$|^vozes adicionais$|^voz$|^v[aá]rias vozes$/i

export const slugPersonagem = (nome) => paraSlug(limparPersonagem(nome)).slice(0, 80)

/* o endereço da página do personagem (null quando não dá para montar) */
export function rotaPersonagem(obra, nome) {
  const slug = slugPersonagem(nome)
  const [tipoChave, idChave] = String(obra?.chave || '').split(':')
  const tipo = obra?.tipo || tipoChave
  const id = obra?.id ?? idChave
  if (!slug || !['filme', 'serie'].includes(tipo) || !id) return null
  return { name: 'personagem', params: { tipo, id: String(id), slug } }
}

const chaveVoz = (d) => idDaPessoa(d) || `nome:${String(d?.nome || '').toLowerCase()}`

/*
 *   elenco         [{ id, nome, foto, personagem }] (principais e demais do TMDB)
 *   dubladoresDe   (ator) → a lista de dubladores dele nesta obra
 *   personagemDe   (ator) → o nome brasileiro do personagem (ficha) ou null
 * → [{ slug, nome, original, atores: [{ id, nome, foto, personagem }], dubladores: [...], imagem, outroPapel }]
 *   na ordem do elenco; só quem tem pelo menos uma voz
 */
export function personagensDaObra(elenco = [], dubladoresDe = () => [], personagemDe = () => null) {
  const porSlug = new Map()
  const vistosAtores = new Set()
  const juntar = ({ nome, original, ator, dubladores, outroPapel }) => {
    const limpo = limparPersonagem(nome)
    const slug = slugPersonagem(limpo)
    if (!slug || !dubladores.length || NAO_PERSONAGEM.test(limpo)) return
    const atual = porSlug.get(slug) || { slug, nome: limpo, original: '', atores: [], dubladores: [], imagem: null, outroPapel }
    if (original && !atual.original && limparPersonagem(original) !== limpo) atual.original = limparPersonagem(original)
    if (!atual.atores.some((a) => String(a.id) === String(ator.id))) atual.atores.push(ator)
    const vozes = new Set(atual.dubladores.map(chaveVoz))
    for (const d of dubladores) if (!vozes.has(chaveVoz(d))) { vozes.add(chaveVoz(d)); atual.dubladores.push(d) }
    atual.imagem ||= atual.dubladores.find((d) => d?.imagem)?.imagem || null
    atual.outroPapel = atual.outroPapel && outroPapel // é personagem principal de alguém: não é "outro papel"
    porSlug.set(slug, atual)
  }
  for (const a of elenco || []) {
    if (!a?.id || vistosAtores.has(String(a.id))) continue
    vistosAtores.add(String(a.id))
    const lista = dubladoresDe(a) || []
    if (!lista.length) continue
    const brasileiro = personagemDe(a)
    const nomeDoAtor = brasileiro || a.personagem
    const ator = { id: a.id, nome: a.nome, foto: a.foto || null, personagem: limparPersonagem(nomeDoAtor) }
    const { principal, outros } = gruposPorPapel(lista, { personagem: nomeDoAtor, personagemOriginal: a.personagem })
    juntar({ nome: nomeDoAtor, original: brasileiro ? a.personagem : '', ator, dubladores: principal, outroPapel: false })
    for (const g of outros) juntar({ nome: g.papel, ator, dubladores: g.dubladores, outroPapel: true })
  }
  return [...porSlug.values()]
}

/* os outros personagens dos mesmos atores originais (Akemi Okamura: Nami → Aphelandra, Sū, Gonbe) */
export function outrosDosAtores(personagens = [], atual) {
  if (!atual) return []
  const ids = new Set(atual.atores.map((a) => String(a.id)))
  return personagens.filter((p) => p.slug !== atual.slug && p.atores.some((a) => ids.has(String(a.id))))
}

/*
 * Os personagens que um dublador fez (a seção "Personagens" da página dele e a aba no "Ver tudo"):
 * de `titulos` (composables/useDublagemDaPessoa.js — por obra, com os atores, o personagem de cada um
 * e a foto do personagem). UM card por personagem: o mesmo personagem em várias obras (o Goku de
 * Dragon Ball Daima, Z Kai e Super Hero) vira um só, com as obras juntas; "Son Goku / Son Gohan
 * (infância)" conta como Son Goku (o primeiro nome antes da barra). O nome mostrado é o mais curto;
 * a foto, a primeira de personagem que houver; a obra de destino, a primeira com foto (senão a
 * primeira). Os com foto primeiro, depois na ordem das obras.
 * → [{ chave, nome, nomeNaObra, imagem, atorFoto, atorNome, voz, obra, obras: [obra] }]
 *   voz: papel de voz (o crédito do TMDB diz "(voz)": animação) — sem a foto do personagem, o card mostra
 *   o pôster da obra, não o rosto do dublador original (cardDoPersonagem)
 *   (o card abre rotaPersonagem(obra, nomeNaObra): o nome como está naquela obra)
 */
const chaveDoPersonagem = (nome) => paraSlug(limparPersonagem(String(nome || '').split(/\s+\/\s+/)[0]).replace(/\s*\([^)]*\)\s*/g, ' '))

export function personagensDoDublador(titulos = []) {
  const porPersonagem = new Map()
  for (const t of titulos || []) {
    for (const a of t?.atores || []) {
      const nome = limparPersonagem(a?.personagem)
      const chave = chaveDoPersonagem(nome)
      if (!slugPersonagem(nome) || !chave || NAO_PERSONAGEM.test(nome)) continue
      const obra = { chave: t.chave, tipo: t.tipo, id: t.id, titulo: t.titulo, ano: t.ano, poster: t.poster || null }
      const imagem = a.personagemImagem || null
      const voz = /\((?:voz|voice)\)/i.test(String(a?.personagem || ''))
      const atual = porPersonagem.get(chave)
      if (!atual) {
        porPersonagem.set(chave, { chave, nome, nomeNaObra: nome, imagem, atorFoto: a.foto || null, atorNome: a.nome || '', voz, obra, obras: [obra], atores: new Set([String(a.id)]) })
        continue
      }
      atual.voz ||= voz
      atual.atores.add(String(a.id))
      if (!atual.obras.some((o) => o.chave === obra.chave)) atual.obras.push(obra)
      if (nome.length < atual.nome.length) atual.nome = nome
      // a primeira foto de personagem que aparecer: a página aberta é a dessa obra
      if (!atual.imagem && imagem) Object.assign(atual, { imagem, obra, nomeNaObra: nome })
      atual.atorFoto ||= a.foto || null
    }
  }
  const lista = juntarParecidos([...porPersonagem.values()])
  return [...lista.filter((p) => p.imagem), ...lista.filter((p) => !p.imagem)].map(({ atores: _atores, ...p }) => p)
}

/*
 * O mesmo personagem com nomes diferentes em cada obra (Sailor Moon: 'Usagi "Chibiusa" Tsukino' e
 * 'Chibiusa Tsukino / Sailor Chibi Moon'): junta quando é o MESMO ator original e os nomes dividem 2+
 * palavras (ou um contém todas as do outro). Uma palavra só não basta: a Usagi Tsukino e a Chibiusa
 * Tsukino (mãe e filha, cada uma com a sua seiyū) só dividem o sobrenome.
 */
const PARADAS_NOME = new Set(['de', 'da', 'do', 'das', 'dos', 'the', 'of', 'and', 'e', 'sailor', 'jovem', 'crianca', 'adulto', 'adulta', 'young', 'old', 'velho'])
const palavrasDoPersonagem = (nome) => new Set(paraSlug(nome).split('-').filter((w) => w.length >= 3 && !PARADAS_NOME.has(w)))
function mesmoPersonagem(a, b) {
  if (![...a.atores].some((id) => b.atores.has(id))) return false
  const pa = palavrasDoPersonagem(a.nome)
  const pb = palavrasDoPersonagem(b.nome)
  if (!pa.size || !pb.size) return false
  const comuns = [...pa].filter((w) => pb.has(w)).length
  return comuns >= 2 || comuns === Math.min(pa.size, pb.size)
}
function juntarParecidos(lista) {
  const saida = []
  for (const p of lista) {
    const igual = saida.find((q) => mesmoPersonagem(q, p))
    if (!igual) { saida.push(p); continue }
    for (const o of p.obras) if (!igual.obras.some((x) => x.chave === o.chave)) igual.obras.push(o)
    for (const id of p.atores) igual.atores.add(id)
    if (p.nome.length < igual.nome.length && !igual.imagem) igual.nome = p.nome
    if (!igual.imagem && p.imagem) Object.assign(igual, { imagem: p.imagem, obra: p.obra, nomeNaObra: p.nomeNaObra, nome: p.nome })
    igual.voz ||= p.voz
  }
  return saida
}

/*
 * A foto do card de um personagem (utils acima → personagensDoDublador): a do personagem; sem ela, o
 * pôster da obra. O rosto do ator original confundia em animação (a seiyū com o nome "Son Goku"
 * embaixo), e a marca "(voz)" do TMDB não vem em todo anime para separar animação de live-action.
 */
export const fotoDoCard = (p) => p?.imagem || p?.obra?.poster || ''

/*
 * Os personagens dublados num estúdio (a faixa "Personagens" da página do estúdio e a aba do "Ver
 * tudo"), do resumo que a página já leu (utils/resumoEstudio.js: os papéis de cada dublador em cada
 * obra). As mesmas regras de personagensDoDublador (um card por personagem, nomes diferentes do mesmo
 * personagem juntos); o "ator" é o nome do ator original (o resumo não guarda o id). Os mais
 * marcantes primeiro: com foto, e entre eles os que voltam em mais obras (o Goku de toda a franquia).
 *   obras: [{ chave, tipo, id, titulo, poster, ano }] · dubladores: [{ nome, papeis: { chave: [...] } }]
 */
export function personagensDoEstudio(obras = [], dubladores = []) {
  const porObra = new Map(obras.map((o) => [o.chave, { ...o, atores: [] }]))
  for (const d of dubladores || []) {
    for (const [chave, papeis] of Object.entries(d?.papeis || {})) {
      const obra = porObra.get(chave)
      if (!obra) continue
      for (const p of papeis || []) {
        if (!p?.personagem) continue
        obra.atores.push({ id: p.atorNome || `${chave}|${p.personagem}`, nome: p.atorNome || '', personagem: p.personagem, personagemImagem: p.imagem || null })
      }
    }
  }
  const lista = personagensDoDublador([...porObra.values()].filter((o) => o.atores.length))
  const peso = (p) => (p.imagem ? 1000 : 0) + p.obras.length
  return lista.map((p, i) => ({ p, i })).sort((a, b) => peso(b.p) - peso(a.p) || a.i - b.i).map(({ p }) => p)
}

/*
 * Os personagens mais marcantes de um estúdio, escolhidos no SERVIDOR na reconstrução dos resumos
 * (functions/vinculos.js → reconstruirEstudios) e gravados só eles na parte 0 do resumo: a página
 * do estúdio mostra uma faixa curta (a cara da casa: Goku, Naruto e Luffy na Unidub) sem baixar a
 * foto de cada um dos milhares de papéis. Só os com foto; os que voltam em mais obras primeiro.
 *   resumo: { obras: { [chave]: { tipo, id, titulo, poster, ano } }, pares: { [id]: { o, d, p, a } } }
 *   fotos:  Map("obra|personagem|ator" → foto do personagem)  (chaveFotoPersonagem)
 *   → [{ n: nome, k: nome na obra (o link), o: obra, q: em quantas obras, i: foto }]
 */
export const MAX_MARCANTES = 12
export const chaveFotoPersonagem = (obra, personagem, ator) => `${obra}|${personagem || ''}|${ator || ''}`
export function marcantesDoEstudio(resumo = {}, fotos = new Map(), max = MAX_MARCANTES) {
  const obras = Object.entries(resumo.obras || {}).map(([chave, o]) => ({ chave, ...o }))
  const papeis = {}
  for (const par of Object.values(resumo.pares || {})) {
    if (!par?.p || !par?.o) continue
    // todos os papéis contam as obras (o Goku sem foto no DBZ ainda conta); a foto vem de onde houver
    const imagem = fotos.get(chaveFotoPersonagem(par.o, par.p, par.a)) || null
    ;(papeis[par.o] ||= []).push({ atorNome: par.a || null, personagem: par.p, imagem })
  }
  return personagensDoEstudio(obras, [{ papeis }])
    .filter((p) => p.imagem)
    .slice(0, max)
    .map((p) => ({ n: p.nome, k: p.nomeNaObra, o: p.obra.chave, q: p.obras.length, i: p.imagem }))
}

/* os marcantes gravados no resumo → os cards da faixa (com a obra que a página já tem) */
export function cardsDosMarcantes(marcantes = [], obraPorChave = new Map()) {
  return (Array.isArray(marcantes) ? marcantes : []).map((m) => {
    const obra = obraPorChave.get(m?.o)
    if (!m?.n || !m?.i || !obra) return null
    return { chave: `${m.o}#${m.n}`, nome: m.n, nomeNaObra: m.k || m.n, imagem: m.i, obra, outras: Math.max(0, (Number(m.q) || 1) - 1) }
  }).filter(Boolean)
}
