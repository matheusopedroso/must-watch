/*
 * Importação em lote a partir da própria Dublagem Wiki.
 *
 * Para cada página da wiki (vinda de uma categoria como "Filmes" ou "Séries"):
 *   1. lê o título original e o ano no infobox;
 *   2. procura o título no TMDB (até 3 candidatos);
 *   3. confere cada candidato pelo elenco — mesmas regras da importação automática
 *      (utils/correspondenciaWiki.js: elenco + título/ano, nunca a continuação ou o remake),
 *      com a prova barata (sem buscar dubladores no TMDB);
 *   4. grava só o que é seguro: atores do elenco que ainda não têm dublador.
 */
import { detalhes } from '@/services/tmdb/detalhes'
import { tmdb } from '@/services/tmdb/cliente'
import { fonteDaWiki } from '@/services/fontes/wiki'
import { lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { casadosNaPagina, entradasDaImportacao, estudiosUsados, linhasSeguras, montarLinhas } from '@/services/importarDublagem'
import { avaliarPagina } from '@/utils/correspondenciaWiki'
import { completudeDaDublagem } from '@/utils/completudeDublagem'

// Candidatos no TMDB: título original e título da página, com e sem ano
async function candidatosTmdb(tipo, titulos, ano) {
  const rota = tipo === 'serie' ? 'search/tv' : 'search/movie'
  const campoAno = tipo === 'serie' ? 'first_air_date_year' : 'year'
  const ids = []
  for (const titulo of titulos) {
    for (const comAno of ano ? [true, false] : [false]) {
      const params = { query: titulo, include_adult: false }
      if (comAno) params[campoAno] = ano
      const d = await tmdb(rota, params)
      for (const r of d.results || []) if (!ids.includes(r.id)) ids.push(r.id)
      if (ids.length >= 3) return ids.slice(0, 3)
    }
  }
  return ids.slice(0, 3)
}

// Remove sufixos comuns do título da página: "Toy Story (filme)", "Friends (2ª dublagem)"
const limparTituloPagina = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '').trim()

/*
 * Processa uma página. Devolve:
 *   { status: 'importado', titulo, chave, tipo, id, atores }
 *   { status: 'ja-tem' | 'nada-novo' | 'sem-correspondencia' | 'sem-tabela', titulo?, chave? }
 */
export async function importarPaginaDaWiki(tituloPagina, tipo, contexto) {
  const pagina = await fonteDaWiki.ler({ titulo: tituloPagina })
  if (!pagina.wikitexto) return { status: 'sem-tabela' }
  // sem tabela de elenco não adianta procurar no TMDB
  if (!interpretarWikitexto(pagina.wikitexto).linhas.length) return { status: 'sem-tabela' }
  // categoria com séries e filmes misturados ("Desenhos animados", utils/importacaoLote.js): tenta
  // como série e, sem correspondência, como filme — a página é lida uma vez só
  let resultado = { status: 'sem-correspondencia' }
  for (const t of tipo === 'ambos' ? ['serie', 'filme'] : [tipo]) {
    resultado = await importarComoTipo(pagina, t, contexto)
    if (resultado.status !== 'sem-correspondencia') return resultado
  }
  return resultado
}

