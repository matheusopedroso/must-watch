/*
 * O mosaico de uma obra (Admin → Divulgação → Mosaicos → Obra): o pôster num quadro grande e, em
 * volta, as vozes brasileiras daquela dublagem, cada uma com o nome no quadro. Mesma grade e mesmo
 * desenho dos outros mosaicos (utils/mosaicoVoz.js, services/mosaicoVoz.js). Testes em
 * tests/mosaico-obra.test.mjs.
 *
 * Os dados: o elenco de dublagem do título (utils/cartaoDivulgacao.js → elencosDoTitulo), uma linha
 * por personagem, na ordem dos créditos do TMDB.
 */
import { soLetrasENumeros } from '@/utils/texto'
import { normalizarNome } from '@/utils/personagens'
import { MAX_LEGENDA, MAX_TITULO, nomesQueCabem } from '@/utils/mosaicoVoz'

/*
 * As linhas do elenco → os quadros: UMA voz por quadro (quem dublou dois personagens aparece uma vez,
 * com os dois na dica e na legenda), na ordem dos créditos (o protagonista primeiro).
 *   → [{ id, personagem (o nome da voz: as iniciais), rotulo, titulo (os personagens), imagem, tipo: 'voz', personagens }]
 */
export function pecasDaObra(linhas = []) {
  const porVoz = new Map()
  for (const l of linhas || []) {
    const nome = String(l?.dublador || '').trim()
    if (!nome) continue
    const id = String(l.pessoaId || normalizarNome(nome))
    const atual = porVoz.get(id) || porVoz.set(id, { id, nome, foto: l.foto || null, personagens: [] }).get(id)
    if (!atual.foto && l.foto) atual.foto = l.foto
    const p = String(l.personagem || '').trim()
    if (p && !atual.personagens.includes(p)) atual.personagens.push(p)
  }
  return [...porVoz.values()].map((v) => ({
    id: v.id,
    personagem: v.nome,
    rotulo: v.nome,
    titulo: v.personagens.join(', '),
    imagem: v.foto,
    tipo: 'voz',
    personagens: v.personagens,
  }))
}

/* a legenda do post: a obra, as vozes com os personagens, a pergunta, a chamada e as hashtags */
const TAGS_FIXAS = ['#dublagem', '#dublagembrasileira', '#dubladores', '#vozesdadublagem']
export function legendaDaObra({ titulo = '', ano = '', estudio = '', pecas = [] } = {}) {
  const obra = String(titulo || '').trim() || 'este título'
  const quando = String(ano || '').slice(0, 4)
  const linhas = pecas.slice(0, 10).map((p) => `• ${p.rotulo}${p.personagens?.length ? ` (${p.personagens.slice(0, 2).join(', ')})` : ''}`)
  const cabecalho = `As vozes brasileiras de ${obra}${quando ? ` (${quando})` : ''}${estudio ? ` · dublagem ${estudio}` : ''}`
  // o título: a obra e os personagens dela na frente ("Shrek: quem dubla Shrek, Burro e Fiona no Brasil")
  const inicio = `${obra}: quem dubla `
  const FIM = ' no Brasil 🎙️'
  const personagens = nomesQueCabem(pecas.flatMap((p) => (p.personagens || []).slice(0, 1)), MAX_TITULO - inicio.length - FIM.length)
  const partes = personagens ? [`${inicio}${personagens}${FIM}`, cabecalho] : [`🎙️ ${cabecalho}`]
  if (linhas.length) partes.push(`${linhas.join('\n')}${pecas.length > linhas.length ? `\n…e mais ${pecas.length - linhas.length}` : ''}`)
  partes.push('Qual dessas vozes é a sua favorita? Conta aqui nos comentários 👇')
  partes.push('No Must Watch você descobre quem dublou cada personagem, em cada versão. Link na bio.')
  const tagObra = soLetrasENumeros(obra)
  const vozes = pecas.slice(0, 3).map((p) => soLetrasENumeros(p.rotulo)).filter((t) => t && t.length <= 30)
  const tags = [...TAGS_FIXAS, ...(tagObra && tagObra.length <= 30 ? [`#${tagObra}`] : []), ...vozes.map((t) => `#${t}`), '#mustwatch']
  return `${partes.join('\n\n')}\n\n${tags.join(' ')}`.slice(0, MAX_LEGENDA)
}
