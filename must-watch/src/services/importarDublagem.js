/*
 * Importação de dublagem — o lado do NAVEGADOR. A decisão (ler, casar com o elenco, achar cada dublador,
 * o que entra) é do motor (utils/motorDeImportacao.js), o mesmo do servidor; daqui saem as peças de rede
 * do app: o TMDB (busca e pessoa, em cache), o cadastro (desativados, apelidos, o índice da Busca), as fotos
 * dos personagens da wiki e o nome latino guardado no aparelho. As exportações são as mesmas de antes.
 */
import { buscarAtores } from '@/services/tmdb/busca'
import { origemDaPessoa } from '@/services/tmdb/pessoas'
import { carregarApelidosDublagem, carregarPessoasDesativadas } from '@/repositorios/pessoas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { fonteDaWiki } from '@/services/fontes/wiki'
import { fonteDoDublanet } from '@/services/fontes/dublanet'
import { tituloDaPaginaWiki } from '@/utils/fontes'
import { lerFichaDublagem, lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { lembrarNomeLatino } from '@/services/nomesLatinos'
import { nomeLatino } from '@/utils/nomeLatino'
import { atorLocalDaLinha } from '@/utils/pessoaLocal'
import { avaliarPagina, linhasSeguras, ordenarCandidatas } from '@/utils/correspondenciaWiki'
import { criarMotorDeImportacao } from '@/utils/motorDeImportacao'

export { atorLocalDaLinha }

// a lista final de cada ator e a ficha somada: regra pura (utils/listaImportacao.js); daqui seguem exportadas
export { entradasDaImportacao, estudiosUsados, listaFinal, mesmoDublador } from '@/utils/listaImportacao'

/*
 * Apelidos aprendidos (indices/apelidosDublagem): lidos uma vez por sessão.
 */
let apelidosPromessa = null
const apelidos = () => (apelidosPromessa ||= carregarApelidosDublagem().catch(() => ({})))
export const esquecerApelidosEmCache = () => { apelidosPromessa = null }

/*
 * As fotos dos personagens (coluna "Imagens" da tabela da wiki): os arquivos viram endereços, 1
 * consulta à wiki a cada 50 (não ao banco). Cada dublador fica com a foto do personagem da linha
 * dele (a do Luffy criança vai para o Ma Zink; a do Luffy, para a Carol Valença).
 */
async function resolverImagensDosPersonagens(linhas = []) {
  const arquivos = linhas.flatMap((l) => (l.dubladores || []).map((d) => d.imagemArquivo)).filter(Boolean)
  if (!arquivos.length) return
  const { urlsDasImagensWiki } = await import('@/services/dublagemWiki/api')
  const urls = await urlsDasImagensWiki(arquivos)
  for (const d of linhas.flatMap((l) => l.dubladores || [])) {
    if (d.imagemArquivo && urls.get(d.imagemArquivo)) d.imagem = urls.get(d.imagemArquivo)
    delete d.imagemArquivo
  }
}


// as peças do navegador para o motor (utils/motorDeImportacao.js tem a descrição de cada uma)
const motor = criarMotorDeImportacao({
  buscarAtores,
  origemDaPessoa,
  // pessoas desativadas (homônimos: o ator Mário Tupinambá, pai do dublador de mesmo nome): lidas uma vez, em cache
  desativadas: () => carregarPessoasDesativadas().catch(() => ({})),
  apelidos,
  // os dubladores que o app já tem (a mesma lista da tela de Dubladores, guardada no aparelho por 1 dia: sem leitura a mais)
  async dubladoresDoApp() {
    const { useDubladoresStore } = await import('@/stores/dubladores')
    return useDubladoresStore().carregar()
  },
  // o índice de estúdios (os apelidos: estúdio que mudou de nome ou foi juntado), o mesmo que a lista já leu
  async indiceEstudios() {
    const { useEstudiosStore } = await import('@/stores/estudios')
    const estudios = useEstudiosStore()
    await estudios.carregar()
    return { estudios: estudios.itens, apelidos: estudios.apelidos }
  },
  resolverImagens: resolverImagensDosPersonagens,
  // os cartões do elenco passam a mostrar o nome latino sem consultar de novo. Só o nome ACHADO:
  // lista vazia também é consulta que falhou, e gravar '' faria o aparelho nunca mais buscar
  aoAcharNomesLatinos: (elenco) => elenco.forEach((p) => {
    const achado = p.outrosNomes ? nomeLatino(p.nome, p.outrosNomes) : null
    if (achado) lembrarNomeLatino(p.id, achado)
  }),
})

export const {
  completarNomesDoElenco, casadosNaPagina, montarLinhas, escolherAtor, elencoParaEscolher, listaDaPendencia, vozesDaPrevia, dubladorNoTmdb,
} = motor

/* ------------------------------------------------------------------
 * Escolha automática da página
 * ------------------------------------------------------------------ */
/*
 * Ficha da dublagem direto da wiki (botão "Puxar da wiki" no editor da ficha).
 * Usa a página já ligada à obra (fonte da importação); sem ela, procura com as
 * mesmas regras de segurança da importação automática. Devolve { versoes, pagina } ou null.
 */
export async function buscarFichaNaWiki(midia, fonte, existentesDe) {
  let wikitexto = ''
  // título da página: o salvo na fonte ou o que está no link (".../wiki/Título")
  const tituloDaFonte = fonte?.titulo || tituloDaPaginaWiki(fonte?.url)
  let pagina = tituloDaFonte ? { titulo: tituloDaFonte, url: fonte.url } : null
  if (pagina) wikitexto = (await fonteDaWiki.ler({ titulo: pagina.titulo })).texto
  if (!wikitexto) {
    const achado = await encontrarPaginaAutomatica(midia, existentesDe)
    if (!achado) return null
    pagina = { titulo: achado.pagina.titulo, url: achado.pagina.url }
    wikitexto = (await fonteDaWiki.ler({ titulo: achado.pagina.titulo })).texto
  }
  const ficha = normalizarFicha(lerFichaDublagem(wikitexto))
  return ficha.versoes.length ? { ...ficha, pagina } : { versoes: [], pagina }
}

/*
 * Procura a página da obra e confere se é a certa antes de usar: atores do elenco do TMDB na
 * tabela e, de preferência, título/ano conferindo — e nunca uma página que contradiz os dois
 * (a continuação ou o remake, com elenco em comum). Devolve { pagina, resultado } ou null.
 */
// opcoes: as da prévia do modal (escolhas lembradas, soPersonagem…), para montarLinhas; devolve também o texto lido
export async function encontrarPaginaAutomatica(midia, existentesDe, personagemDe, opcoes = {}) {
  // as candidatas: os nomes "Título (ano)" que existem, depois a busca (services/fontes/wiki.js)
  const { candidatas, titulos, ano } = await fonteDaWiki.candidatasDaObra(midia)

  // título e ano no nome primeiro, depois título igual (a busca às vezes põe a continuação na frente);
  // no máximo 4 leituras. A escolha usa a prova barata (casadosNaPagina); a prévia completa só sai para a escolhida.
  let melhor = null
  for (const candidata of ordenarCandidatas(candidatas, titulos, ano).slice(0, 4)) {
    const pagina = await fonteDaWiki.ler({ titulo: candidata.titulo })
    if (!pagina.texto) continue
    const avaliacao = avaliarPagina({
      titulo: pagina.titulo,
      ...lerInfoboxObra(pagina.wikitexto),
      ...(await casadosNaPagina(pagina.wikitexto, midia)),
    }, { titulos, ano: midia?.ano })
    // regras em utils/correspondenciaWiki.js: elenco + título/ano, e nunca uma continuação ou remake
    if (!avaliacao.confiavel) continue
    if (!melhor || avaliacao.pontos > melhor.pontos) melhor = { pontos: avaliacao.pontos, anoBate: avaliacao.anoBate, pagina }
    if (avaliacao.certeza) break // título e ano conferem: as outras não têm como ganhar
  }
  if (!melhor) return null
  const resultado = await montarLinhas(melhor.pagina.wikitexto, midia, existentesDe, { ...opcoes, personagemDe })
  return { pontos: melhor.pontos, anoBate: melhor.anoBate, pagina: melhor.pagina.fonte, resultado, texto: melhor.pagina.wikitexto }
}

// o que a importação automática (e em lote) pode gravar sozinha: regra em utils/correspondenciaWiki.js
export { linhasSeguras }

/*
 * O DubLanet (o índice, a ficha pelo servidor, o site fora do ar): services/fontes/dublanet.js.
 * O erro 'dublanet-fora' mora lá; daqui segue exportado para quem já importava deste arquivo.
 */
export { erroDublanetFora } from '@/services/fontes/dublanet'

/*
 * A 2ª tentativa da importação automática, quando a wiki não tem a dublagem: o tópico do DubLanet
 * pelo índice (utils/indiceDublanet.js), só se for um único e sem versão; lê a ficha (pelo servidor)
 * e casa como no Importar dublagem. → { fonte, topico, resultado, seguras } ou { motivo }
 *   lidas: o que fonteDoDublanet.lerDaObra já trouxe (a importação em lote lê antes de gravar); sem ele, lê agora
 */
export async function encontrarTopicoAutomatico(midia, existentesDe, personagemDe, lidas = null, opcoes = {}) {
  return motor.escolherTopicoDaObra(midia, lidas || (await fonteDoDublanet.lerDaObra(midia)), existentesDe, personagemDe, opcoes)
}
