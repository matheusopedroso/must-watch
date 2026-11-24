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
import { ehLiveAction, ordenarPorPopularidade } from './popularidade.js'
import { gruposPorPapel, imagemDoPapelNoCredito } from './papelDublador.js' // relativo: o vite.config.js carrega esta cadeia (paginaServidor.js) sem o atalho @/
import { paraSlug } from './texto.js'
import { idDaPessoa } from './pessoaLocal.js'
import { obraLancada, pesoDaImagem } from './melhorImagem.js'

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

/* o mesmo, como caminho: "/personagem/filme/603/neo" (os links do HTML do servidor e o mapa do site) */
export function caminhoDoPersonagem(obra, nome) {
  const r = rotaPersonagem(obra, nome)
  return r ? `/personagem/${r.params.tipo}/${r.params.id}/${r.params.slug}` : null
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
    // voz própria (a voz original brasileira cadastrada: a pessoa é o ator e a voz) com vários papéis
    // ("Capachão / Borges", utils/vozOriginal.js): um personagem para cada
    const vozPropria = lista.length > 0 && lista.every((d) => String(d?.id) === String(a.id))
    const papeis = vozPropria ? String(nomeDoAtor || '').split(/\s+\/\s+/).filter(Boolean) : [nomeDoAtor]
    papeis.forEach((papel, i) => {
      // cada papel com a sua imagem (imagensPorPapel; sem ela, a do crédito só no primeiro)
      const vozes = papeis.length > 1 ? principal.map((d) => ({ ...d, imagem: imagemDoPapelNoCredito(d, papel, i, papeis.length) })) : principal
      juntar({ nome: papel, original: brasileiro && papeis.length === 1 ? a.personagem : '', ator, dubladores: vozes, outroPapel: false })
    })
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
 * primeira). A ordem: os dos títulos mais populares no Brasil primeiro, por faixa (ranking:
 * utils/popularidade.js; vale a obra mais popular do personagem); dentro da faixa, os com foto
 * primeiro, depois na ordem das obras. Sem ranking (ainda carregando, ou sem a lista): só essa ordem.
 * As obras de cada personagem também vêm da mais popular para a menos.
 * → [{ chave, nome, nomeNaObra, imagem, atorFoto, atorNome, voz, obra, obras: [obra] }]
 *   voz: papel de voz (o crédito do TMDB diz "(voz)": animação) — sem a foto do personagem, o card mostra
 *   o pôster da obra, não o rosto do dublador original (cardDoPersonagem)
 *   (o card abre rotaPersonagem(obra, nomeNaObra): o nome como está naquela obra)
 */
export const chaveDoPersonagem = (nome) => paraSlug(limparPersonagem(String(nome || '').split(/\s+\/\s+/)[0]).replace(/\s*\([^)]*\)\s*/g, ' '))