async function importarComoTipo(pagina, tipo, { dublagens, estudios, completarComDublanet }) {
  const { tituloOriginal, ano } = lerInfoboxObra(pagina.wikitexto)
  const titulos = [...new Set([tituloOriginal, limparTituloPagina(pagina.titulo)].filter(Boolean))]
  const ids = await candidatosTmdb(tipo, titulos, ano)
  if (!ids.length) return { status: 'sem-correspondencia' }

  /*
   * Escolhe a obra antes de olhar se ela já tem dublagem: antes, a 1ª candidata com dublagem
   * "ganhava" sem conferência e a seguinte (a continuação, com elenco em comum) era importada.
   */
  let melhor = null
  for (const id of ids) {
    const midia = await detalhes(tipo, id, { comNotas: false }) // notas do OMDb não servem aqui
    const avaliacao = avaliarPagina(
      { titulo: pagina.titulo, tituloOriginal, ano, ...(await casadosNaPagina(pagina.wikitexto, midia)) },
      // inclui os títulos brasileiros antigos: a página da wiki pode ter o nome da época
      { titulos: [midia.titulo, midia.tituloOriginal, ...(midia.titulosAlternativos || [])].filter(Boolean), ano: midia.ano },
    )
    if (!avaliacao.confiavel) continue
    if (!melhor || avaliacao.pontos > melhor.pontos) melhor = { pontos: avaliacao.pontos, anoBate: avaliacao.anoBate, midia }
    if (avaliacao.certeza) break
  }

  if (!melhor) return { status: 'sem-correspondencia' }
  const { midia } = melhor
  const base = { titulo: midia.titulo, chave: midia.chave, tipo: midia.tipo, id: midia.id }
  // já cadastrada (manual ou importada antes): não mexe
  await dublagens.carregar(midia.chave)
  if (dublagens.temDublagem(midia.chave)) return { status: 'ja-tem', ...base }
  melhor.resultado = await montarLinhas(pagina.wikitexto, midia, (atorId) => dublagens.dubladoresDe(midia.chave, atorId), { personagemDe: (atorId) => dublagens.personagemDe(midia.chave, atorId) })

  const seguras = linhasSeguras(melhor.resultado, melhor.anoBate)
  if (!seguras.length) return { status: 'nada-novo', ...base }

  /*
   * "Completar com o DubLanet" e a wiki não completa o elenco principal: lê o DubLanet ANTES de gravar.
   * Fora do ar (manutenção, lento): grava a wiki e guarda a obra para depois (`faltaDublanet`, na mesma
   * gravação) — a ferramenta "Completar com o DubLanet" a completa quando o site voltar. O lote segue.
   */
  let doDublanet = null
  let faltaDublanet = false
  if (completarComDublanet?.() && faltariaVoz(midia, seguras, dublagens)) {
    const { fonteDoDublanet } = await import('@/services/fontes/dublanet')
    try {
      doDublanet = await fonteDoDublanet.lerDaObra(midia)
    } catch (erro) {
      if (erro?.code !== 'dublanet-fora') throw erro
      faltaDublanet = true
    }
  }

  const estudiosPagina = melhor.resultado.estudios
  const padrao = estudiosPagina.length === 1 ? estudiosPagina[0] : null
  for (const nome of estudiosUsados(seguras, padrao)) await estudios.adicionar(nome)

  const { entradas, ficha } = entradasDaImportacao(seguras, padrao, melhor.resultado.ficha, dublagens.fichaDe(midia.chave))
  const ok = await dublagens.definirLote(
    midia.chave,
    entradas,
    midia,
    {
      fonte: pagina.fonte,
      autoImport: { status: 'importado', pagina: pagina.url },
      revisao: 'automatica', // entra na lista "Para conferir" da Auditoria
      ficha,
      porIdentificar: melhor.resultado.porIdentificar, // a wiki diz "Por identificar": sem dublador ainda
      ...(faltaDublanet ? { faltaDublanet: true } : {}),
    },
  )
  if (!ok) throw new Error('A gravação foi recusada')
  const resultadoWiki = { status: 'importado', ...base, atores: seguras.length, ...(faltaDublanet ? { dublanetPendente: true } : {}) }
  // "Completar com o DubLanet" (chip da tela), com as fichas já lidas: falhar aqui não desfaz a wiki
  if (!doDublanet) return resultadoWiki
  try {
    return { ...resultadoWiki, ...(await completarComDublanetDepois(midia, { dublagens, estudios }, doDublanet)) }
  } catch (erro) {
    console.warn('[Must Watch] Complemento do DubLanet falhou:', erro?.message || erro)
    return { ...resultadoWiki, dublanetErro: erro?.message || String(erro) }
  }
}

/*
 * O complemento do DubLanet, depois da wiki: só se ainda falta voz no elenco principal
 * (utils/completudeDublagem.js); o tópico pelas mesmas regras da automática (services/
 * importarDublagem.js → encontrarTopicoAutomatico) e só os atores ainda sem voz — o que a wiki
 * gravou nunca é trocado; quem tem voz e outro nome no tópico vai para a Auditoria ('divergencia').
 * Sem fonte nem ficha nova: a obra continua "da wiki". → { dublanet: N, dublanetUrl?, divergencias? }
 */
