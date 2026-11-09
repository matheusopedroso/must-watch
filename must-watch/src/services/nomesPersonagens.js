/*
 * "Nomes e fotos dos personagens" (Admin → Importar dublagens), uma obra por vez: relê a ficha da wiki
 * já ligada a ela e grava o nome brasileiro de cada personagem que ainda não tem (utils/personagemDublado.js
 * → nomesParaGravar) e a foto do personagem de cada dublador sem foto (→ imagensParaGravar: a coluna
 * "Imagens", que as importações antigas não guardavam). Ninguém entra nem sai, nenhum dublador muda.
 * Custo por obra: a leitura já veio na página da lista; 1 consulta ao TMDB (o elenco), 1 à wiki (+1 a
 * cada 50 imagens) e, se ganhou algo, 1 gravação (no documento da obra).
 *   obra: { chave, fonte, atores } (repositorios/dublagens/obra.js → lerDublagensEmPaginas)
 *   → { status: 'nomes' | 'nada-novo' | 'sem-pagina' | 'sem-ficha', titulo?, pagina?, nomes?, fotos? }
 */
import { detalhes } from '@/services/tmdb/detalhes'
import { obterWikitexto, urlsDasImagensWiki } from '@/services/dublagemWiki/api'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { completarNomesDoElenco } from '@/services/importarDublagem'
import { gravarPersonagensDaObra } from '@/repositorios/dublagens/obra'
import { casarLinha } from '@/utils/correspondenciaWiki'
import { tituloDaPaginaWiki } from '@/utils/fontes'
import { arquivosDasLinhas, imagensParaGravar, nomesParaGravar } from '@/utils/personagemDublado'

const temDublador = (atores) => Object.values(atores || {}).some((v) => Array.isArray(v?.lista) && v.lista.length)

/* a obra tem o que reler? (página da Dublagem Wiki ligada e algum dublador gravado) → o título da página ou '' */
export function paginaDaObra(obra) {
  const url = String(obra?.fonte?.url || '')
  if (!/dublagem\.(fandom|wikia)\.com/i.test(url) || !temDublador(obra?.atores)) return ''
  return obra.fonte.titulo || tituloDaPaginaWiki(url) || ''
}

export async function nomesDaObra(obra) {
  const pagina = paginaDaObra(obra)
  const [tipo, id] = String(obra?.chave || '').split(':')
  if (!pagina || !tipo || !id) return { status: 'sem-ficha' }

  const [midia, lida] = await Promise.all([detalhes(tipo, id, { comNotas: false }), obterWikitexto(pagina)])
  if (!lida.wikitexto) return { status: 'sem-pagina', titulo: midia.titulo, pagina }

  const elenco = [...(midia.elenco || []), ...(midia.elencoSecundario || [])]
  const totalTemporadas = Math.max(0, ...(midia.temporadasDetalhes || []).map((t) => t.numero))
  const linhas = interpretarWikitexto(lida.wikitexto, { totalTemporadas }).linhas
  await completarNomesDoElenco(linhas, elenco) // ator com nome em outro alfabeto (朝倉あき → "Aki Asakura")
  const casadas = linhas.map((linha) => ({ linha, ator: casarLinha(linha, elenco).ator })).filter((c) => c.ator)
  const nomes = nomesParaGravar(casadas, obra.atores)
  // as fotos: só resolve os arquivos (na wiki) se algum dublador gravado ainda está sem foto
  const semFoto = Object.values(obra.atores || {}).some((v) => (v?.lista || []).some((d) => !d?.imagem))
  const arquivos = semFoto ? arquivosDasLinhas(casadas) : []
  const listas = arquivos.length ? imagensParaGravar(casadas, obra.atores, await urlsDasImagensWiki(arquivos)) : {}
  const total = Object.keys(nomes).length
  // quantos dubladores ganharam a foto (tinham sem, agora têm)
  const fotos = Object.entries(listas)
    .reduce((n, [id, lista]) => n + lista.filter((d, i) => d.imagem && !obra.atores[id]?.lista?.[i]?.imagem).length, 0)
  if (!total && !fotos) return { status: 'nada-novo', titulo: midia.titulo, pagina }

  const ok = await gravarPersonagensDaObra(obra.chave, nomes, listas)
  if (!ok) throw new Error('A gravação foi recusada')
  return { status: 'nomes', titulo: midia.titulo, pagina, nomes: total, fotos, exemplo: Object.values(nomes)[0] || '' }
}
