/*
 * A montagem da Agenda de posts (Admin → Divulgação → Agenda): para um dia e um tipo, escolhe o
 * conteúdo, desenha a imagem (os mesmos mosaicos e cartões da Divulgação, no formato do TikTok e
 * sem o rodapé da marca), converte em JPEG, envia ao Storage e devolve o post com a legenda.
 * As regras (padrão, não repetir, textos): utils/agendaPosts.js; os dados dos mosaicos:
 * services/dadosDosMosaicos.js. Roda no navegador (o desenho é em canvas).
 *
 * De onde vem cada tipo (os melhores primeiro; utils/agendaPosts.js → candidatosDoDia embaralha o
 * terço de cima e tira o que saiu nos últimos 90 dias):
 *   dublador    as vozes com foto, na ordem da lista de Dubladores (mais títulos primeiro), sem sorteio
 *   obra        as obras dubladas, as mais populares no Brasil primeiro (utils/popularidade.js)
 *   personagem  os personagens das obras das vozes em destaque (e das vozes com mais obras), dos títulos
 *               mais populares primeiro, quando 3 vozes ou mais já o dublaram
 *   app         o carrossel da Divulgação: o app, os números e "Entre no app"
 * Um candidato que não rende (poucas vozes, sem foto) cede o lugar ao próximo.
 */
import { CORES, legendaDoCarrossel, slidesDoCarrossel } from '@/utils/cartaoDivulgacao'
import { FORMATO_TIKTOK, candidatosDoDia, diaDaSemanaDe, postVazio } from '@/utils/agendaPosts'
import { escolhaInicialDoMosaico, legendaDoMosaico } from '@/utils/mosaicoVoz'
import { legendaDoPersonagem } from '@/utils/mosaicoPersonagem'
import { legendaDaObra } from '@/utils/mosaicoObra'
import { normalizarNome } from '@/utils/personagens'
import { chaveLonga } from '@/utils/vozes'
import { ordenarPorPopularidade } from '@/utils/popularidade'

const MIN_QUADROS = 6 // menos que isso, o mosaico fica pobre: passa ao próximo candidato
const MIN_VOZES_PERSONAGEM = 3
const MAX_TENTATIVAS = 12 // candidatos lidos por dia, no máximo (cada um custa leituras)

const corDoDia = (dia) => CORES[diaDaSemanaDe(dia) % CORES.length].cor
const nomeDoArquivo = (dia, tipo, n) => `${dia}-${tipo}-${n}.jpg`

/* as fontes dos candidatos, lidas uma vez por preparação (o que o app já guarda por um dia) */
export async function fontesDaAgenda() {
  const [{ carregarDestaquesDublagem, carregarObrasDubladas }, { useDubladoresStore }] = await Promise.all([
    import('@/repositorios/indices'), import('@/stores/dubladores'),
  ])
  const dubladores = useDubladoresStore()
  const [destaques, obrasDubladas] = await Promise.all([
    carregarDestaquesDublagem().catch(() => []),
    carregarObrasDubladas().catch(() => new Set()),
    dubladores.carregar().catch(() => []),
  ])
  // os personagens vêm das obras das vozes em destaque; com poucos (índice ainda não montado), os das
  // 3 vozes com mais obras entram também (3 leituras, só nesse caso)
  let personagensDasVozes = []
  const doDestaque = destaques.flatMap((v) => v.obras || []).filter((o) => o.personagem).length
  if (doDestaque < 12) {
    const { carregarPerfilEDublagensDoDublador } = await import('@/repositorios/dublagens/dubladores')
    const topo = [...(dubladores.itens || [])].sort((a, b) => Number(b.obras) - Number(a.obras)).slice(0, 3)
    const lidas = await Promise.all(topo.map((d) => carregarPerfilEDublagensDoDublador(String(d.id)).catch(() => ({ obras: [] }))))
    personagensDasVozes = lidas.flatMap((l) => (l.obras || []).filter((o) => o.personagem).map((o) => ({ personagem: o.personagem, chave: o.chave })))
  }
  const { carregarRankingPopular } = await import('@/services/popularidade')
  return { destaques, obrasDubladas: [...(obrasDubladas || [])], dubladores: dubladores.itens || [], personagensDasVozes, ranking: await carregarRankingPopular() }
}