/*
 * As divergências do tópico escolhido → o aviso no título ("Tem dados diferentes no DubLanet",
 * components/titulo/AlertaDublanet.vue) e a Auditoria ('divergencia'). Sem nenhuma (ou sem tópico
 * confirmado), só limpa se `limpar` (a reconferência). → quantas ficaram
 */
async function anotarDivergencias(midia, r, { dublagens, divergenciasDoTopico, textoDasDivergencias, auditoria, limpar = false }) {
  const chave = midia.chave
  // os pares que você já disse serem pessoas diferentes não viram aviso (1 leitura por sessão)
  const pares = r?.resultado ? await import('@/repositorios/pessoas').then((m) => m.carregarNaoMesmaPessoa()).catch(() => ({})) : {}
  const divergencias = r?.resultado ? divergenciasDoTopico(r.resultado, pares, r.topico?.anoBate) : []
  if (!divergencias.length) {
    if (limpar) await dublagens.marcarDublanetDiferente(chave, null)
    return 0
  }
  await dublagens.marcarDublanetDiferente(chave, {
    n: divergencias.length, url: r.fonte?.url || null, texto: textoDasDivergencias(divergencias), itens: divergencias,
    topico: { titulo: r.fonte?.titulo || r.topico?.titulo || null, forum: r.topico?.forum || null },
  })
  await auditoria.registrarProblemaDublagem({
    id: `${auditoria.idAuditoriaObra(chave)}:dublanet`, motivo: 'divergencia', origem: 'lote', titulo: midia.titulo, chave,
    url: r.fonte?.url || null, mensagem: textoDasDivergencias(divergencias),
  })
  return divergencias.length
}

/*
 * Auditoria → "Reconferir divergências": o título que já tem aviso passa de novo pelas regras de
 * hoje (o tópico certo, só ator casado pelo nome, tópico confirmado). Some o aviso falso (o do
 * desenho de mesmo nome); o verdadeiro é regravado já com o tópico e os itens novos. Não grava
 * dublagem nenhuma. Custo: o TMDB, o tópico (1 a 3) e 1 gravação; o índice do DubLanet e os pares
 * "pessoas diferentes" uma vez por sessão.
 *   chave: "filme:520720" → { n } (0 = o aviso saiu)
 */
export async function reconferirDivergencia(chave, { dublagens }) {
  const [tipo, id] = String(chave || '').split(':')
  if (!tipo || !id) return { n: 0 }
  const midia = await detalhes(tipo, id, { comNotas: false })
  await dublagens.carregar(midia.chave)
  const [{ encontrarTopicoAutomatico }, { divergenciasDoTopico, textoDasDivergencias }, auditoria] = await Promise.all([
    import('@/services/importarDublagem'), import('@/utils/indiceDublanet'), import('@/services/auditoriaDublagens'),
  ])
  const r = await encontrarTopicoAutomatico(midia, (atorId) => dublagens.dubladoresDe(midia.chave, atorId), (atorId) => dublagens.personagemDe(midia.chave, atorId))
  return { n: await anotarDivergencias(midia, r, { dublagens, divergenciasDoTopico, textoDasDivergencias, auditoria, limpar: true }) }
}

/* a wiki (as linhas seguras + o que já estava) deixaria alguém do elenco principal sem voz? */
function faltariaVoz(midia, seguras, dublagens) {
  const daWiki = new Set(seguras.map((l) => String(l.ator?.id ?? '')).filter(Boolean))
  const comVoz = (atorId) => daWiki.has(String(atorId)) || dublagens.dubladoresDe(midia.chave, atorId).length > 0
  return completudeDaDublagem(midia.elenco || [], comVoz).faltam.length > 0
}

/*
 *   extras: vão junto na gravação do DubLanet (a ferramenta: { faltaDublanet: false }, a obra sai da fila)
 *   A obra ainda sem dublagem nenhuma (a automática do título guardou para depois) ganha a fonte e a ficha
 *   do tópico, como na importação automática.
 */