export function personagensDoDublador(titulos = [], ranking = null) {
  const porPersonagem = new Map()
  for (const t of titulos || []) {
    for (const a of t?.atores || []) {
      const nome = limparPersonagem(a?.personagem)
      const chave = chaveDoPersonagem(nome)
      if (!slugPersonagem(nome) || !chave || NAO_PERSONAGEM.test(nome)) continue
      // atorId: o ator original do papel nesta obra (trocar a imagem grava na lista dele: utils/imagemPersonagem.js)
      const obra = { chave: t.chave, tipo: t.tipo, id: t.id, titulo: t.titulo, ano: t.ano, poster: t.poster || null, atorId: a?.id != null ? String(a.id) : null, ...(a?.vozOriginal ? { vozOriginal: true, personagem: a.personagem } : {}) }
      const imagem = a.personagemImagem || null
      const peso = pesoDaImagem(imagem, { lancada: obraLancada(t.ano) }) // utils/melhorImagem.js
      const voz = /\((?:voz|voice)\)/i.test(String(a?.personagem || ''))
      const atual = porPersonagem.get(chave)
      if (!atual) {
        porPersonagem.set(chave, { chave, nome, nomeNaObra: nome, imagem, pesoImagem: peso, atorFoto: a.foto || null, atorNome: a.nome || '', voz, vozOriginal: a.vozOriginal === true, obra, obras: [obra], atores: new Set([String(a.id)]) })
        continue
      }
      atual.voz ||= voz
      // voz original (obra brasileira, utils/vozOriginal.js) só quando TODAS as obras são assim
      atual.vozOriginal = atual.vozOriginal && a.vozOriginal === true
      atual.atores.add(String(a.id))
      if (!atual.obras.some((o) => o.chave === obra.chave)) atual.obras.push(obra)
      if (nome.length < atual.nome.length) atual.nome = nome
      // a melhor imagem de qualquer obra (a escolhida à mão ganha da wiki; empate: a primeira):
      // a página aberta é a dessa obra (utils/melhorImagem.js)
      if (peso > atual.pesoImagem) Object.assign(atual, { imagem, pesoImagem: peso, obra, nomeNaObra: nome })
      atual.atorFoto ||= a.foto || null
    }
  }
  const lista = juntarParecidos([...porPersonagem.values()])
  const comFotoPrimeiro = [...lista.filter((p) => p.imagem), ...lista.filter((p) => !p.imagem)]
  return ordenarPorPopularidade(comFotoPrimeiro, ranking, (p) => p.obras.map((o) => o.chave), { porFaixa: true })
    .map(({ atores: _atores, pesoImagem: _peso, ...p }) => ({ ...p, obras: ordenarPorPopularidade(p.obras, ranking), fotoAtor: fotoDoAtorNoCard(p, ranking) }))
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
    if (p.pesoImagem > igual.pesoImagem) Object.assign(igual, { imagem: p.imagem, pesoImagem: p.pesoImagem, obra: p.obra, nomeNaObra: p.nomeNaObra, nome: p.nome })
    igual.voz ||= p.voz
  }
  return saida
}

/*
 * A foto do card de um personagem (utils acima → personagensDoDublador): a do personagem (a wiki, ou a
 * escolhida à mão); sem ela, o rosto do ator original quando é certo que a obra é de carne e osso
 * (fotoAtor, abaixo: o Andrew Martin com o rosto do Robin Williams); senão, o pôster da obra.
 * O rosto do ator confundia em animação (a seiyū com o nome "Son Goku" embaixo), e a marca "(voz)"
 * do TMDB não vem em todo anime: por isso a animação vem da lista dos populares (genre 16 do TMDB).
 */
export const fotoDoCard = (p) => p?.imagem || p?.fotoAtor || p?.obra?.poster || ''

/* o rosto do ator original só quando o papel não é de voz e a obra é de carne e osso (utils/popularidade.js) */
function fotoDoAtorNoCard(p, ranking) {
  if (p.imagem || p.voz || !p.atorFoto || !p.obra?.chave) return null
  return ehLiveAction(ranking, p.obra.chave) ? p.atorFoto : null
}

/*
 * Os personagens mais marcantes de um estúdio, escolhidos no SERVIDOR na reconstrução dos resumos
 * (functions/vinculos.js → reconstruirEstudios) e gravados só eles na parte 0 do resumo: a página
 * do estúdio mostra uma faixa curta (a cara da casa: Goku, Naruto e Luffy na Unidub) sem baixar a
 * foto de cada um dos milhares de papéis. Só os com foto e em 2+ obras; os que voltam em mais primeiro.
 *   resumo: { obras: { [chave]: { tipo, id, titulo, poster, ano } }, pares: { [id]: { o, d, p, a } } }
 *   fotos:  Map("obra|personagem|ator" → foto do personagem)  (chaveFotoPersonagem)
 *   → [{ n: nome, k: nome na obra (o link), o: obra, q: em quantas obras, i: foto }]
 */
