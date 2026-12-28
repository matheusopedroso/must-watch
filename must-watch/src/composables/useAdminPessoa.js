/*
 * As ações de admin da PessoaView (o "⋮" ao lado do nome): editar (complemento + perfil de
 * dublador), abordar (Divulgação → Contatos com ele), desativar nas buscas, sincronizar com o
 * TMDB, "não é dublador", excluir dublador e transferir dublagens. As opções do menu são regra pura: utils/pessoa.js.
 *
 *   const admin = useAdminPessoa(usePessoa(...))
 *
 * Quem grava são as stores (pessoas, dublagens); aqui só confirma, avisa e atualiza a tela.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { useSincronizarPessoa } from '@/composables/useSincronizarPessoa'
import { useNaoDublador } from '@/composables/useNaoDublador'
import { useDubladoresStore } from '@/stores/dubladores'
import { opcoesAdminPessoa } from '@/utils/pessoa'
import { avisoExcluido, confirmarExclusao } from '@/utils/dubladores'
import { plural } from '@/utils/midia'
import { entradasSemAtor } from '@/services/consertarPersonagens'

export function useAdminPessoa(
  { id, semTmdb, pessoa, pessoaBase, dublagens, perfilDublador, dubladoresDoAtor, vozesAdicionais, recarregarDublagem },
) {
  const route = useRoute()
  const router = useRouter()
  const ui = useUiStore()
  const conta = useContaStore()
  const dublagensStore = useDublagensStore()
  const dubladoresStore = useDubladoresStore()
  const pessoasStore = usePessoasStore()

  const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
  const nome = () => pessoa.value?.nome

  /* ── desativar nas buscas de dublador (homônimos, duplicados) ─────────────── */

  const desativada = computed(() => pessoasStore.estaDesativada(route.params.id))
  const alternandoDesativada = ref(false)
  watch(ehAdmin, (sim) => { if (sim) pessoasStore.carregarDesativadas() }, { immediate: true })

  async function alternarDesativada() {
    if (alternandoDesativada.value || !pessoa.value) return
    const desativar = !desativada.value
    if (desativar && !(await ui.confirmar({
      grupo: 'Dublador',
      titulo: `Desativar ${nome()}?`,
      mensagem: 'A pessoa deixa de aparecer nas buscas de dublador e as importações não ligam mais dublagens a ela. As dublagens já salvas não mudam, e dá para reativar aqui mesmo.',
      confirmar: 'Desativar',
      perigo: true,
    }))) return
    alternandoDesativada.value = true
    try {
      const ok = await pessoasStore.definirDesativada(route.params.id, nome(), desativar)
      ui.avisar(ok ? (desativar ? 'Desativado: não aparece mais nas buscas' : 'Reativado nas buscas') : 'Não foi possível alterar agora')
    } finally {
      alternandoDesativada.value = false
    }
  }

  /* ── "não é dublador" (ver useNaoDublador): aqui só limpa as abas de dublagem ── */

  const { marcando: marcandoNaoDublador, marcarNaoDublador } = useNaoDublador()
  async function naoEDublador() {
    if (!pessoa.value) return
    const titulos = new Set(dublagens.value.map((d) => d.chave)).size
    if (await marcarNaoDublador({ id: id.value, nome: nome() }, titulos)) {
      dublagens.value = []
      perfilDublador.value = null
    }
  }

  /* ── excluir de todas as dublagens (ex.: pessoa inventada pela importação) ── */

  const excluindoDublador = ref(false)
  async function excluirDublador() {
    if (excluindoDublador.value || !pessoa.value) return
    if (!(await ui.confirmar(confirmarExclusao({ nome: nome(), total: dublagens.value.length, semTmdb: semTmdb.value })))) return
    excluindoDublador.value = true
    try {
      // pela lista de dubladores: além das dublagens, sai também da lista /dubladores já carregada
      const resultado = await dubladoresStore.excluir(route.params.id)
      if (!resultado) {
        ui.avisar('Não foi possível excluir agora')
        return
      }
      ui.avisar(avisoExcluido(nome(), resultado.obras.length))
      dublagens.value = []
      if (semTmdb.value) router.back()
    } finally {
      excluindoDublador.value = false
    }
  }

  /* ── sincronizar com o TMDB (ver useSincronizarPessoa): aqui só recarrega as abas ── */

  const { sincronizando: sincronizandoId, sincronizar } = useSincronizarPessoa()
  async function sincronizarComTmdb() {
    const pessoaId = id.value
    if (!ehAdmin.value || !pessoaId) return
    const titulos = [...dublagens.value.map((d) => d.chave), ...dubladoresDoAtor.value.map((o) => o.chave)]
    const resultado = await sincronizar(pessoaId, { titulos })
    if (!resultado || id.value !== pessoaId) return
    pessoaBase.value = resultado.pessoa
    if (resultado.ok) await recarregarDublagem(pessoaId, { dubladores: true })
  }

  /* ── editar: complemento local (o TMDB prevalece) + perfil de dublador ────── */

  const completando = ref(false)
  const salvandoPerfilDublador = ref(false)

  async function salvarPerfil(perfil = null) {
    if (!ehAdmin.value || !pessoa.value || salvandoPerfilDublador.value) return false
    if (perfil) perfilDublador.value = { ...(perfilDublador.value || {}), ...perfil }
    salvandoPerfilDublador.value = true
    try {
      return await dublagensStore.salvarPerfilDublador(pessoa.value.id, perfilDublador.value || {})
    } finally {
      salvandoPerfilDublador.value = false
    }
  }

  async function salvarComplemento({ complemento: dados, perfil }) {
    const apelidoAntes = pessoasStore.complementoDe(id.value)?.apelido || ''
    const ok = await pessoasStore.salvar(id.value, dados)
    // perfil de dublador (situação, link de apoio) vai junto, no mesmo formulário
    const okPerfil = perfil ? await salvarPerfil(perfil) : true
    completando.value = false
    const conflito = ok ? await apelidoNaImportacao(apelidoAntes, dados?.apelido || '') : ''
    ui.avisar(!(ok && okPerfil) ? 'Não foi possível salvar tudo'
      : conflito ? `Dados salvos ✓ — o apelido já aponta para ${conflito} na importação (Admin → Nomes dos dubladores)` : 'Dados salvos ✓')
  }

  /*
   * O apelido também na importação (utils/apelidoDublador.js): a ficha com o apelido cai nesta pessoa.
   * 1 leitura (a lista de apelidos) a cada salvar de quem tem apelido; 1 gravação só quando a lista muda. → o nome de quem já tem o apelido, ou ''
   */
  async function apelidoNaImportacao(antes, depois) {
    if (!String(antes).trim() && !String(depois).trim()) return ''
    try {
      const [{ carregarApelidosDublagem, salvarApelidoDublagem, removerApelidoDublagem }, { normalizarNome }, { mudancaDeApelido, quemEh }] = await Promise.all([
        import('@/repositorios/pessoas'), import('@/services/dublagemWiki/marcacao'), import('@/utils/apelidoDublador'),
      ])
      const pessoaAtual = quemEh(id.value, pessoa.value?.nome || '')
      const m = mudancaDeApelido(antes, depois, pessoaAtual, await carregarApelidosDublagem(), normalizarNome)
      if (m.remover) await removerApelidoDublagem(m.remover)
      if (m.salvar) await salvarApelidoDublagem(m.salvar[0], { ...m.salvar[1], de: String(depois).trim() })
      return m.conflito || ''
    } catch (e) {
      console.warn('[Must Watch] O apelido não entrou na importação:', e)
      return ''
    }
  }

  /* ── transferir dublagens para outra pessoa (corrige homônimo da importação) ── */

  const transferindo = ref(false)
  async function transferirDublagens({ destino, chaves, vozes = [] }) {
    const origemId = id.value
    const r = await dublagensStore.transferirDublagens(origemId, destino, chaves, vozes)
    transferindo.value = false
    if (!r.ok) {
      ui.avisar('Não foi possível transferir as dublagens')
      return
    }
    await recarregarDublagem(origemId)
    const partes = [r.transferidas ? plural(r.transferidas, 'dublagem', 'dublagens') : '', r.vozes ? plural(r.vozes, 'voz adicional', 'vozes adicionais') : ''].filter(Boolean)
    ui.avisar(`${partes.join(' e ') || 'Nada'} para ${destino.nome} ✓`)
  }

  /* ── o menu "⋮" ───────────────────────────────────────────────────────────── */

  /* ── consertar personagens sumidos (o "Trocar imagem" gravava só o id do ator: services/consertarPersonagens.js) ── */

  const semAtor = computed(() => (ehAdmin.value ? entradasSemAtor(dublagens.value) : []))
  const consertando = ref(false)
  async function consertarPersonagens() {
    const entradas = semAtor.value
    if (!entradas.length || consertando.value) return
    const titulos = entradas.slice(0, 5).map((o) => o.titulo).join(', ') + (entradas.length > 5 ? '…' : '')
    if (!(await ui.confirmar({
      grupo: 'Dublador',
      titulo: `Consertar ${plural(entradas.length, 'obra', 'obras')}?`,
      mensagem: `${titulos}. O nome do ator e o personagem voltam pelo elenco do TMDB; os dubladores e as imagens ficam como estão. Custa ~${entradas.length} ${entradas.length === 1 ? 'leitura' : 'leituras'} e ~${entradas.length * 3} gravações.`,
      confirmar: 'Consertar',
    }))) return
    consertando.value = true
    const pessoaId = id.value
    try {
      const { consertarEntradas } = await import('@/services/consertarPersonagens')
      const r = await consertarEntradas(entradas)
      if (id.value === pessoaId) await recarregarDublagem(pessoaId)
      ui.avisar(r.puladas.length
        ? `${plural(r.consertadas, 'obra consertada', 'obras consertadas')} · não deu em: ${r.puladas.join(', ')}`
        : `${plural(r.consertadas, 'obra consertada', 'obras consertadas')} ✓`)
    } finally {
      consertando.value = false
    }
  }

  const menuAdmin = ref(false)
  const ocupadoAdmin = computed(() => Boolean(
    alternandoDesativada.value || excluindoDublador.value || sincronizandoId.value || marcandoNaoDublador.value || consertando.value,
  ))
  const opcoesAdmin = computed(() => opcoesAdminPessoa({
    desativada: desativada.value,
    semTmdb: semTmdb.value,
    // quem só fez vozes adicionais também transfere, junta ou sai
    dublagens: dublagens.value.length + (vozesAdicionais?.value?.length || 0),
    semAtor: semAtor.value.length,
  }))
  const ACOES = {
    editar: () => { completando.value = true },
    // Contatos abre com ele: o gerador de mensagem, se já é contato; senão, achado em "No app"
    abordar: () => router.push({ name: 'divulgacao', query: { aba: 'contatos', voz: String(route.params.id) } }),
    desativar: alternarDesativada,
    sincronizar: sincronizarComTmdb,
    'nao-dublador': naoEDublador,
    // a página não tem mais a aba "Atores dublados", onde ficava o botão: agora vem do menu
    transferir: () => { transferindo.value = true },
    excluir: excluirDublador,
    'consertar-personagens': consertarPersonagens,
  }
  const escolherAdmin = (acao) => ACOES[acao]?.()

  return {
    ehAdmin, desativada,
    menuAdmin, ocupadoAdmin, opcoesAdmin, escolherAdmin,
    completando, salvarComplemento,
    transferindo, transferirDublagens,
  }
}
