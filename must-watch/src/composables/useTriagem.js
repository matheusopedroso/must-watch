/*
 * Triagem pelo teclado e em lote nas filas do admin (regras em utils/triagem.js).
 *
 *   const t = useTriagem(visiveis, { a: (item) => resolver(item, 'resolvido'), r: (item) => … })
 *   t.foco (índice), t.marcados (Set de ids), t.marcar(id), t.marcarTodos(), t.limpar(),
 *   t.emLote('a' | 'r') → resolve os marcados um por um (ou o do foco) e desmarca
 *
 * loteSoPara: as ações que valem para vários marcados (ex.: ['r'] nos pedidos dos editores, em que
 * aprovar apaga coisas e vai um por vez); as outras valem só para a linha com o foco.
 * A linha com o foco recebe data-triagem-foco="true" na tela e é rolada para aparecer.
 * Com uma janela aberta (confirmação, modal), o teclado fica com ela.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { acaoDaTecla, alvosDaAcao, proximoIndice } from '@/utils/triagem'

export function useTriagem(itens, acoes = {}, { chave = 'id', loteSoPara = null } = {}) {
  const foco = ref(-1)
  const marcados = ref(new Set())
  const ocupado = ref(false)

  const total = computed(() => itens.value.length)
  const todosMarcados = computed(() => total.value > 0 && itens.value.every((i) => marcados.value.has(i[chave])))

  // a lista mudou (resolvido, filtro): tira das marcas quem saiu e segura o foco no lugar
  watch(itens, (lista) => {
    const ids = new Set(lista.map((i) => i[chave]))
    if ([...marcados.value].some((id) => !ids.has(id))) marcados.value = new Set([...marcados.value].filter((id) => ids.has(id)))
    if (foco.value >= lista.length) foco.value = lista.length - 1
  })

  function marcar(id) {
    const novo = new Set(marcados.value)
    if (novo.has(id)) novo.delete(id)
    else novo.add(id)
    marcados.value = novo
  }
  const marcarTodos = () => { marcados.value = todosMarcados.value ? new Set() : new Set(itens.value.map((i) => i[chave])) }
  const limpar = () => { marcados.value = new Set() }

  async function emLote(qual) {
    const fazer = acoes[qual]
    const usaMarcados = !loteSoPara || loteSoPara.includes(qual)
    const alvos = alvosDaAcao(itens.value, usaMarcados ? marcados.value : new Set(), foco.value, chave)
    if (!fazer || !alvos.length || ocupado.value) return 0
    ocupado.value = true
    let feitos = 0
    try {
      for (const item of alvos) if ((await fazer(item, { emLote: alvos.length > 1 })) !== false) feitos++
    } finally {
      ocupado.value = false
      if (usaMarcados) limpar()
    }
    return feitos
  }

  function rolarParaOFoco() {
    nextTick(() => document.querySelector('[data-triagem-foco="true"]')?.scrollIntoView({ block: 'nearest' }))
  }

  useEventListener(document, 'keydown', (evento) => {
    if (document.querySelector('[aria-modal="true"]')) return
    const acao = acaoDaTecla(evento)
    if (!acao) return
    if (acao === 'descer' || acao === 'subir') {
      foco.value = proximoIndice(foco.value, total.value, acao === 'descer' ? 1 : -1)
      rolarParaOFoco()
    } else if (acao === 'marcar') {
      const item = itens.value[foco.value]
      if (item) marcar(item[chave])
    } else if (acao === 'limpar') {
      limpar()
    } else if (acoes[acao]) {
      void emLote(acao)
    } else return
    evento.preventDefault()
  })

  return { foco, marcados, ocupado, todosMarcados, marcar, marcarTodos, limpar, emLote }
}
