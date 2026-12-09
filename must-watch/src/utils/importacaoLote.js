/*
 * Importação de dublagens em lote (admin, composables/useImportacaoLote.js), na parte que é
 * só REGRA: as categorias, o estado salvo, o que pode ser pulado, somar os resultados e
 * retomar do banco. Nada aqui consulta nem grava. Testes em tests/importacao-lote.test.mjs.
 */

/*
 * As categorias da Dublagem Wiki, com o nome EXATO (a wiki diferencia maiúsculas depois da 1ª
 * letra: "Séries animadas" tinha 1 página; "Séries Animadas", 1.587). As páginas das
 * subcategorias não aparecem na categoria-mãe: Novelas, Minisséries, Dramas Coreanos e
 * Telefilmes são subcategorias de Séries/Filmes e entram à parte. Página repetida entre
 * categorias é pulada pelo banco ("puladas"). tipo 'ambos': séries e filmes misturados
 * (services/importacaoEmLote.js tenta como série e depois como filme).
 * Tamanhos em nov/2026: Filmes 6.388 · Séries 1.793 · Desenhos animados 2.215 · Séries Animadas
 * 1.587 · Filmes Animados 1.158 · Séries de anime 739 · Novelas 430 · Filmes de anime 292 ·
 * Dramas Coreanos 228 · Minisséries 132 · Telefilmes 74.
 * Dez/2026: numa amostra de 8.196 páginas dubladas, 739 filmes e séries não estavam em nenhuma das acima —
 * Anime (233 de fora), Reality Show (219), Documentários (153), Curtas animados (127) e páginas sem
 * categoria de tipo nenhuma. Para essas, "Todas as dublagens" percorre as "Dublagens dos anos …" (toda
 * produção dublada tem), sem os jogos (que não existem no TMDB).
 *   todas: a lista vem de várias categorias (services/dublagemWiki/api.js → listarTodasAsDublagens);
 *          não dá para começar a partir de um título.
 */
export const CATEGORIAS = [
  // não é uma categoria: as páginas criadas ou editadas na wiki desde a última vez, de qualquer
  // uma das categorias abaixo (services/novidadesWiki.js); o tipo sai das categorias de cada página.
  // Ao terminar, começa de novo sozinho na próxima vez, a partir de onde parou.
  { nome: 'Novidades da wiki', tipo: 'pelaCategoria', novidades: true, repetir: true },
  { nome: 'Filmes', tipo: 'filme' },
  { nome: 'Séries', tipo: 'serie' },
  { nome: 'Séries de anime', tipo: 'serie' },
  { nome: 'Filmes de anime', tipo: 'filme' },
  { nome: 'Séries Animadas', tipo: 'serie' },
  { nome: 'Filmes Animados', tipo: 'filme' },
  { nome: 'Desenhos animados', tipo: 'ambos' },
  { nome: 'Novelas', tipo: 'serie' },
  { nome: 'Minisséries', tipo: 'serie' },
  { nome: 'Dramas Coreanos', tipo: 'serie' },
  { nome: 'Telefilmes', tipo: 'filme' },
  { nome: 'Anime', tipo: 'ambos' },
  { nome: 'Documentários', tipo: 'ambos' },
  { nome: 'Reality Show', tipo: 'serie' },
  { nome: 'Curtas animados', tipo: 'ambos' },
  { nome: 'Todas as dublagens', tipo: 'ambos', todas: true },
]
/* as categorias da wiki que "Todas as dublagens" percorre, nesta ordem (as mais novas primeiro) */
export const CATEGORIAS_DAS_DECADAS = ['Dublagens dos anos 2020', 'Dublagens dos anos 2010', 'Dublagens dos anos 2000', 'Dublagens dos anos 90', 'Dublagens dos anos 80', 'Dublagens dos anos 70', 'Dublagens dos anos 60', 'Dublagens dos anos 50']
/* página de jogo (não existe no TMDB: pode casar errado com o filme de mesmo nome) */
export const ehCategoriaDeJogo = (nome) => /^(Categoria:)?Jogos\b/i.test(String(nome || ''))
export const categoriaPorNome = (nome) => CATEGORIAS.find((c) => c.nome === nome) || CATEGORIAS[0]
/* as categorias de verdade da wiki (sem as Novidades): a Cobertura conta as páginas delas */
export const CATEGORIAS_DA_WIKI = CATEGORIAS.filter((c) => !c.novidades && !c.todas)

