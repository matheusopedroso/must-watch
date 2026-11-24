/*
 * A imagem do personagem escolhida à mão (página do dublador → Ordenar → Trocar imagem): quando a
 * Dublagem Wiki não trouxe o rosto e o card caiu no pôster (o Chucky, o Fred Flintstone). A imagem
 * vai para o Storage (personagens/manual-…, storage.rules) e o link para a própria dublagem da obra,
 * no mesmo campo do rosto da wiki (atores[ator].lista[i].imagem): aparece em todo lugar — página do
 * dublador, do personagem, ficha da obra e mosaicos. Testes em tests/imagem-personagem.test.mjs.
 */
import { imagemDoPapel, slugDoPapel } from '@/utils/papelDublador'

/*
 * personagens/manual-{obra}-{ator}.webp: um arquivo por papel (escolher de novo substitui).
 * Enviada do aparelho: …-envio.webp, para a tela saber de onde veio (origemDaImagem).
 */
export function nomeDoArquivoDoPersonagem(chaveObra, atorId, { envio = false } = {}) {
  const limpo = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const obra = limpo(chaveObra)
  const ator = limpo(atorId)
  return obra && ator ? `manual-${obra}-${ator}`.slice(0, 114) + (envio ? '-envio.webp' : '.webp') : null
}

/* de onde veio a imagem do personagem (o "Atual" do Trocar imagem): texto curto, ou '' sem imagem */
export function origemDaImagem(url) {
  const u = String(url || '')
  if (!u) return ''
  if (/personagens%2Fmanual-[^?]*-envio\.webp/.test(u)) return 'Enviada do aparelho'
  if (/personagens%2Fmanual-/.test(u)) return 'Escolhida do TMDB'
  if (/personagens%2F|wikia|fandom/.test(u)) return 'Da Dublagem Wiki'
  return 'Outra origem'
}

/*
 * A lista de dubladores do papel com a imagem nova em todos (a imagem é do personagem, não de uma
 * dublagem só). Link fora das origens aceitas (wiki ou o nosso Storage) → null: nada a gravar.
 */
export function listaComImagem(lista = [], url) {
  const imagem = imagemDoPapel(url)
  if (!imagem || !Array.isArray(lista) || !lista.length) return null
  return lista.map((d) => ({ ...d, imagem }))
}

/* as opções da obra no TMDB: o pôster e as cenas (caminhos curtos "/abc.jpg"), sem repetir */
export const opcoesDaObra = (ficha = {}) => [...new Set([ficha?.poster, ...(ficha?.galeria || [])].filter((c) => typeof c === 'string' && c.startsWith('/')))].slice(0, 13)

/* os papéis do crédito do ator na obra ("Capachão / Borges" → 2) */
export const papeisDoAtor = (credito) => String(credito?.personagem || '').split(/\s+\/\s+/).map((p) => p.trim()).filter(Boolean)

/*
 * A lista com a imagem nova no papel certo. Um papel só: a imagem do crédito (listaComImagem). Vários
 * papéis no mesmo crédito (a voz original "Capachão / Borges"): a imagem vai em imagensPorPapel[slug]
 * — e na do crédito só quando é o primeiro papel —, para a do Borges não trocar a do Capachão.
 *   credito: atores[ator] da dublagem ({ lista, personagem }) · papel: o nome do personagem do card
 */
export function listaComImagemDoPapel(credito, papel, url) {
  const papeis = papeisDoAtor(credito)
  if (papeis.length < 2) return listaComImagem(credito?.lista, url)
  const img = imagemDoPapel(url)
  const lista = credito?.lista
  if (!img || !Array.isArray(lista) || !lista.length) return null
  const slug = slugDoPapel(papel)
  const primeiro = slugDoPapel(papeis[0]) === slug
  return lista.map((d) => ({ ...d, imagensPorPapel: { ...(d.imagensPorPapel || {}), [slug]: img }, ...(primeiro ? { imagem: img } : {}) }))
}

/* o arquivo no Storage: com vários papéis no crédito, um por papel (senão o do Borges cobriria o do Capachão) */
export function arquivoDoPapel(chaveObra, atorId, credito, papel, opcoes = {}) {
  const ator = papeisDoAtor(credito).length > 1 ? `${atorId}-${slugDoPapel(papel)}` : atorId
  return nomeDoArquivoDoPersonagem(chaveObra, ator, opcoes)
}

/*
 * Onde gravar a imagem trocada (ModalImagemPersonagem): na obra que o card usa (personagem.obra — a
 * imagem que aparece vem dela), não na escolhida em "Imagens de qual obra", que só fornece as opções
 * do TMDB. Antes gravava na escolhida: com o Knuckles em dois filmes, a imagem ia para o outro e o card
 * continuava com a antiga (a primeira imagem achada ganha: utils/personagensDaObra.js).
 * obras: as do personagem que aceitam imagem (filme/série com o ator original).
 */
export function obraParaGravar(personagem, obras = [], escolhida = null) {
  return obras.find((o) => o.chave === personagem?.obra?.chave) || escolhida || null
}

/*
 * O ator para regravar a dublagem ao trocar a imagem: COMPLETO (nome, foto, personagem). A gravação
 * refaz a entrada da obra no índice do dublador (utils/gravacoesDublagem.js) com o que vier aqui —
 * só com o id (o que o modal mandava até 24/11/2026), o índice perdia o nome do ator, a foto e o
 * personagem, e o personagem sumia da página do dublador (o Carlton de Um Maluco no Pedaço).
 *   elenco   o elenco da obra no TMDB (detalhes → elenco + elencoSecundario)
 *   credito  o já gravado na dublagem (ator só do app ou fora do elenco guardam nome e personagem ali)
 *   reserva  do card: { atorNome, atorFoto, nomeNaObra } — quando nada acima tem o ator
 */
export function atorParaGravar(atorId, { elenco = [], credito = null, reserva = null } = {}) {
  const id = String(atorId || '')
  if (!id) return null
  const doElenco = (elenco || []).find((p) => String(p?.id) === id)
  if (doElenco) return { id: doElenco.id, nome: doElenco.nome || '', foto: doElenco.foto || null, personagem: doElenco.personagem || null }
  if (credito?.nome || credito?.personagem) {
    return {
      id: atorId, nome: credito.nome || reserva?.atorNome || '', foto: credito.foto || reserva?.atorFoto || null,
      personagem: credito.personagem || reserva?.nomeNaObra || null,
      ...(credito.foraDoElenco ? { foraDoElenco: true } : {}),
    }
  }
  if (reserva?.atorNome || reserva?.nomeNaObra) {
    return { id: atorId, nome: reserva.atorNome || '', foto: reserva.atorFoto || null, personagem: reserva.nomeNaObra || null }
  }
  return null
}
