/*
 * As ações de admin da PessoaView (o "⋮" ao lado do nome): editar (complemento + perfil de
 * dublador), desativar nas buscas, sincronizar com o TMDB, "não é dublador", excluir dublador
 * e transferir dublagens. As opções do menu são regra pura: utils/pessoa.js.
 *
 *   const admin = useAdminPessoa(usePessoa(...), { abaPessoa })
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
import { opcoesAdminPessoa } from '@/utils/pessoa'

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

export function useAdminPessoa(
  { id, semTmdb, pessoa, pessoaBase, dublagens, perfilDublador, dubladoresDoAtor, recarregarDublagem },
  { abaPessoa },
) {
  const route = useRoute()
  const router = useRouter()
  const ui = useUiStore()
  const conta = useContaStore()
  const dublagensStore = useDublagensStore()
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
    const total = dublagens.value.length
    if (!(await ui.confirmar({
      grupo: 'Dublador',
      titulo: `Excluir ${nome()} das dublagens?`,
      mensagem: `Ele sai de ${plural(total, 'dublagem', 'dublagens')} e do índice de dubladores${semTmdb.value ? ', e some da busca' : ''}. Os atores ficam sem esse dublador. Não dá para desfazer.`,
      confirmar: 'Excluir',
      perigo: true,
    }))) return
    excluindoDublador.value = true
    try {
      const resultado = await dublagensStore.excluirDublador(route.params.id)
      if (!resultado) {
        ui.avisar('Não foi possível excluir agora')
        return
      }
      ui.avisar(`${nome()} excluído de ${plural(resultado.obras.length, 'dublagem', 'dublagens')}`)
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
    const ok = await pessoasStore.salvar(id.value, dados)
    // perfil de dublador (situação, link de apoio) vai junto, no mesmo formulário
    const okPerfil = perfil ? await salvarPerfil(perfil) : true
    completando.value = false
    ui.avisar(ok && okPerfil ? 'Dados salvos ✓' : 'Não foi possível salvar tudo')
  }

  /* ── transferir dublagens para outra pessoa (corrige homônimo da importação) ── */

  const transferindo = ref(false)
  async function transferirDublagens({ destino, chaves }) {
    const origemId = id.value
    const r = await dublagensStore.transferirDublagens(origemId, destino, chaves)
    transferindo.value = false
    if (!r.ok) {
      ui.avisar('Não foi possível transferir as dublagens')
      return
    }
    if (await recarregarDublagem(origemId) && !dublagens.value.length) abaPessoa.value = 'atuacao'
    ui.avisar(`${plural(r.transferidas, 'dublagem transferida', 'dublagens transferidas')} para ${destino.nome} ✓`)
  }

  /* ── o menu "⋮" ───────────────────────────────────────────────────────────── */

  const menuAdmin = ref(false)
  const ocupadoAdmin = computed(() => Boolean(
    alternandoDesativada.value || excluindoDublador.value || sincronizandoId.value || marcandoNaoDublador.value,
  ))
  const opcoesAdmin = computed(() => opcoesAdminPessoa({
    desativada: desativada.value,
    semTmdb: semTmdb.value,
    dublagens: dublagens.value.length,
  }))
  const ACOES = {
    editar: () => { completando.value = true },
    desativar: alternarDesativada,
    sincronizar: sincronizarComTmdb,
    'nao-dublador': naoEDublador,
    excluir: excluirDublador,
  }
  const escolherAdmin = (acao) => ACOES[acao]?.()

  return {
    ehAdmin, desativada,
    menuAdmin, ocupadoAdmin, opcoesAdmin, escolherAdmin,
    completando, salvarComplemento,
    transferindo, transferirDublagens,
  }
}
