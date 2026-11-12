/*
 * "Novidades da wiki" no lote de importação: a lista de páginas no formato do motor
 * (composables/motorImportacaoLote.js → deps.listarPaginas), em blocos, e o tipo de cada página.
 * As regras ficam em utils/novidadesWiki.js.
 *
 * Guardado neste navegador:
 *   mustwatch:novidades-wiki-desde   até onde já foi lido (ms) — só avança quando a lista termina
 *   mustwatch:novidades-wiki-inicio  quando a leitura atual começou (vira o "desde" ao terminar)
 *   mustwatch:novidades-wiki-tipos   título → 'filme' | 'serie' | 'ambos', das páginas na fila
 * Custo: só a wiki (1 consulta a cada 500 mudanças + 1 a cada 50 páginas para as categorias); o
 * que já está no banco é pulado pelo motor, como nas categorias.
 */
import { categoriasDasPaginas, mudancasRecentes } from '@/services/dublagemWiki/api'
import { desdeDasNovidades, tipoPelasCategorias } from '@/utils/novidadesWiki'

const CHAVE_DESDE = 'mustwatch:novidades-wiki-desde'
const CHAVE_INICIO = 'mustwatch:novidades-wiki-inicio'
const CHAVE_TIPOS = 'mustwatch:novidades-wiki-tipos'
const MAX_TIPOS = 3000
const MAX_VOLTAS = 20 // blocos de 500 mudanças lidos de uma vez até achar páginas de filme/série

const ler = (chave, padrao) => { try { const v = localStorage.getItem(chave); return v == null ? padrao : JSON.parse(v) } catch { return padrao } }
const guardar = (chave, valor) => { try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* sem espaço: segue */ } }

/* até onde as novidades já foram lidas (para a tela) */
export const desdeAtual = () => desdeDasNovidades(ler(CHAVE_DESDE, 0))

function lembrarTipos(novos) {
  const todos = { ...ler(CHAVE_TIPOS, {}), ...novos }
  const chaves = Object.keys(todos)
  guardar(CHAVE_TIPOS, chaves.length > MAX_TIPOS ? Object.fromEntries(chaves.slice(-MAX_TIPOS).map((t) => [t, todos[t]])) : todos)
}

/*
 * O próximo bloco para o motor: { titulos, pageids, continuar }. continuar null = acabou (e aí o
 * "desde" passa a ser o começo desta leitura). Lê blocos de 500 mudanças até achar páginas de
 * filme ou série — o motor para quando recebe um bloco vazio.
 */
export async function listarNovidades(_categoria, continuar = null) {
  if (!continuar) guardar(CHAVE_INICIO, Date.now())
  const desde = desdeAtual()
  let cursor = continuar
  for (let volta = 0; volta < MAX_VOLTAS; volta++) {
    const { paginas, continuar: proximo } = await mudancasRecentes({ desde, continuar: cursor })
    cursor = proximo
    const unicas = [...new Map(paginas.map((p) => [p.titulo, p])).values()]
    const tipos = {}
    for (let i = 0; i < unicas.length; i += 50) {
      const mapa = await categoriasDasPaginas(unicas.slice(i, i + 50).map((p) => p.titulo))
      for (const [titulo, cats] of mapa) {
        const tipo = tipoPelasCategorias(cats)
        if (tipo) tipos[titulo] = tipo
      }
    }
    const escolhidas = unicas.filter((p) => tipos[p.titulo])
    if (escolhidas.length || !cursor) {
      lembrarTipos(tipos)
      if (!cursor) guardar(CHAVE_DESDE, ler(CHAVE_INICIO, Date.now()))
      return {
        titulos: escolhidas.map((p) => p.titulo),
        pageids: Object.fromEntries(escolhidas.filter((p) => p.pageid).map((p) => [p.titulo, p.pageid])),
        continuar: cursor,
      }
    }
  }
  return { titulos: [], pageids: {}, continuar: cursor }
}

/* o tipo de uma página da fila (guardado na listagem; se o navegador perdeu, pergunta à wiki) */
export async function tipoDaNovidade(titulo) {
  const guardado = ler(CHAVE_TIPOS, {})[titulo]
  if (guardado) return guardado
  const mapa = await categoriasDasPaginas([titulo])
  return tipoPelasCategorias(mapa.get(titulo) || []) || 'ambos'
}
