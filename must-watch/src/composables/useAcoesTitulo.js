/*
 * As ações da página do título (DetalhesView): Lista, Assistido (com a nota), Avaliar,
 * Compartilhar e o "⋮ Mais" (imagem, pausar, IMDb, Letterboxd, "Não me mostre", Pluto).
 * As opções do "Mais" e os links externos são regra pura: utils/titulo.js.
 *
 *   const acoes = useAcoesTitulo(midia, {
 *     podeGerarImagem: computed(...),   // o cartão de imagem existe para este título?
 *     abrirImagem: () => {...},          // abre o cartão (ModalCartaoCompartilhar)
 *   })
 *
 * Nada aqui consulta: cada ação mexe numa store, e a store grava.
 */
import { computed, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { mostrarTitulo, ocultarTitulo } from '@/utils/naoMostrar'
import { atingiuLimite, limiteDe, nomeDoPlano } from '@/utils/planos'
import { linksExternos, opcoesMaisAcoes } from '@/utils/titulo'
import { ultimaVez, vezesQueViu } from '@/utils/revisoes'

export function useAcoesTitulo(midia, { podeGerarImagem = computed(() => false), abrirImagem = () => {}, maratona = computed(() => null), abrirMaratona = () => {} } = {}) {
  const ui = useUiStore()
  const listas = useListasStore()
  const historico = useHistoricoStore()
  const avaliacoes = useAvaliacoesStore()
  const acompanhamento = useAcompanhamentoStore()
  const config = useConfigStore()
  const conta = useContaStore()
  const compartilharNativo = useCompartilhar()

  const chave = () => midia.value?.chave

  /* "Lista" acesa quando o título está em alguma lista ou no Quero ver */
  const naLista = computed(() => Boolean(chave()) && (listas.estaEmAlgumaLista(chave()) || listas.estaEmQueroVer(chave())))

  /* ── Assistido e nota ─────────────────────────────────────────────────────── */

  const visto = computed(() => (midia.value ? historico.comoAssistiu(chave()) : null))
  const itemVisto = computed(() => (chave() ? historico.itens.find((i) => i.chave === chave()) : null))
  const notaPessoal = computed(() => itemVisto.value?.notaUsuario ?? null)
  // "Visto em…" (components/DataVisto.vue): o dia marcado (ou o do Trakt); tocar troca o dia
  const quandoVisto = computed(() => ultimaVez(itemVisto.value))
  const vezesVisto = computed(() => vezesQueViu(itemVisto.value))
  // "Vi de novo" (⋮ Mais): mais uma vez hoje, com Desfazer
  function viDeNovo() {
    const desfazer = historico.viDeNovo(chave())
    if (desfazer) ui.avisar(`Visto de novo · ${vezesVisto.value}ª vez ✓`, { desfazer })
  }
  function mudarDataVisto(quando) {
    if (historico.definirDataTitulo(chave(), quando)) ui.avisar('Data atualizada ✓')
  }
  const avaliacaoAtual = computed(() => (chave() ? avaliacoes.obter(chave()) : null))
  const marcandoComo = ref(null) // 'escolher' abre o modal da nota

  /*
   * Um botão só, "Assistido": marca e abre o modal da nota, onde também dá para dizer se
   * assistiu hoje (padrão) ou se já tinha visto antes. Tocar de novo desmarca.
   */
  async function clicarAssistido() {
    if (!(await ui.exigirLogin('visto', clicarAssistido))) return
    if (visto.value) {
      historico.desmarcar(chave())
      ui.avisar('Removido de Assistidos')
      return
    }
    marcandoComo.value = 'escolher'
  }

  function confirmarNota(notaUsuario, quando = 'hoje') {
    historico.marcar(midia.value, quando, notaUsuario)
    marcandoComo.value = null
    ui.avisar('Salvo em Assistidos ✓')
  }

  /* ── pausar, esconder ─────────────────────────────────────────────────────── */

  /* pausar série: some do Continuar Assistindo e de "Suas estreias" até retomar */
  const pausada = computed(() => Boolean(midia.value?.tipo === 'serie' && acompanhamento.estaPausada(chave())))
  async function alternarPausa() {
    if (!(await ui.exigirLogin('acompanhar', alternarPausa))) return
    const pausou = acompanhamento.alternarPausa(midia.value)
    ui.avisar(pausou ? 'Série pausada — sai do Continuar Assistindo até você retomar' : 'Série retomada ✓')
  }

  /* "Não me mostre este" (Perfil → Conteúdo lista e desfaz); o teto vem do plano */
  const escondido = computed(() => (config.naoMostrar?.titulos || []).some((t) => t.chave === chave()))
  async function alternarEscondido() {
    if (!midia.value || !(await ui.exigirLogin('outro', alternarEscondido))) return
    if (escondido.value) {
      config.naoMostrar = mostrarTitulo(config.naoMostrar, chave())
      ui.avisar('Volta a aparecer nas sugestões')
      return
    }
    const quantos = (config.naoMostrar?.titulos || []).length
    if (atingiuLimite(conta.plano, 'titulosOcultos', quantos)) {
      ui.avisar(`O plano ${nomeDoPlano(conta.plano)} esconde até ${limiteDe(conta.plano, 'titulosOcultos')} títulos.`)
      return
    }
    config.naoMostrar = ocultarTitulo(config.naoMostrar, midia.value)
    ui.avisar('Não aparece mais nas sugestões')
  }

  /* ── "⋮ Mais" ─────────────────────────────────────────────────────────────── */

  const vendoMaisAcoes = ref(false)
  // admin: canal fixo da Pluto TV (o selo relê do cache quando a versão muda)
  const editandoPluto = ref(false)
  // admin: legenda em português de um clássico em domínio público
  const editandoLegenda = ref(false)
  const versaoPluto = ref(0)

  const maisAcoes = computed(() => opcoesMaisAcoes({
    midia: midia.value,
    podeGerarImagem: podeGerarImagem.value,
    pausada: pausada.value,
    escondido: escondido.value,
    ehAdmin: Boolean(conta.usuario?.admin),
    maratona: maratona.value,
    visto: visto.value,
  }))
  // alguma opção ligada (ex.: série pausada): o botão "Mais" fica marcado, como as outras ações ligadas
  const maisAtivo = computed(() => maisAcoes.value.some((o) => o.ativa))

  const ACOES = {
    imagem: abrirImagem,
    maratona: abrirMaratona,
    pluto: () => { editandoPluto.value = true },
    legenda: () => { editandoLegenda.value = true },
    pausar: alternarPausa,
    retomar: alternarPausa,
    'vi-de-novo': viDeNovo,
    esconder: alternarEscondido,
    mostrar: alternarEscondido,
  }
  function escolherMaisAcao(acao) {
    vendoMaisAcoes.value = false
    if (ACOES[acao]) { ACOES[acao](); return }
    const url = linksExternos(midia.value)[acao] // imdb, guia, letterboxd
    if (url) window.open(url, '_blank', 'noopener')
  }

  /* ── compartilhar ─────────────────────────────────────────────────────────── */

  // a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
  function compartilhar() {
    if (!midia.value) return
    compartilharNativo({ titulo: midia.value.titulo, texto: `Confira ${midia.value.titulo} no Must Watch` })
  }

  return {
    naLista,
    visto, notaPessoal, avaliacaoAtual, marcandoComo, clicarAssistido, confirmarNota, quandoVisto, vezesVisto, mudarDataVisto,
    pausada,
    vendoMaisAcoes, maisAcoes, maisAtivo, escolherMaisAcao, editandoPluto, versaoPluto, editandoLegenda,
    compartilhar,
  }
}