/*
 * A situação de cada categoria para a lista (o progresso salvo em indices/importacaoLote: 1 leitura):
 * 'concluida' | 'andamento' | '' — as Novidades nunca "concluem" (recomeçam sozinhas).
 */
export function situacaoDasCategorias(progressos = {}) {
  const saida = {}
  for (const c of CATEGORIAS) {
    const p = progressos?.[c.nome]
    saida[c.nome] = !p || c.novidades ? '' : p.terminou ? 'concluida' : (p.ultima || p.continuar) ? 'andamento' : ''
  }
  return saida
}
export const rotuloDaCategoria = (nome, situacao) => `${nome}${situacao === 'concluida' ? ' ✓' : situacao === 'andamento' ? ' (em andamento)' : ''}`

export const PAUSA_ENTRE_PAGINAS = 1200 // ms — não sobrecarrega a wiki nem o TMDB
export const SALVAR_A_CADA = 10 // páginas (além de a cada bloco e ao pausar)
export const MAX_ERROS_SEGUIDOS = 5 // provavelmente a wiki ou a conexão caiu: pausa
export const LIMITE_VISTAS = 1500 // páginas lembradas no navegador (o localStorage tem ~5 MB)
export const MAX_REGISTRO = 50 // "Últimas páginas"

const DIA = 24 * 60 * 60 * 1000
const NOVA_TENTATIVA_SEM_CORRESPONDENCIA = 30 * DIA

export const estadoInicial = (categoria = 'Filmes') => ({
  categoria,
  continuar: null,    // cursor da wiki para o próximo bloco de 50
  aPartirDe: '',      // sem cursor: começa neste título (ordem alfabética)
  ultima: '',         // última página processada (para saber onde parou)
  fila: [],           // páginas do bloco atual que faltam processar
  terminou: false,
  totais: { processadas: 0, importadas: 0, atores: 0, jaTinham: 0, semCorrespondencia: 0, erros: 0, puladas: 0 },
})

export const jaComecou = (estado) => estado.totais.processadas > 0 || estado.fila.length > 0

export const ROTULOS = {
  importado: 'importado',
  'ja-tem': 'já tinha dublagem',
  'nada-novo': 'nada novo',
  'sem-correspondencia': 'não achei no TMDB com segurança',
  'sem-tabela': 'página sem tabela de elenco',
  erro: 'erro',
}

// motivo da auditoria para cada resultado da importação (os demais não são problema)
export const MOTIVO_AUDITORIA = { erro: 'erro', 'sem-tabela': 'sem-tabela', 'sem-correspondencia': 'sem-correspondencia' }

/* ─── páginas já vistas neste navegador: título -> { status, em } ─────────────── */

/* resultados definitivos não adianta tentar de novo; "não achei no TMDB" pode mudar (TMDB ou
   wiki corrigidos) e volta depois de 30 dias; erro sempre tenta de novo */
export function podePular(vista, agora = Date.now()) {
  if (!vista?.status) return false
  if (['importado', 'ja-tem', 'nada-novo', 'sem-tabela'].includes(vista.status)) return true
  if (vista.status === 'sem-correspondencia') return agora - Number(vista.em || 0) < NOVA_TENTATIVA_SEM_CORRESPONDENCIA
  return false
}

/* junta as novas e guarda só as `limite` mais recentes */
export function vistasLimitadas(vistas, novas, limite = LIMITE_VISTAS) {
  const todas = Object.entries({ ...vistas, ...novas })
  return Object.fromEntries(todas.length > limite
    ? todas.sort((a, b) => (b[1].em || 0) - (a[1].em || 0)).slice(0, limite)
    : todas)
}

