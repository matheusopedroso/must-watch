/*
 * Os dados dos mosaicos da Divulgação (o da voz, o do personagem e o da obra), sem depender da tela:
 * as telas de cada mosaico (components/admin/divulgacao/GeradorMosaico*.vue) e a Agenda de posts
 * (que monta a semana sozinha) usam os mesmos. As regras puras ficam em utils/mosaicoVoz.js,
 * utils/mosaicoPersonagem.js e utils/mosaicoObra.js; aqui só o que lê o banco e o TMDB.
 *
 * Os títulos mais populares no Brasil vêm primeiro (services/popularidade.js: um arquivo estático,
 * sem leitura do banco).
 * Custos (as leituras de sempre de cada tela):
 *   voz         1 leitura (dubladores/{id}, que já traz os personagens em destaque) + a foto do cadastro (pessoas/{id}, guardada no aparelho)
 *   personagem  o índice de personagens (a parte da busca, na memória da sessão) + 1 leitura por voz
 *               (o cadastro, guardado no aparelho) + até 4 índices de voz (o rosto do personagem na wiki)
 *   obra        1 leitura (dublagens/{obra}) + a ficha do TMDB (em cache) + o cadastro das vozes
 */
import { imagem } from '@/services/tmdb/imagens'
import { detalhes } from '@/services/tmdb/detalhes'
import { MAX_VOZES_DO_ELENCO, elencosDoTitulo, versoesDoCartao } from '@/utils/cartaoDivulgacao'
import { gruposDePersonagem, imagensDoPersonagem, pecasDoPersonagem } from '@/utils/mosaicoPersonagem'
import { pecasComDestaques, pecasDoMosaico } from '@/utils/mosaicoVoz'
import { pecasDaObra } from '@/utils/mosaicoObra'
import { carregarRankingPopular } from '@/services/popularidade'

/* uma voz: { voz: { id, nome, foto }, pecas } (a foto é a das telas: a enviada ou a da wiki contam) */
export async function dadosDoMosaicoDeVoz(id, { nome = '', foto = null } = {}) {
  const [{ carregarPerfilEDublagensDoDublador }, { fotoFinalDaVoz }] = await Promise.all([
    import('@/repositorios/dublagens/dubladores'), import('@/services/fotosDasVozes'),
  ])
  const [{ obras, perfil }, ranking] = await Promise.all([carregarPerfilEDublagensDoDublador(String(id)), carregarRankingPopular()])
  const fotoFinal = await fotoFinalDaVoz(String(id), foto || null).catch(() => null)
  return { voz: { id: String(id), nome: perfil?.nome || nome || '', foto: fotoFinal || foto || null }, pecas: pecasComDestaques(pecasDoMosaico(obras, ranking), perfil?.personagensDestaque) }
}

/* o personagem pelo nome: os grupos (o mesmo personagem de todas as obras, junto), os mais dublados primeiro */
export async function gruposDoPersonagem(texto, max = 8) {
  const { buscarPersonagens } = await import('@/repositorios/indices')
  return gruposDePersonagem(await buscarPersonagens(texto, 200).catch(() => [])).slice(0, max)
}

/*
 * Um grupo de personagem: { pecas, imagens } — as vozes (com a foto do cadastro delas) e as imagens
 * possíveis do quadro grande (o rosto na wiki, que vem do índice das 4 vozes que mais o dublaram, e
 * os pôsteres das obras). Precisa das stores (Pinia já instalado: chame de dentro do app).
 */
export async function dadosDoMosaicoDePersonagem(grupo) {
  const [{ useDubladoresStore }, { usePessoasStore }] = await Promise.all([import('@/stores/dubladores'), import('@/stores/pessoas')])
  const dubladores = useDubladoresStore()
  const pessoas = usePessoasStore()
  await dubladores.carregar().catch(() => [])
  // a foto de cada voz pode estar no cadastro dela (pessoas/): lê os cadastros de uma vez
  await pessoas.carregarVarios([...grupo.vozes])
  const fotoDe = (id) => {
    const item = dubladores.itens.find((d) => String(d.id) === String(id))
    const foto = pessoas.fotoFinal?.(id, item?.foto || null) || item?.foto || null
    return foto ? imagem(foto, 'm') : null
  }
  const ranking = await carregarRankingPopular()
  const pecas = pecasDoPersonagem(grupo, fotoDe, ranking)
  const { carregarPerfilEDublagensDoDublador } = await import('@/repositorios/dublagens/dubladores')
  const lidas = await Promise.all(pecas.slice(0, 4).map((p) => carregarPerfilEDublagensDoDublador(p.id).catch(() => ({ obras: [] }))))
  return { pecas, imagens: imagensDoPersonagem(grupo, lidas.flatMap((l) => l.obras || []), ranking) }
}

/*
 * Um título (o resultado da busca do TMDB ou a ficha: { tipo, id, chave, titulo, ano, poster, generoIds }):
 *   → { titulo, ano, poster, animacao, versoes, elencos, totalVersoes }
 * versoes: as dublagens lado a lado (cartão); elencos: quem dubla cada personagem, por dublagem
 * (a mais recente por último). As fotos das vozes são as das telas (services/fotosDasVozes.js).
 */
export async function dadosDoTitulo(m, { maxVozes = MAX_VOZES_DO_ELENCO } = {}) {
  const { carregarDublagens } = await import('@/repositorios/dublagens/obra')
  const [ficha, dublagem] = await Promise.all([detalhes(m.tipo, m.id, { comNotas: false }), carregarDublagens(m.chave)])
  const dados = {
    atores: dublagem.atores,
    elenco: [...(ficha.elenco || []), ...(ficha.elencoSecundario || [])],
    versoes: dublagem.ficha?.versoes || [],
  }
  // animação: a foto do ator no TMDB é a de quem fez a voz original, não do personagem
  const animacao = (ficha.generoIds || m.generoIds || []).map(Number).includes(16)
  const { comFotosFinais } = await import('@/services/fotosDasVozes')
  const comFotos = async (grupos) => {
    const linhas = await comFotosFinais(grupos.flatMap((g) => g.linhas))
    let i = 0
    return grupos.map((g) => ({ ...g, linhas: g.linhas.map(() => linhas[i++]) }))
  }
  const [versoes, elencos] = await Promise.all([comFotos(versoesDoCartao(dados)), comFotos(elencosDoTitulo({ ...dados, max: maxVozes }))])
  return { titulo: m.titulo || ficha.titulo, ano: m.ano || ficha.ano || '', poster: m.poster || ficha.poster || null, animacao, versoes, elencos, totalVersoes: dados.versoes.length }
}

/* a obra pela chave ("serie:4608"), pronta para o mosaico: { titulo, ano, poster, estudio, pecas } (a dublagem mais recente) */
export async function dadosDoMosaicoDeObra(chave) {
  const [tipo, id] = String(chave || '').split(':')
  if (!['filme', 'serie'].includes(tipo) || !/^\d+$/.test(id || '')) throw new Error(`chave de título inválida: ${chave}`)
  const ficha = await detalhes(tipo, Number(id), { comNotas: false })
  const t = await dadosDoTitulo({ ...ficha, tipo, id: Number(id), chave }, { maxVozes: 200 })
  const elenco = t.elencos.at(-1) || null
  const pecas = pecasDaObra(elenco?.linhas || []).map((p) => ({ ...p, imagem: p.imagem ? imagem(p.imagem, 'm') : null }))
  return { titulo: t.titulo, ano: t.ano, poster: t.poster, estudio: elenco?.estudio || '', pecas }
}