async function completarComDublanetDepois(midia, { dublagens, estudios }, lidas = null, extras = {}) {
  const chave = midia.chave
  const comVoz = (atorId) => dublagens.dubladoresDe(chave, atorId).length > 0
  if (!completudeDaDublagem(midia.elenco || [], comVoz).faltam.length) return { dublanet: 0 }
  const nova = !dublagens.temDublagem(chave)
  const [{ encontrarTopicoAutomatico }, { divergenciasDoTopico, textoDasDivergencias }, auditoria] = await Promise.all([
    import('@/services/importarDublagem'), import('@/utils/indiceDublanet'), import('@/services/auditoriaDublagens'),
  ])
  const r = await encontrarTopicoAutomatico(midia, (atorId) => dublagens.dubladoresDe(chave, atorId), (atorId) => dublagens.personagemDe(chave, atorId), lidas)
  if (!r?.resultado) return { dublanet: 0 }
  // anotarDivergencias devolve QUANTAS (antes lido como lista: .length dava undefined e a tela nunca mostrava o número)
  const divergencias = await anotarDivergencias(midia, r, { dublagens, divergenciasDoTopico, textoDasDivergencias, auditoria })
  if (!r.seguras?.length) return { dublanet: 0, dublanetUrl: r.fonte?.url, divergencias }
  const padrao = r.resultado.estudios.length === 1 ? r.resultado.estudios[0] : null
  for (const nome of estudiosUsados(r.seguras, padrao)) await estudios.adicionar(nome)
  const { entradas, ficha } = entradasDaImportacao(r.seguras, padrao, nova ? r.resultado.ficha : null, dublagens.fichaDe(chave))
  const daNova = nova && r.fonte?.url ? { fonte: r.fonte, autoImport: { status: 'importado', pagina: r.fonte.url }, ficha } : {}
  const ok = await dublagens.definirLote(chave, entradas, midia, { revisao: 'automatica', ...daNova, ...extras })
  if (!ok) throw new Error('a gravação do DubLanet foi recusada')
  return { dublanet: r.seguras.length, dublanetUrl: r.fonte?.url, divergencias, gravou: true }
}

/*
 * "Completar com o DubLanet": uma obra que ficou só com a wiki (ou sem nada) porque o DubLanet estava fora
 * do ar — a marcada com `faltaDublanet`, ou qualquer importada sozinha ainda não conferida. O documento já
 * veio lido da lista (dublagens.usarLido): aqui não há leitura do banco.
 *   item: { chave, tipo, id, lido }
 * → { status: 'completado' | 'completa' | 'ja-conferida' | 'sem-dublanet', titulo, vozes, divergencias }
 * Resolvida (qualquer status), a obra sai da fila — junto com a gravação do DubLanet, quando há uma.
 * O DubLanet fora do ar lança o erro com code 'dublanet-fora' (a ferramenta pausa; a obra fica na fila).
 */
export async function completarObraPeloDublanet(item, { dublagens, estudios }) {
  dublagens.usarLido(item.chave, item.lido)
  const naFila = Boolean(item.lido?.faltaDublanet)
  const sairDaFila = async (r) => {
    if (naFila && !r.gravou) await dublagens.marcarFaltaDublanet(item.chave, false)
    return r
  }
  // o admin já conferiu com o DubLanet na página do título: não mexe
  if (item.lido?.dublanetConferido) return sairDaFila({ status: 'ja-conferida' })
  const midia = await detalhes(item.tipo, item.id, { comNotas: false })
  const base = { titulo: midia.titulo }
  const comVoz = (atorId) => dublagens.dubladoresDe(item.chave, atorId).length > 0
  if (!completudeDaDublagem(midia.elenco || [], comVoz).faltam.length) return sairDaFila({ status: 'completa', ...base })
  const { fonteDoDublanet } = await import('@/services/fontes/dublanet')
  const lidas = await fonteDoDublanet.lerDaObra(midia)
  const r = await completarComDublanetDepois(midia, { dublagens, estudios }, lidas, naFila ? { faltaDublanet: false } : {})
  await sairDaFila(r)
  return { status: r.dublanet ? 'completado' : 'sem-dublanet', ...base, vozes: r.dublanet || 0, divergencias: r.divergencias || 0 }
}
