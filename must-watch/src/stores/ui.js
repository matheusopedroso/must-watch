/*
  Estado da interface compartilhado pelo app inteiro:
  - quais modais estão abertos (guardado na URL, para o botão "voltar" fechar o modal
    e para dar para compartilhar o link de um título: /busca?ver=filme:27205)
  - cache das mídias já carregadas (abrir de novo é instantâneo)
  - aviso rápido (toast)
  - trailer tocando (PlayerTrailer.vue: janela grande ou mini player no canto, segue entre telas)
*/
import { defineStore } from 'pinia'
import { useRecentesStore } from './recentes'
import { ref } from 'vue'
import router from '@/router'
import { useContaStore } from '@/stores/conta'

export const useUiStore = defineStore('ui', () => {
  /* ── cache de mídias (não precisa ser reativo) ── */
  const cache = new Map()
  function lembrar(midia) {
    if (!midia?.chave) return
    const atual = cache.get(midia.chave)
    // nunca troca uma versão completa (com detalhes) por uma versão resumida
    if (atual?.completo && !midia.completo) return
    cache.set(midia.chave, midia)
  }
  const obter = (chave) => cache.get(chave) ?? null
  // descarta títulos guardados na memória (voltam a ser buscados no TMDB)
  const esquecer = (chaves = []) => chaves.forEach((c) => cache.delete(c))

  /* ── overlays e navegação de detalhes controlados pela URL ── */
  const abertosPeloApp = new Set() // parâmetros que nós mesmos colocamos na URL

  function abrirNaUrl(parametro, valor) {
    const rota = router.currentRoute.value
    abertosPeloApp.add(parametro)
    router.push({ query: { ...rota.query, [parametro]: valor } })
  }
  function fechar(parametro) {
    const rota = router.currentRoute.value
    if (!(parametro in rota.query)) return
    if (abertosPeloApp.has(parametro)) {
      // fomos nós que abrimos: voltar no histórico fecha o modal e não deixa "lixo" no voltar
      abertosPeloApp.delete(parametro)
      router.back()
    } else {
      // veio de um link direto: só tira o parâmetro da URL
      const query = { ...rota.query }
      delete query[parametro]
      router.replace({ query })
    }
  }
  // se a URL mudou por outro motivo (troca de aba, voltar), esquece o que já saiu dela
  router.afterEach((para) => {
    for (const p of abertosPeloApp) if (!(p in para.query)) abertosPeloApp.delete(p)
  })

  // midia.abrirCom: a página já abre num ponto (ex.: { comparar: '1' } nas Redublagens)
  function abrirDetalhes(midia) {
    lembrar(midia)
    useRecentesStore().lembrarTitulo(midia) // "Abertos recentemente" na Busca
    router.push({
      name: 'detalhes',
      params: { tipo: midia.tipo, id: String(midia.id) },
      ...(midia.abrirCom ? { query: midia.abrirCom } : {}),
    })
  }
  /* troca o título mostrado na página de detalhes sem criar uma entrada nova no "voltar" */
  function trocarDetalhes(midia) {
    lembrar(midia)
    router.replace({
      name: 'detalhes',
      params: { tipo: midia.tipo, id: String(midia.id) },
    })
  }

  /* ── login obrigatório para ações que precisam de conta ── */
  const loginObrigatorio = ref(false)
  const loginAcao = ref(null)
  let acaoAposLogin = null

  async function exigirLogin(tipo, continuar = null) {
    const conta = useContaStore()

    // Nunca decide que o visitante está deslogado enquanto o Firebase ainda
    // está restaurando a sessão persistida. Isso evita o falso modal de login
    // para quem já entrou com Google.
    const usuario = conta.usuario || await conta.atualizar(false)
    if (usuario && conta.conectadoGoogle && conta.acesso) return true

    // sem acesso ao beta (visitante numa página aberta, ou Google sem convite): o modal vira o
    // convite (ModalLoginObrigatorio) — antes o botão não fazia nada e o pedido ficava pendurado
    loginAcao.value = { tipo, visitante: !conta.acesso }
    acaoAposLogin = continuar
    loginObrigatorio.value = true
    return false
  }

  function fecharLoginObrigatorio() {
    loginObrigatorio.value = false
    loginAcao.value = null
    acaoAposLogin = null
  }

  function executarAcaoAposLogin() {
    const acao = acaoAposLogin
    acaoAposLogin = null
    loginAcao.value = null
    loginObrigatorio.value = false
    if (acao) acao()
  }

  /* sem mídia = abre o modal só para criar uma lista nova */
  async function abrirSalvar(midia = null) {
    if (!(await exigirLogin('lista', () => abrirSalvar(midia)))) return
    if (midia) lembrar(midia)
    abrirNaUrl('salvar', midia ? midia.chave : 'nova')
  }

  /* ── marcar como visto direto do pôster (abre a avaliação por cima de tudo) ── */
  const midiaParaMarcar = ref(null)
  async function abrirMarcarVisto(midia) {
    if (!(await exigirLogin('visto', () => abrirMarcarVisto(midia)))) return
    lembrar(midia)
    midiaParaMarcar.value = midia
  }
  function fecharMarcarVisto() {
    midiaParaMarcar.value = null
  }

  /* ── confirmação (substitui o confirm() do navegador) ──
   * const ok = await ui.confirmar({ grupo, titulo, mensagem, confirmar, perigo })
   * Resolve true/false. Um de cada vez: um novo pedido cancela o anterior. */
  /* ── vídeo tocando: { chave, nome, rotulo, titulo, embed? } (o player fica no App, sobrevive à troca de tela).
   *    Sem `embed` é trailer do YouTube; com `embed`, outro player (ex.: o filme do Internet Archive,
   *    utils/dominioPublico.js); com `video` (+ `legenda`, `atraso`), o <video> do próprio app ── */
  const trailer = ref(null)
  const abrirTrailer = (t, titulo = '') => {
    trailer.value = { chave: t.chave, nome: t.nome, rotulo: t.rotulo, titulo, embed: t.embed || '', video: t.video || '', legenda: t.legenda || '', atraso: t.atraso || 0 }
  }
  const fecharTrailer = () => { trailer.value = null }

  const confirmacao = ref(null) // { grupo, titulo, mensagem, confirmar, cancelar, perigo, resolver }
  function confirmar(opcoes = {}) {
    confirmacao.value?.resolver(false)
    return new Promise((resolver) => {
      confirmacao.value = {
        grupo: opcoes.grupo || '',
        titulo: opcoes.titulo || 'Você tem certeza?',
        mensagem: opcoes.mensagem || '',
        confirmar: opcoes.confirmar || 'Confirmar',
        cancelar: opcoes.cancelar || 'Cancelar',
        perigo: Boolean(opcoes.perigo),
        resolver,
      }
    })
  }
  function responderConfirmacao(resposta) {
    const atual = confirmacao.value
    confirmacao.value = null
    atual?.resolver(Boolean(resposta))
  }

  /* ── aviso rápido ── */
  /*
   * Aviso (toast) na base da tela.
   *   avisar('Salvo ✓')                                  → ícone de confirmação (o ✓ vira ícone)
   *   avisar('Removido', { icone: 'remover', desfazer: () => … }) → botão "Desfazer" (fica 5 s)
   * icone: 'ok' | 'remover' | 'estrela' | 'aviso' (opcional)
   */
  const aviso = ref('')
  const avisoIcone = ref('')
  const avisoDesfazer = ref(null)
  const avisoVisivel = ref(false)
  let timer = null
  function avisar(mensagem, { icone = '', desfazer = null } = {}) {
    let texto = String(mensagem || '')
    let ic = icone
    if (!ic && /\s*✓\s*$/.test(texto)) { ic = 'ok'; texto = texto.replace(/\s*✓\s*$/, '') }
    aviso.value = texto
    avisoIcone.value = ic
    avisoDesfazer.value = typeof desfazer === 'function' ? desfazer : null
    avisoVisivel.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (avisoVisivel.value = false), avisoDesfazer.value ? 6000 : 2400)
  }
  /*
   * Acessibilidade (WCAG 2.2.1): com o mouse em cima ou o foco no "Desfazer", o aviso não some;
   * ao sair, ainda fica alguns segundos (dá tempo de ler e de chegar ao botão pelo teclado)
   */
  function segurarAviso() { clearTimeout(timer) }
  function soltarAviso() {
    if (!avisoVisivel.value) return
    clearTimeout(timer)
    timer = setTimeout(() => (avisoVisivel.value = false), avisoDesfazer.value ? 4000 : 2000)
  }
  function desfazerAviso() {
    const acao = avisoDesfazer.value
    avisoDesfazer.value = null
    avisoVisivel.value = false
    clearTimeout(timer)
    acao?.()
  }

  // abertura do app: a Início avisa quando o carrossel está pronto (artes baixadas)
  const inicioPronto = ref(false)

  /* "Reportar um problema" (components/app/ModalRelato.vue, montado no App.vue no 1º uso) */
  const relatoAberto = ref(false)
  const abrirRelato = () => { relatoAberto.value = true }
  const fecharRelato = () => { relatoAberto.value = false }

  /* "Plano pago — em breve" (components/app/ModalPlanoPago.vue, montado no App.vue no 1º uso):
     guarda o id do recurso (utils/planos.js) que a pessoa tentou usar; null = fechado */
  const planoPedido = ref(null)
  const pedirPlano = (recurso) => { planoPedido.value = recurso }
  const fecharPlano = () => { planoPedido.value = null }

  return {
    inicioPronto,
    relatoAberto,
    abrirRelato,
    fecharRelato,
    planoPedido,
    pedirPlano,
    fecharPlano,
    lembrar,
    obter,
    esquecer,
    abrirDetalhes,
    trocarDetalhes,
    abrirSalvar,
    loginObrigatorio,
    loginAcao,
    exigirLogin,
    fecharLoginObrigatorio,
    executarAcaoAposLogin,
    fechar,
    midiaParaMarcar,
    abrirMarcarVisto,
    fecharMarcarVisto,
    aviso,
    avisoIcone,
    avisoDesfazer,
    desfazerAviso,
    segurarAviso,
    soltarAviso,
    avisoVisivel,
    avisar,
    confirmacao,
    confirmar,
    responderConfirmacao,
    trailer,
    abrirTrailer,
    fecharTrailer,
  }
})