export const MAX_MARCANTES = 12
export const chaveFotoPersonagem = (obra, personagem, ator) => `${obra}|${personagem || ''}|${ator || ''}`
export function marcantesDoEstudio(resumo = {}, fotos = new Map(), max = MAX_MARCANTES) {
  // o MESMO personagem: o nome (o primeiro antes da barra, sem parênteses) E o ator original — num
  // estúdio, "Peter" ou "Narrador" de 25 filmes são 25 pessoas diferentes; o Goku de toda a franquia
  // é sempre a Masako Nozawa
  const grupos = new Map()
  for (const par of Object.values(resumo.pares || {})) {
    const nome = limparPersonagem(par?.p)
    const base = chaveDoPersonagem(nome)
    if (!par?.o || !resumo.obras?.[par.o] || !base || !slugPersonagem(nome) || NAO_PERSONAGEM.test(nome)) continue
    const chave = `${base}|${paraSlug(par.a || '')}`
    const g = grupos.get(chave) || grupos.set(chave, { nome, nomeNaObra: nome, obras: new Set(), imagem: null, obra: null }).get(chave)
    g.obras.add(par.o)
    if (nome.length < g.nome.length) g.nome = nome
    const imagem = fotos.get(chaveFotoPersonagem(par.o, par.p, par.a))
    if (imagem && !g.imagem) Object.assign(g, { imagem, obra: par.o, nomeNaObra: nome })
  }
  // marcante é quem volta: em 2+ obras (um papel de uma obra só não diz nada da casa — e trazia
  // "1st Patrolman" e nomes em japonês nos estúdios pequenos)
  const candidatos = [...grupos.values()].filter((g) => g.imagem && g.obras.size >= 2).sort((a, b) => b.obras.size - a.obras.size || a.nome.localeCompare(b.nome, 'pt-BR'))
  // variedade: no máximo 2 personagens das mesmas obras (sem isso, a turma inteira do Conan enchia a faixa)
  const escolhidos = []
  for (const g of candidatos) {
    if (escolhidos.length >= max) break
    const juntos = escolhidos.filter((e) => [...g.obras].some((o) => e.obras.has(o))).length
    if (juntos < 2) escolhidos.push(g)
  }
  return escolhidos.map((g) => ({ n: g.nome, k: g.nomeNaObra, o: g.obra, q: g.obras.size, i: g.imagem }))
}

/* os marcantes gravados no resumo → os cards da faixa (com a obra que a página já tem) */
export function cardsDosMarcantes(marcantes = [], obraPorChave = new Map()) {
  return (Array.isArray(marcantes) ? marcantes : []).map((m) => {
    const obra = obraPorChave.get(m?.o)
    if (!m?.n || !m?.i || !obra) return null
    return { chave: `${m.o}#${m.n}`, nome: m.n, nomeNaObra: m.k || m.n, imagem: m.i, obra, outras: Math.max(0, (Number(m.q) || 1) - 1) }
  }).filter(Boolean)
}

/*
 * Os personagens em destaque de um dublador (escolhidos à mão pelo admin: o mais marcante nem
 * sempre é o da obra mais popular). destaques: as chaves (p.chave), na ordem; vêm primeiro, nessa
 * ordem; o resto segue na ordem automática. Chave que não existe mais (a obra saiu) é ignorada.
 * Guardado em dubladores/{id}.personagensDestaque (services/firebase/dublagens/dubladores.js).
 */
export const MAX_DESTAQUES = 24
export function comDestaques(personagens = [], destaques = []) {
  const ordem = new Map((destaques || []).slice(0, MAX_DESTAQUES).map((c, i) => [String(c), i]))
  if (!ordem.size) return personagens
  const fixos = personagens.filter((p) => ordem.has(p.chave)).sort((a, b) => ordem.get(a.chave) - ordem.get(b.chave))
  return [...fixos.map((p) => ({ ...p, destaque: true })), ...personagens.filter((p) => !ordem.has(p.chave))]
}

/* a lista que vai para o banco: só chaves de texto, sem repetir, no máximo MAX_DESTAQUES */
export const destaquesValidos = (lista = []) => [...new Set((lista || []).map(String).filter(Boolean))].slice(0, MAX_DESTAQUES)