export function semAsVistas(vistas, paginas) {
  const memoria = { ...vistas }
  for (const p of paginas) delete memoria[p]
  return memoria
}

/* os links de cada página: o atual e o antigo (com "/pt-br", de antes da correção do endereço da wiki) */
export function linksDasPaginas(titulos, urlDaPagina) {
  const links = new Map()
  for (const t of titulos) {
    const url = urlDaPagina(t)
    links.set(url, t)
    links.set(url.replace('dublagem.fandom.com/', 'dublagem.fandom.com/pt-br/'), t)
  }
  return links
}

/* as que o banco já tem: pelo número fixo da página na wiki ou pelo link da fonte (importações antigas) */
export function paginasNoBanco(pendentes, pageids, noBanco, links) {
  return new Set([
    ...pendentes.filter((t) => pageids[t] && noBanco.pageids.has(pageids[t])),
    ...[...noBanco.urls].map((url) => links.get(url)).filter(Boolean),
  ])
}

/* ─── resultados ───────────────────────────────────────────────────────────── */

/* soma um resultado nos totais (devolve os totais novos) */
export function somarResultado(totais, { status, atores, dublanet } = {}) {
  const t = { ...totais, processadas: totais.processadas + 1 }
  if (status === 'importado') {
    t.importadas++
    t.atores += atores || 0
    // o complemento do DubLanet (services/importacaoEmLote.js): títulos e atores que vieram de lá
    if (dublanet) { t.dublanetTitulos = (t.dublanetTitulos || 0) + 1; t.dublanetAtores = (t.dublanetAtores || 0) + dublanet }
  }
  else if (status === 'ja-tem' || status === 'nada-novo') t.jaTinham++
  else if (status === 'erro') t.erros++
  else t.semCorrespondencia++
  return t
}

/* a linha enxuta de "Últimas páginas": só o que a lista mostra */
export function entradaDoRegistro(pagina, resultado, agora = Date.now()) {
  const { status, titulo, chave, tipo, id, atores, mensagem, dublanet, dublanetUrl, divergencias, dublanetErro, dublanetPendente } = resultado
  return {
    pagina, status, titulo, chave, tipo, id, atores, mensagem: mensagem ? String(mensagem).slice(0, 160) : undefined, em: agora,
    // o complemento do DubLanet: "+N do DubLanet", o tópico e as divergências mandadas à Auditoria
    ...(dublanet ? { dublanet } : {}), ...(dublanetUrl ? { dublanetUrl } : {}), ...(divergencias ? { divergencias } : {}),
    ...(dublanetErro ? { dublanetErro: String(dublanetErro).slice(0, 120) } : {}),
    ...(dublanetPendente ? { dublanetPendente: true } : {}), // o DubLanet fora: ficou na fila para completar
  }
}

/* ─── retomar ──────────────────────────────────────────────────────────────── */

/*
 * O progresso salvo no Firestore → o estado daqui (null se não há o que retomar). O cursor
 * aponta para o próximo bloco; sem cursor (bloco final ou antigo), recomeça pelo título onde parou.
 */
export function estadoRetomado(estado, salvo) {
  if (!salvo || (!salvo.continuar && !salvo.ultima)) return null
  return {
    ...estado,
    continuar: salvo.continuar || null,
    aPartirDe: salvo.continuar ? '' : salvo.ultima || '',
    ultima: salvo.ultima || '',
    terminou: Boolean(salvo.terminou),
    totais: { ...estadoInicial().totais, ...(salvo.totais || {}) },
  }
}

export const progressoParaSalvar = (estado) => ({
  continuar: estado.continuar, ultima: estado.ultima, terminou: estado.terminou, totais: estado.totais,
})

export const avisoErrosNaFila = (n) => `${n} ${n === 1 ? 'página com erro voltou' : 'páginas com erro voltaram'} para a fila.`
