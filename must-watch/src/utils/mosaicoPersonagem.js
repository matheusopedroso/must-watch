/*
 * O mosaico de um personagem (Admin → Divulgação → Mosaico de personagem): o contrário do mosaico
 * da voz — o personagem num quadro grande e, em volta, as vozes que já o dublaram no Brasil, cada
 * uma com o nome pequeno dentro do quadro. Mesma grade e mesmo desenho (utils/mosaicoVoz.js,
 * services/mosaicoVoz.js); aqui, só o que é do personagem. Testes em tests/mosaico-personagem.test.mjs.
 *
 * Os dados vêm da busca de personagens (indices/personagens: o documento que a tela de Dubladores
 * já usa, em cache do dia): um item por personagem × obra, com as vozes daquela obra.
 */
import { soLetrasENumeros } from '@/utils/texto'
import { normalizarNome } from '@/utils/personagens'
import { MAX_LEGENDA, MAX_TITULO } from '@/utils/mosaicoVoz'
import { ordenarPorPopularidade } from '@/utils/popularidade'

/*
 * Os resultados da busca → um grupo por personagem (pelo nome normalizado): as obras dele e as vozes
 * somadas. Os de mais vozes primeiro (o "Pato Donald" de 9 dublagens antes do de 1).
 *   → [{ id, nome, obras: [{ chave, titulo, ano, poster, vozes }], vozes: Set<id> }]
 */
export function gruposDePersonagem(resultados = []) {
  const grupos = new Map()
  for (const r of resultados || []) {
    const id = normalizarNome(r?.personagem)
    if (!id || !r.obra?.chave) continue
    const g = grupos.get(id) || grupos.set(id, { id, nome: r.personagem, obras: [], vozes: new Set() }).get(id)
    if (!g.obras.some((o) => o.chave === r.obra.chave)) {
      g.obras.push({ chave: r.obra.chave, titulo: r.obra.titulo || '', ano: r.obra.ano || null, poster: r.obra.poster || null, vozes: r.vozes || [] })
    }
    for (const v of r.vozes || []) g.vozes.add(String(v.id))
  }
  return [...grupos.values()].sort((a, b) => b.vozes.size - a.vozes.size || b.obras.length - a.obras.length)
}

/*
 * Um grupo → os quadros: UMA voz por quadro, com o nome dela (o rótulo pequeno no quadro) e as obras
 * em que dublou o personagem. A voz que mais o dublou primeiro; empate, a da obra mais antiga
 * (quem fez primeiro). fotoDe(id) → a foto da voz (sem foto, o quadro sai com as iniciais).
 *   → [{ id, personagem (o nome da voz: as iniciais), rotulo, titulo, imagem, tipo: 'voz', obras }]
 */
export function pecasDoPersonagem(grupo, fotoDe = () => null, ranking = null) {
  if (!grupo) return []
  const porVoz = new Map()
  for (const o of grupo.obras) {
    for (const v of o.vozes) {
      const id = String(v.id)
      const atual = porVoz.get(id) || porVoz.set(id, { id, nome: v.nome, obras: [] }).get(id)
      atual.obras.push(o)
    }
  }
  const anoMaisAntigo = (v) => Math.min(...v.obras.map((o) => Number(String(o.ano || '').slice(0, 4)) || 9999))
  return [...porVoz.values()]
    .sort((a, b) => b.obras.length - a.obras.length || anoMaisAntigo(a) - anoMaisAntigo(b) || a.nome.localeCompare(b.nome))
    .map((v) => ({
      id: v.id,
      personagem: v.nome,
      rotulo: v.nome,
      titulo: ordenarPorPopularidade(v.obras, ranking).map((o) => o.titulo).filter(Boolean).join(', '),
      imagem: fotoDe(v.id) || null,
      tipo: 'voz',
      obras: ordenarPorPopularidade(v.obras, ranking), // a legenda cita as mais populares
    }))
}

/*
 * As imagens possíveis para o quadro grande: o rosto do personagem nas obras dele (personagemImagem,
 * que vem do índice das vozes) e, depois, os pôsteres. obrasDasVozes: as obras (do índice de cada
 * voz) — só contam as do mesmo personagem. → [{ imagem, de }] sem repetir
 */
export function imagensDoPersonagem(grupo, obrasDasVozes = [], ranking = null) {
  if (!grupo) return []
  const chaves = new Set(grupo.obras.map((o) => o.chave))
  const vistas = new Set()
  const lista = []
  const por = (imagem, de) => { if (imagem && !vistas.has(imagem)) { vistas.add(imagem); lista.push({ imagem, de }) } }
  for (const o of obrasDasVozes) {
    if (chaves.has(String(o?.chave)) && normalizarNome(o?.personagem) === grupo.id) por(o.personagemImagem, o.titulo || '')
  }
  // os rostos da wiki primeiro (é o personagem); depois os pôsteres, do título mais popular ao menos
  for (const o of ordenarPorPopularidade(grupo.obras, ranking)) por(o.poster, o.titulo)
  return lista
}

/* a legenda do post: o personagem, as vozes com a obra, a pergunta, a chamada e as hashtags */
const TAGS_FIXAS = ['#dublagem', '#dublagembrasileira', '#dubladores', '#vozesdadublagem']
export function legendaDoPersonagem({ nome = '', pecas = [] } = {}) {
  const personagem = String(nome || '').trim() || 'este personagem'
  const linhas = pecas.slice(0, 8).map((p) => {
    const obras = (p.obras || []).slice(0, 2).map((o) => (o.ano ? `${o.titulo}, ${String(o.ano).slice(0, 4)}` : o.titulo))
    return `• ${p.rotulo}${obras.length ? ` (${obras.join('; ')})` : ''}`
  })
  // o título começa pelo personagem (é ele que faz parar o dedo: utils/mosaicoVoz.js → nomesQueCabem)
  const titulo = `${personagem}: as ${pecas.length} vozes brasileiras 🎙️`
  const partes = pecas.length > 1 && titulo.length <= MAX_TITULO
    ? [titulo, `Quem já deu voz a ${personagem} no Brasil:`]
    : [`🎙️ Quem já deu voz a ${personagem} no Brasil`]
  if (linhas.length) partes.push(`${linhas.join('\n')}${pecas.length > linhas.length ? `\n…e mais ${pecas.length - linhas.length}` : ''}`)
  partes.push('Qual é a sua dublagem favorita? Conta aqui nos comentários 👇')
  partes.push('No Must Watch você descobre quem dublou cada personagem, em cada versão. Link na bio.')
  const obras = []
  for (const p of pecas) for (const o of p.obras || []) {
    const tag = soLetrasENumeros(o.titulo)
    if (tag && tag.length <= 30 && !obras.includes(tag) && obras.length < 3) obras.push(tag)
  }
  const tagPersonagem = soLetrasENumeros(personagem)
  const tags = [...TAGS_FIXAS, ...(tagPersonagem ? [`#${tagPersonagem}`] : []), ...obras.map((t) => `#${t}`), '#mustwatch']
  return `${partes.join('\n\n')}\n\n${tags.join(' ')}`.slice(0, MAX_LEGENDA)
}
