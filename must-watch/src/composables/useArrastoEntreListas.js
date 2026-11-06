/*
 * Arrastar itens entre várias listas (e mudar a ordem dentro delas), com o SortableJS — no PC e no
 * celular (no toque, segurar um pouco antes de arrastar, para a página continuar rolando).
 * O DOM é do Vue: quando o arrasto termina, o item volta para onde estava e quem decide a nova
 * posição é o estado (aoSoltar), que o Vue redesenha. A biblioteca só é baixada quando a tela usa
 * (o pedaço "arrastar" do vite.config.js).
 *
 *   const arrasto = useArrastoEntreListas({ aoSoltar: (chave, para, indice) => … })
 *   <div :ref="arrasto.lista" data-lista="S"> <button data-chave="filme:1">…</button> … </div>
 *   arrasto.ativo  (ref) true enquanto alguém arrasta
 * Cada item tem data-chave; cada lista, data-lista (o nome que vai para o aoSoltar).
 */
import { onBeforeUnmount, ref } from 'vue'

const OPCOES = {
  group: 'arrasto',
  animation: 160,
  delay: 180, // no toque: segurar antes de arrastar (no mouse, na hora)
  delayOnTouchOnly: true,
  forceFallback: true, // o mesmo arrasto no PC e no celular (a cópia que segue o ponteiro: .arrasto-voando)
  fallbackClass: 'arrasto-voando',
  ghostClass: 'arrasto-fantasma',
  chosenClass: 'arrasto-segurado',
}

export function useArrastoEntreListas({ aoSoltar }) {
  const ativo = ref(false)
  const instancias = new Map() // elemento → Sortable
  let Sortable = null
  const carregando = import('sortablejs').then((m) => { Sortable = m.default })

  async function montar(el) {
    await carregando
    if (!el || instancias.has(el) || !el.isConnected) return
    instancias.set(el, Sortable.create(el, {
      ...OPCOES,
      onStart: () => { ativo.value = true },
      onEnd: (evt) => {
        ativo.value = false
        const { item, from, to, oldIndex, newIndex } = evt
        if (from === to && oldIndex === newIndex) return
        // devolve o item para onde estava (o DOM é do Vue) e muda o estado
        item.remove()
        from.insertBefore(item, from.children[oldIndex] || null)
        aoSoltar(item.dataset.chave, to.dataset.lista, newIndex)
      },
    }))
  }

  /* :ref="arrasto.lista": monta no elemento novo e desmonta o que saiu da tela */
  function lista(el) {
    if (el) montar(el)
    for (const [elemento, sortable] of instancias) {
      if (!elemento.isConnected) { sortable.destroy(); instancias.delete(elemento) }
    }
  }

  onBeforeUnmount(() => {
    for (const sortable of instancias.values()) sortable.destroy()
    instancias.clear()
  })

  return { lista, ativo }
}
