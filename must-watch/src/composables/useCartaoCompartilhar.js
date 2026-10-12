/*
 * O cartão de imagem para postar (components/ModalCartaoCompartilhar.vue), do lado de quem o
 * abre: o título, a temporada e o episódio repetiam a mesma montagem — a cor do destaque, o
 * dublador do protagonista com a foto certa, "pode gerar?". Cada tela só diz quais dados
 * entram (utils/cartaoCompartilhar.js: dadosDoFilme, dadosDaSerie, dadosDaTemporada…).
 *
 *   const cartao = useCartaoCompartilhar(({ cor, perfil, dublagem }) => dadosDoFilme({ …, dublagem, cor, perfil }), {
 *     pronto: () => Boolean(midia.value?.completo),
 *     elenco: () => midia.value?.elenco,                  // de quem sai o dublador do cartão
 *     dubladoresDe: (pessoa) => dublagens.dubladoresDe(…), // os dubladores de um ator
 *   })
 *   cartao.dublagemDoCartao   // { dublador, foto, personagem } | null — o modal também usa a foto
 *
 * Nada aqui consulta: cena, notas (no aparelho), progresso e dublagem já estão na tela.
 */
import { computed, ref } from 'vue'
import { useConfigStore } from '@/stores/config'
import { usePessoasStore } from '@/stores/pessoas'
import { usePlano } from '@/composables/usePlano'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { dublagemDoCartao, temCartao } from '@/utils/cartaoCompartilhar'

export function useCartaoCompartilhar(montar, { pronto = () => true, elenco = () => [], dubladoresDe = () => [] } = {}) {
  const config = useConfigStore()
  const pessoas = usePessoasStore()
  const plano = usePlano()

  const cartaoAberto = ref(false)
  /* a cor do cartão é a de destaque da pessoa (Perfil → Aparência), dentro do que o plano permite */
  const cor = computed(() => corDoDestaque(destaqueAplicado(config.aparencia, plano.plano.value)))
  /* o dublador do protagonista, com a foto que o app já tem (a do cadastro local, se houver) */
  const dublagem = computed(() =>
    dublagemDoCartao(elenco(), dubladoresDe, (dub) => pessoas.fotoFinal(idDaPessoa(dub), dub.foto)))
  const dadosDoCartao = computed(() => montar({ cor: cor.value, perfil: config.perfil, dublagem: dublagem.value }))
  const podeCompartilharCartao = computed(() => Boolean(pronto()) && temCartao(dadosDoCartao.value))

  return { cartaoAberto, dadosDoCartao, podeCompartilharCartao, dublagemDoCartao: dublagem }
}
