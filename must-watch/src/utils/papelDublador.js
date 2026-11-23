/*
 * O PAPEL de um dublador na obra: o personagem que ELE fez, quando é outro que não o do ator
 * original da linha. Ex.: em One Piece, a seiyū do Zoro (Kazuya Nakai) também faz o Saldeath —
 * o Ricardo Teles entra no ator Kazuya Nakai com papel "Saldeath"; o Glauco Marques (o Zoro) não
 * tem papel (vale o personagem do ator).
 *
 * Gravado em cada dublador: atores[atorId].lista[i].papel (utils/gravacoesDublagem.js). Antes
 * disso a importação anotava "como Saldeath" na observação; os dois formatos são lidos, e a próxima
 * gravação da obra passa o antigo para o campo (separarPapel).
 * O papel vale no cartão da obra, na aba "Por dublador", no modal de dubladores e no índice do
 * dublador (a página dele mostra "Saldeath em One Piece", não "Roronoa Zoro").
 * Testes em tests/papel-dublador.test.mjs.
 */
import { paraSlug } from './texto.js' // relativo: a cadeia do servidor (paginaServidor.js) carrega sem o atalho @/

const COMO = /(?:^|;\s*)como\s+([^;]+)/i

/* "como Saldeath" (formato antigo, na observação) → 'Saldeath'; sem → '' */
export const papelDaObservacao = (observacao) => (String(observacao || '').match(COMO)?.[1] || '').trim()

/* o papel do dublador: o campo, ou o "como X" antigo da observação → '' quando faz o personagem do ator */
export const papelDe = (d) => String(d?.papel || '').trim() || papelDaObservacao(d?.observacao)

/*
 * Papel e observação arrumados para gravar: o "como X" sai da observação e vira o papel; a
 * observação que só repetia o papel ("Saldeath", de importações antigas) some.
 * → { papel: string | null, observacao: string | null }
 */
export function separarPapel({ papel, observacao } = {}) {
  const notas = String(observacao || '').split(/;\s*/).map((n) => n.trim()).filter(Boolean)
  const doTexto = notas.map((n) => (n.match(/^como\s+(.+)$/i) || [])[1]).find(Boolean) || ''
  const final = (String(papel || '').trim() || doTexto.trim()).slice(0, 80) || null
  const resto = notas.filter((n) => !/^como\s/i.test(n) && n !== final)
  return { papel: final, observacao: resto.join('; ').slice(0, 80) || null }
}

/*
 * A foto do personagem que o dublador fez (coluna "Imagens" da tabela da wiki): o endereço da
 * própria wiki (static.wikia.nocookie.net) ou a nossa cópia dela no Storage (personagens/…, feita
 * por scripts/copiarFotosWiki.cjs — o navegador bloqueia a imagem direto da wiki), em https, até
 * 300 caracteres. → url ou null
 */
const IMAGEM_PERSONAGEM = /^https:\/\/(?:static\.wikia\.nocookie\.net\/|firebasestorage\.googleapis\.com\/v0\/b\/[a-z0-9.-]{1,80}\/o\/personagens%2F)[^\s]{1,200}$/
export function imagemDoPapel(url) {
  const texto = String(url || '').trim()
  return texto.length <= 300 && IMAGEM_PERSONAGEM.test(texto) ? texto : null
}

/*
 * A imagem de cada papel quando a mesma voz faz mais de um personagem no mesmo crédito (a voz
 * original "Capachão / Borges", utils/vozOriginal.js): { slug do papel: imagem }. Só as válidas,
 * até 8; vazio → null (não é gravado).
 */
export function imagensPorPapelValidas(mapa) {
  if (!mapa || typeof mapa !== 'object' || Array.isArray(mapa)) return null
  const saida = {}
  for (const [slug, url] of Object.entries(mapa)) {
    const img = imagemDoPapel(url)
    if (img && /^[a-z0-9-]{1,80}$/.test(slug) && Object.keys(saida).length < 8) saida[slug] = img
  }
  return Object.keys(saida).length ? saida : null
}

/* o slug do papel (o mesmo de utils/personagensDaObra.js → slugPersonagem, sem depender dele) */
export const slugDoPapel = (papel) => paraSlug(String(papel || '')
  .replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80)

/*
 * A imagem de um dos papéis do mesmo crédito: a dele em imagensPorPapel ({ slug: url }); sem ela, a
 * imagem do crédito só vale para o primeiro (ou o único) papel. ator: { personagemImagem|imagem, imagensPorPapel }
 */
export function imagemDoPapelNoCredito(ator, papel, indice = 0, total = 1) {
  const propria = ator?.imagensPorPapel?.[slugDoPapel(papel)]
  if (propria) return propria
  const doCredito = ator?.personagemImagem ?? ator?.imagem ?? null
  return total <= 1 || indice === 0 ? doCredito : null
}

/* o personagem que este dublador fez: o papel dele ou, sem, o do ator original */
export const personagemDoDublador = (d, personagemDoAtor = '') => papelDe(d) || personagemDoAtor || ''

/*
 * Os dubladores de um ator separados pelo papel. No anime o mesmo ator original faz vários
 * personagens (Akemi Okamura: Nami, Aphelandra, Sū…), e todos os dubladores brasileiros caíam juntos
 * no ator. O cartão conta só os do personagem dele (components/CartaoPessoa.vue) e o modal mostra
 * os outros papéis em grupos (components/ModalDubladores.vue).
 *   ator  { personagem, personagemOriginal } (o personagem do crédito; "Nami (voz)" conta como "Nami")
 * → { principal: [dubladores], outros: [{ papel, dubladores }] } — os outros na ordem em que aparecem
 */
const semVoz = (texto) => String(texto || '')
  .replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, ' ')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/* o papel é o próprio personagem do ator (a importação às vezes repete o nome)? */
function ehOPersonagemDoAtor(papel, ator) {
  const p = semVoz(papel)
  if (!p) return true
  return [ator?.personagem, ator?.personagemOriginal]
    .flatMap((n) => String(n || '').split(/\s*\/\s*/)) // "Nami / Nami (criança)"
    .some((n) => semVoz(n) === p)
}

export function gruposPorPapel(lista = [], ator = null) {
  const principal = []
  const outros = new Map()
  for (const d of lista || []) {
    const papel = papelDe(d)
    if (ehOPersonagemDoAtor(papel, ator)) { principal.push(d); continue }
    const chave = semVoz(papel)
    if (!outros.has(chave)) outros.set(chave, { papel, dubladores: [] })
    outros.get(chave).dubladores.push(d)
  }
  return { principal, outros: [...outros.values()] }
}

/*
 * O que o botão "Dubladores N" do cartão conta: os do personagem do ator; sem nenhum (o ator só
 * aparece por outros papéis), todos. → { contados, outros: quantos ficaram de fora }
 */
export function dubladoresDoCartao(lista = [], ator = null) {
  const { principal } = gruposPorPapel(lista, ator)
  const contados = principal.length ? principal : (lista || [])
  return { contados, outros: (lista || []).length - contados.length }
}
