/*
 * O filtro de estúdio de um título (22/12/2026: antes só no Elenco, agora também na aba Dubladores): só com mais de um
 * estúdio na dublagem. Escolhido um, fica só quem tem dublador daquele estúdio (e, no cartão, só esse dublador);
 * "Todos" ('') mostra tudo. Sem leitura: a dublagem e o elenco que a página já carregou.
 *   midia: () => o título · todos: computed com o elenco inteiro · dubladoresDe(p): os dubladores do ator na obra
 * Regras em utils/estudiosDoElenco.js.
 */
import { computed, ref, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { doEstudio, ehDoEstudio, estudiosDoElenco } from '@/utils/estudiosDoElenco'

export function useEstudiosDaObra(midia, todos, dubladoresDe) {
  const dublagens = useDublagensStore()
  const estudio = ref('')
  const vozes = computed(() => dublagens.vozesDe(midia()?.chave))
  const estudios = computed(() => estudiosDoElenco(todos.value, dubladoresDe, vozes.value))
  const filtros = computed(() => (estudios.value.length > 1 ? estudios.value : []))
  const comDublador = computed(() => todos.value.filter((p) => dubladoresDe(p).length).length)
  // Todos: quem tem dublador e as vozes adicionais; cada estúdio: os personagens que dublou
  const opcoesEstudio = computed(() => (!filtros.value.length ? [] : [
    { id: '', rotulo: 'Todos', total: comDublador.value + vozes.value.length },
    ...filtros.value.map((e) => ({ id: e.nome, rotulo: e.nome, total: e.total })),
  ]))
  // outro título, ou o estúdio escolhido saiu da dublagem (o admin mudou): volta para Todos
  watch(() => midia()?.chave, () => { estudio.value = '' })
  watch(filtros, (lista) => { if (estudio.value && !lista.some((e) => e.nome === estudio.value)) estudio.value = '' })
  const dubladoresVistos = (p) => doEstudio(dubladoresDe(p), estudio.value)
  const vozesDoEstudio = computed(() => vozes.value.filter((v) => ehDoEstudio(v, estudio.value)))
  return { estudio, opcoesEstudio, dubladoresVistos, vozesDoEstudio, comDublador }
}
