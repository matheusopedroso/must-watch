/*
 * Etapa 1 do "Importar dublagem" (ModalImportarDublagem.vue): ESCOLHER A FONTE. As abas (wiki, DubLanet, AniList,
 * colar), a busca de cada uma e a leitura do que foi escolhido. Ler não monta nada: o texto lido vai para
 * `aoLer(texto, fonte, origem, opcoes)` — a prévia (composables/usePreviaDaImportacao.js), que diz se deu certo.
 *   midia: () => o título · aoLer: async (...) → true (a prévia abriu) | false
 * As abas: a de cada fonte mostra só os achados dela, com o total no nome. Ao abrir, se a wiki não achar nada, a
 * aba vai sozinha para a 1ª fonte que achou (até o admin escolher uma).
 */
import { computed, ref, watch } from 'vue'
import { fonteDublanet, idDoTopicoDublanet, soLinkDublanet, urlDoTopicoDublanet } from '@/utils/fichaDublanet'
import { useTopicosDublanet } from '@/composables/useTopicosDublanet'
import { ehAnime, idDoLinkAnime, soLinkAnime } from '@/utils/fichaAnilist'
import { fonteDoAnilist } from '@/services/fontes/anilist'
import { fonteDaWiki } from '@/services/fontes/wiki'
import { numero } from '@/utils/numeros'