/* os candidatos de cada tipo, os melhores primeiro: [{ id, ...o que a montagem precisa }] */
export function candidatosDoTipo(tipo, { destaques = [], obrasDubladas = [], dubladores = [], personagensDasVozes = [], ranking = null }) {
  const unicos = (lista) => [...new Map(lista.filter((c) => c?.id).map((c) => [String(c.id), c])).values()]
  if (tipo === 'dublador') {
    // a ordem da lista de Dubladores: de quem tem mais títulos para quem tem menos (com foto, para o post)
    const comFoto = dubladores.filter((d) => d.foto && Number(d.obras) >= 15).sort((a, b) => Number(b.obras) - Number(a.obras))
    return unicos(comFoto.map((d) => ({ id: String(d.id), nome: d.nome, foto: d.foto })))
  }
  if (tipo === 'obra') {
    // as obras dubladas mais populares no Brasil primeiro (fora da lista: as recentes das vozes em destaque, depois o resto)
    return ordenarPorPopularidade(unicos([
      ...destaques.flatMap((v) => v.obras || []).map((o) => ({ id: o.chave, titulo: o.titulo })),
      // o índice guarda a chave curta ("f603"): a montagem pede a longa ("filme:603")
      ...obrasDubladas.map((curta) => ({ id: chaveLonga(curta) })).filter((c) => c.id),
    ]), ranking, (c) => c.id)
  }
  if (tipo === 'personagem') {
    // o personagem dos títulos mais populares primeiro (vale a obra mais popular em que ele aparece)
    const origem = [...destaques.flatMap((v) => v.obras || []), ...personagensDasVozes]
    const porNome = new Map()
    for (const o of origem) {
      const nome = String(o.personagem || '').replace(/\s*\((voz|voice)\)\s*$/i, '').trim()
      if (nome.length < 3 || /^(self|himself|herself|ele mesmo|ela mesma|narrador|narrator)$/i.test(nome)) continue
      const id = normalizarNome(nome)
      const c = porNome.get(id) || porNome.set(id, { id, nome, chaves: [] }).get(id)
      if (o.chave) c.chaves.push(String(o.chave))
    }
    return ordenarPorPopularidade([...porNome.values()], ranking, (c) => c.chaves)
  }
  return [{ id: 'app' }]
}

/* PNG do desenho → JPEG no Storage → o endereço público */
async function publicar(dia, tipo, pngs) {
  const [{ pngParaJpeg }, { enviarImagemDoPost }] = await Promise.all([import('@/services/cartaoDivulgacao'), import('@/repositorios/agendaPosts')])
  const urls = []
  for (const [i, png] of pngs.entries()) {
    const jpeg = await pngParaJpeg(png.blob, 0.9)
    URL.revokeObjectURL(png.url)
    urls.push(await enviarImagemDoPost(nomeDoArquivo(dia, tipo, i + 1), jpeg))
  }
  return urls
}

async function mosaico({ nome, foto, pecas, cor }) {
  const { gerarMosaico } = await import('@/services/mosaicoVoz')
  const ids = new Set(escolhaInicialDoMosaico(pecas, FORMATO_TIKTOK)) // os ids dos que cabem
  const usadas = pecas.filter((p) => ids.has(p.id))
  const reserva = pecas.filter((p) => !ids.has(p.id))
  const png = await gerarMosaico({ formato: FORMATO_TIKTOK, nome, foto, cor, pecas: usadas, reserva, marca: false })
  return { png, usadas }
}

