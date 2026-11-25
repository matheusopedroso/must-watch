/*
 * Carrega a pessoa da PessoaView: TMDB (ou a base mínima de quem só existe no app), o
 * complemento local e as dublagens — as que ela FEZ (dublagens/perfil) e as em que FOI
 * dublada (dubladoresDoAtor). A regra de juntar tudo fica em utils/pessoa.js.
 *
 *   const p = usePessoa('ator', { aoTrocar: () => {...} })   // aoTrocar: fecha modais da pessoa anterior
 *
 * Toda resposta que chega depois de trocar de pessoa é descartada (compara com o id atual).
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { detalhesAtor } from '@/services/tmdb/pessoas'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { nomeDaUrl } from '@/utils/destinoPessoa'
import { mesclarPessoa } from '@/utils/pessoa'
import { erroNaoExiste, tipoDoErro } from '@/utils/erroCarregar'

export function usePessoa(papel, { aoTrocar = () => {} } = {}) {
  const route = useRoute()
  const router = useRouter()
  const dublagensStore = useDublagensStore()
  const pessoasStore = usePessoasStore()

  // id do TMDB (número) ou id local ("mw-nome") de quem não tem TMDB
  const id = computed(() => {
    const bruto = String(route.params.id || '')
    return ehIdLocal(bruto) ? bruto : Number(bruto)
  })
  const semTmdb = computed(() => ehIdLocal(id.value))

  const pessoaBase = ref(null)       // dados do TMDB (ou base mínima de quem não tem TMDB)
  const complemento = computed(() => pessoasStore.complementoDe(id.value))
  const pessoa = computed(() => mesclarPessoa(pessoaBase.value, complemento.value))
  const erro = ref(false)

  const dublagens = ref([])          // obras em que esta pessoa DUBLOU alguém
  const perfilDublador = ref(null)
  const dubladoresDoAtor = ref([])   // obras em que esta pessoa FOI dublada
  const vozesAdicionais = ref([])    // obras em que fez "outras vozes" (sem personagem)
  // a ficha espera as dublagens e o complemento (perfil profissional): até lá, linhas de esqueleto
  const carregandoDublagem = ref(true)

  // compara como texto: o id da rota é número (TMDB) e há quem chame com String(id) — antes, com o tipo
  // diferente, o "recarregar" depois de trocar a imagem era ignorado e a tela ficava com a antiga
  const aindaE = (pessoaId) => String(id.value) === String(pessoaId)

  function aplicarDadosDublador(resultado) {
    dublagens.value = resultado?.obras || []
    perfilDublador.value = resultado?.perfil || null
    vozesAdicionais.value = resultado?.vozesAdicionais || []
  }

  /*
   * Relê as abas de dublagem (depois de sincronizar ou transferir). Com `dubladores`, também
   * as em que a pessoa foi dublada. Devolve false se a página já mudou de pessoa.
   */
  async function recarregarDublagem(pessoaId, { dubladores = false } = {}) {
    const [dados, lista] = await Promise.all([
      dublagensStore.carregarDadosDublador(pessoaId),
      dubladores ? dublagensStore.dubladoresDoAtor(pessoaId) : null,
    ])
    if (!aindaE(pessoaId)) return false
    aplicarDadosDublador(dados)
    if (dubladores) dubladoresDoAtor.value = lista
    return true
  }

  async function carregar(valor) {
    pessoaBase.value = null
    erro.value = false
    aoTrocar()
    if (!valor) {
      router.replace('/busca')
      return
    }
    aplicarDadosDublador(null)
    dubladoresDoAtor.value = []
    carregandoDublagem.value = true
    const doComplemento = pessoasStore.carregar(valor)
    const dadosDublador = dublagensStore.carregarDadosDublador(valor).then((resultado) => {
      if (aindaE(valor)) aplicarDadosDublador(resultado)
      return resultado
    })
    Promise.allSettled([dadosDublador, doComplemento]).then(() => {
      if (aindaE(valor)) carregandoDublagem.value = false
    })
    dublagensStore.dubladoresDoAtor(valor).then((lista) => {
      if (aindaE(valor)) dubladoresDoAtor.value = lista
    })
    try {
      if (ehIdLocal(valor)) {
        // pessoa sem TMDB: o nome vem do complemento ou do índice de dublagens; quem só aparece
        // na ficha (direção, tradução) chega com ?nome= (TagPessoa) e a página mostra essas abas
        const [resultado, extra] = await Promise.all([dadosDublador, pessoasStore.carregar(valor)])
        if (!aindaE(valor)) return
        const nome = extra?.nome || resultado?.perfil?.nome || nomeDaUrl(valor, route.query.nome)
        if (!nome && !resultado?.obras?.length && !resultado?.vozesAdicionais?.length) throw erroNaoExiste('Pessoa não encontrada')
        pessoaBase.value = { id: valor, local: true, nome: nome || 'Dublador', foto: null, biografia: '', obras: [] }
      } else {
        // espera também o complemento (pessoas/{id}, em paralelo; do aparelho, na hora): a foto,
        // a biografia e as datas marcadas como "Meu" trocariam as do TMDB depois de a página
        // aparecer (a foto do TMDB piscava antes da da Dublagem Wiki). Até lá, o esqueleto.
        const [base] = await Promise.all([detalhesAtor(valor), doComplemento])
        if (!aindaE(valor)) return // trocou de pessoa no meio: a resposta é da anterior
        pessoaBase.value = base
      }
    } catch (e) {
      if (aindaE(valor)) erro.value = tipoDoErro(e)
    }
  }

  watch(id, carregar, { immediate: true })
  // o "Tentar de novo" do aviso de erro (components/ErroCarregar.vue)
  const tentarDeNovo = () => carregar(id.value)

  return {
    id, semTmdb, pessoaBase, complemento, pessoa, erro, tentarDeNovo,
    dublagens, perfilDublador, dubladoresDoAtor, vozesAdicionais, recarregarDublagem, carregandoDublagem,
  }
}