export function useFontesDaImportacao({ midia, aoLer }) {
  const termo = ref('')
  const paginas = ref([])
  const buscando = ref(false)
  const processando = ref(false)
  const erro = ref('')
  const textoColado = ref('')

  const abaFonte = ref('wiki')
  let escolheuAba = false
  const escolherAba = (id) => { escolheuAba = true; abaFonte.value = id; erro.value = '' }

  // os tópicos do DubLanet do título (utils/indiceDublanet.js)
  const { topicos: topicosDublanet, procurar: procurarTopicos } = useTopicosDublanet(computed(() => midia()))

  async function buscarPaginas(inicial = false) {
    erro.value = ''
    buscando.value = true
    try {
      // na abertura, a fonte tenta também o título original quando o traduzido não acha nada (services/fontes/wiki.js)
      paginas.value = await fonteDaWiki.procurar(midia(), { termo: termo.value, inicial })
    } catch {
      erro.value = 'Não foi possível acessar a wiki agora. Você pode colar o código da página.'
      abaFonte.value = 'colar'
    } finally {
      buscando.value = false
    }
  }

  async function escolherPagina(pagina) {
    processando.value = true
    erro.value = ''
    try {
      const lida = await fonteDaWiki.ler({ titulo: pagina.titulo })
      return await aoLer(lida.texto, lida.fonte, 'ficha', { fonteId: 'wiki' })
    } catch {
      erro.value = 'Não foi possível abrir essa página. Tente de novo ou cole o código dela.'
      return false
    } finally {
      processando.value = false
    }
  }

  /*
   * Texto colado: a ficha (ou o código da página da wiki), ou só o link de um tópico do DubLanet —
   * aí o servidor busca a ficha do tópico (functions/dublanet.js). Ficha colada com o link do
   * DubLanet junto: o crédito da obra vai para o tópico (utils/fichaDublanet.js).
   */
  const respostasDublanet = ref([]) // as respostas do tópico depois da ficha (correções), para conferir
  async function usarTextoColado() {
    const texto = textoColado.value.trim()
    if (!texto) return false
    if (soLinkAnime(texto)) return usarAnimeAnilist(idDoLinkAnime(texto))
    processando.value = true
    erro.value = ''
    respostasDublanet.value = []
    try {
      const tid = idDoTopicoDublanet(texto)
      if (tid && soLinkDublanet(texto)) {
        let r
        try {
          r = await (await import('@/services/fontes/dublanet')).fonteDoDublanet.ler({ tid })
        } catch (e) {
          erro.value = `Não deu para ler o DubLanet (${e?.message || e}). Copie o texto da ficha no tópico e cole aqui.`
          return false
        }
        respostasDublanet.value = r.respostas || []
        return await aoLer(r.texto, r.fonte, 'dublanet')
      }
      // o link no meio do texto não é linha de elenco: sai antes de ler
      const semLink = tid ? texto.split('\n').filter((l) => !/dublanet\.com\.br/i.test(l)).join('\n') : texto
      return await aoLer(semLink, tid ? fonteDublanet(tid) : null, tid ? 'dublanet' : 'ficha')
    } finally {
      processando.value = false
    }
  }

  /* o tópico do DubLanet (do índice ou do topo do título): o mesmo caminho do link colado */
  function usarTopicoDublanet(tid) {
    textoColado.value = urlDoTopicoDublanet(tid)
    return usarTextoColado()
  }

  /*
   * AniList (utils/fichaAnilist.js): os dubladores de anime em português. No anime japonês, a busca
   * mostra os animes achados (1 pedido); escolher um, ou colar o link do AniList/MyAnimeList, lê os
   * personagens (25 por pedido, 1 a cada 2 s: services/anilist.js) e segue pela mesma prévia.
   */
  const candidatosAnilist = ref([])
  const progressoAnilist = ref('')
  async function procurarAnilist() {
    candidatosAnilist.value = []
    try {
      // só anime japonês (a fonte confere): services/fontes/anilist.js
      candidatosAnilist.value = await fonteDoAnilist.procurar(midia())
    } catch (e) {
      console.warn('[Must Watch] AniList indisponível:', e?.message || e)
    }
  }
  async function usarAnimeAnilist(alvo) {
    if (!alvo || processando.value) return false
    processando.value = true
    erro.value = ''
    progressoAnilist.value = 'Lendo os personagens no AniList…'
    try {
      const r = await fonteDoAnilist.ler(alvo, {
        aoAvancar: (n) => { progressoAnilist.value = `Lendo os personagens no AniList… ${numero(n)}` },
      })
      if (!r) { erro.value = 'Esse anime não está no AniList. Confira o link.'; return false }
      if (!r.linhas) { erro.value = `O AniList não tem dubladores brasileiros para ${r.titulo || 'esse anime'}.`; return false }
      progressoAnilist.value = 'Procurando os dubladores no TMDB…'
      // muitas linhas (anime longo): sem a busca de cada ator fora do elenco no TMDB (centenas de consultas)
      return await aoLer(r.texto, r.fonte, 'anilist', { foraDoElenco: false, anilist: r })
    } catch (e) {
      erro.value = `Não deu para ler o AniList (${e?.message || e}). Tente de novo em 1 minuto.`
      return false
    } finally {
      processando.value = false
      progressoAnilist.value = ''
    }
  }

  const abas = computed(() => [
    { id: 'wiki', rotulo: 'Wiki', total: buscando.value ? null : paginas.value.length },
    { id: 'dublanet', rotulo: 'DubLanet', total: topicosDublanet.value.length },
    // AniList: só no anime japonês (é onde a busca acontece) ou quando achou algo
    ...(ehAnime(midia()) || candidatosAnilist.value.length ? [{ id: 'anilist', rotulo: 'AniList', total: candidatosAnilist.value.length }] : []),
    { id: 'colar', rotulo: 'Colar' },
  ])
  // a wiki não achou nada: vai para a 1ª fonte que achou (sem passar por cima da escolha do admin)
  watch([buscando, () => topicosDublanet.value.length, () => candidatosAnilist.value.length], () => {
    if (escolheuAba || buscando.value || paginas.value.length || abaFonte.value !== 'wiki') return
    if (topicosDublanet.value.length) abaFonte.value = 'dublanet'
    else if (candidatosAnilist.value.length) abaFonte.value = 'anilist'
  })

  /* "+ Fonte" da prévia: volta à escolha, na aba pedida, sem apagar o que já foi achado */
  function voltarParaSomar(aba = 'wiki') {
    erro.value = ''
    escolheuAba = true
    abaFonte.value = aba
    if (!paginas.value.length && !buscando.value) buscarPaginas(true)
  }

  /* ao abrir: tudo do zero e a busca nas fontes (ou direto na página / no tópico pedido) */
  function abrir({ pagina = '', dublanet = null } = {}) {
    erro.value = ''
    abaFonte.value = 'wiki'
    escolheuAba = false
    textoColado.value = ''
    paginas.value = []
    respostasDublanet.value = []
    candidatosAnilist.value = []
    termo.value = midia()?.titulo || ''
    if (pagina) return escolherPagina({ titulo: pagina })
    if (dublanet) return usarTopicoDublanet(dublanet)
    buscarPaginas(true)
    procurarTopicos() // a sugestão do DubLanet ao lado da busca da wiki (utils/indiceDublanet.js)
    procurarAnilist() // anime japonês: os animes do AniList
    return Promise.resolve(false)
  }

  return {
    termo, textoColado, paginas, buscando, processando, erro, abaFonte, abas, escolherAba,
    topicosDublanet, candidatosAnilist, progressoAnilist, respostasDublanet,
    buscarPaginas, escolherPagina, usarTextoColado, usarTopicoDublanet, usarAnimeAnilist, abrir, voltarParaSomar,
  }
}