/* um candidato → { alvo, legenda, pngs } ou null (não rende: o próximo entra) */
async function montarCandidato(tipo, c, { dia, material }) {
  const cor = corDoDia(dia)
  const dados = await import('@/services/dadosDosMosaicos')
  if (tipo === 'dublador') {
    const { voz, pecas } = await dados.dadosDoMosaicoDeVoz(c.id, { nome: c.nome, foto: c.foto })
    if (pecas.length < MIN_QUADROS || !voz.foto) return null
    const { png, usadas } = await mosaico({ nome: voz.nome, foto: voz.foto, pecas, cor })
    return { alvo: { id: voz.id, nome: voz.nome }, legenda: legendaDoMosaico({ nome: voz.nome, pecas: usadas }), pngs: [png] }
  }
  if (tipo === 'personagem') {
    const grupo = (await dados.gruposDoPersonagem(c.nome, 3)).find((g) => g.vozes.size >= MIN_VOZES_PERSONAGEM)
    if (!grupo) return null
    const { pecas, imagens } = await dados.dadosDoMosaicoDePersonagem(grupo)
    const foto = imagens[0]?.imagem || null
    if (pecas.length < MIN_VOZES_PERSONAGEM || !foto) return null
    const { png, usadas } = await mosaico({ nome: grupo.nome, foto, pecas, cor })
    return { alvo: { id: normalizarNome(grupo.nome), nome: grupo.nome }, legenda: legendaDoPersonagem({ nome: grupo.nome, pecas: usadas }), pngs: [png] }
  }
  if (tipo === 'obra') {
    const o = await dados.dadosDoMosaicoDeObra(c.id)
    if (o.pecas.length < MIN_QUADROS || !o.poster) return null
    const { png, usadas } = await mosaico({ nome: o.titulo, foto: o.poster, pecas: o.pecas, cor })
    return { alvo: { id: c.id, nome: o.titulo }, legenda: legendaDaObra({ titulo: o.titulo, ano: o.ano, estudio: o.estudio, pecas: usadas }), pngs: [png] }
  }
  // o app: o carrossel (o app, os números e o convite), com o canal "tiktok" no link do convite
  const { gerarImagemDivulgacao } = await import('@/composables/useMaterialDivulgacao')
  const { slides } = slidesDoCarrossel({ escolhidos: ['app', 'numeros', 'lista'], formato: 'feed', cor, posteres: material.posteres, numeros: material.numeros, canal: 'tiktok' })
  if (!slides.length) return null
  const pngs = []
  for (const s of slides) pngs.push(await gerarImagemDivulgacao(s))
  return { alvo: { id: `app-${dia}`, nome: 'O Must Watch' }, legenda: legendaDoCarrossel({ slides, numeros: material.numeros }), pngs }
}

/*
 * O post de um dia: tenta os candidatos na ordem até um render; `pular` passa os N primeiros que
 * renderiam (o "Trocar" da tela). usados: { id: dia } do tipo (agendaPosts/config → recentes);
 * evitar: os ids já escolhidos na semana. aoAndar(texto) conta o que está fazendo.
 *   → o post (utils/agendaPosts.js → postVazio, preenchido) ou, sem candidato, o post com `erro`
 */
export async function prepararDia({ dia, tipo, fontes, material = {}, usados = {}, evitar = new Set(), pular = 0, aoAndar = () => {} }) {
  // dublador: na ordem exata (do que tem mais títulos), sem sortear entre os primeiros
  const lista = candidatosDoDia(candidatosDoTipo(tipo, fontes), { usados, evitar, dia, semente: `${dia}:${tipo}`, embaralhar: tipo !== 'dublador' })
  let rendeu = 0
  for (const c of lista.slice(0, MAX_TENTATIVAS + pular)) {
    aoAndar(c.nome || c.titulo || (tipo === 'app' ? 'o carrossel do app' : c.id))
    try {
      const r = await montarCandidato(tipo, c, { dia, material })
      if (!r) continue
      if (rendeu++ < pular) { r.pngs.forEach((p) => URL.revokeObjectURL(p.url)); continue }
      aoAndar('enviando a imagem')
      const imagens = await publicar(dia, tipo, r.pngs)
      return { ...postVazio(tipo), alvo: r.alvo, legenda: r.legenda, imagens, tentativa: pular, preparadoEm: Date.now() }
    } catch (e) {
      console.warn('[agenda] candidato falhou', tipo, c.id, e)
    }
  }
  return { ...postVazio(tipo), erro: `Não achei ${tipo === 'personagem' ? 'um personagem com 3 vozes ou mais' : 'conteúdo que renda'} para este dia. Tente "Trocar" ou mude o tipo.` }
}
