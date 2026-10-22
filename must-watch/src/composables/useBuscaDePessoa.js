/*
 * Busca de pessoa para ligar a uma dublagem: trocar ou adicionar dublador (ModalDublador),
 * sugerir (ModalSugerirDublagem) e transferir dublagens (ModalTransferirDublagens). Antes cada
 * modal tinha a sua, e a transferência não achava quem é só do app nem mostrava a foto do cadastro.
 *   - procura nos dubladores do app (tolera erro de digitação; já no aparelho, sem leitura),
 *     nas pessoas sem TMDB e no TMDB (a partir de 3 letras); "#123" busca o id do TMDB
 *   - esconde os desativados; `fotoExibir` é a foto final do app (a do cadastro, quando prevalece)
 *   - foto que falta: busca no cadastro só de quem veio sem (o cache da store evita repetir)
 *   const { resultados, buscando, erro, limpar } = useBuscaDePessoa(texto)
 * A junção das fontes: utils/pessoasDaBusca.js.
 */
import { computed, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { buscarAtores } from '@/services/tmdb/busca'
import { detalhesAtor } from '@/services/tmdb/pessoas'
import { buscarPessoasLocaisFirebase } from '@/services/firebase/pessoas'
import { useBuscaDubladoresStore } from '@/stores/buscaDubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { idDigitado, juntarPessoasDaBusca, pessoaDaBusca } from '@/utils/pessoasDaBusca'

export function useBuscaDePessoa(texto, { minimo = 2, max = 12, debounce = 350 } = {}) {
  const pessoas = usePessoasStore()
  const buscaDubladores = useBuscaDubladoresStore()
  const brutos = ref([])
  const buscando = ref(false)
  const erro = ref('')
  let rodada = 0

  async function procurar(valor) {
    const busca = String(valor || '').trim()
    const minha = ++rodada
    erro.value = ''
    if (busca.length < minimo) { brutos.value = []; buscando.value = false; return }
    buscando.value = true
    try {
      pessoas.carregarDesativadas() // 1 leitura, com cache
      const id = idDigitado(busca)
      let achados
      if (id) {
        achados = [pessoaDaBusca(await detalhesAtor(id).catch(() => ({})))].filter((p) => p.id)
      } else {
        // cada fonte que falhar vira lista vazia: as outras continuam aparecendo
        const [doApp, locais, tmdb] = await Promise.all([
          buscaDubladores.buscar(busca, max).catch(() => []),
          buscarPessoasLocaisFirebase(busca, 8).catch(() => []),
          busca.length >= 3 ? buscarAtores(busca).catch(() => []) : [],
        ])
        achados = juntarPessoasDaBusca({ doApp, locais, tmdb }, max)
      }
      if (minha !== rodada) return
      brutos.value = achados
      if (id && !achados.length) erro.value = 'Nenhuma pessoa com esse id no TMDB.'
      const semFoto = achados.filter((p) => !p.foto).map(idDaPessoa).filter(Boolean)
      if (semFoto.length) pessoas.carregarVarios(semFoto)
    } finally {
      if (minha === rodada) buscando.value = false
    }
  }

  watchDebounced(texto, procurar, { debounce })

  const resultados = computed(() => brutos.value
    .filter((p) => !pessoas.estaDesativada(idDaPessoa(p)))
    // `foto` fica a de origem (é a que vai gravada na dublagem); `fotoExibir` é a que a tela mostra
    .map((p) => ({ ...p, fotoExibir: pessoas.fotoFinal(idDaPessoa(p), p.foto) })))

  function limpar() {
    rodada++
    brutos.value = []
    buscando.value = false
    erro.value = ''
  }
  // tira um da lista (ex.: acabou de ser desativado)
  const tirar = (p) => { brutos.value = brutos.value.filter((r) => idDaPessoa(r) !== idDaPessoa(p)) }

  return { resultados, buscando, erro, limpar, tirar }
}
