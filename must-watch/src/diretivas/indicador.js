/*
 * v-indicador: fundo da aba ativa que DESLIZA até a aba escolhida (em vez de trocar de
 * uma vez). Use no contêiner das abas; a aba ativa é o filho com .ativa ou .ativo.
 *   <nav class="abas" v-indicador> <button :class="{ ativa: … }">…</button> … </nav>
 * O desenho fica no CSS global (assets/components/_indicador.scss): um ::before do
 * contêiner posicionado pelas variáveis --ind-x/--ind-y/--ind-w/--ind-h.
 *
 * `v-indicador="false"` desliga (nada é observado). Serve para um componente que usa o
 * deslizante só em uma das variantes — Abas.vue, que o liga na cápsula e não nas pílulas.
 */
function medir(el) {
  const alvo = el.querySelector(':scope > .ativa, :scope > .ativo')
  if (!alvo) {
    el.style.setProperty('--ind-w', '0px')
    return
  }
  // o ::before fica dentro do conteúdo rolável (rola junto): sem descontar o scrollLeft
  el.style.setProperty('--ind-x', `${alvo.offsetLeft}px`)
  el.style.setProperty('--ind-y', `${alvo.offsetTop}px`)
  el.style.setProperty('--ind-w', `${alvo.offsetWidth}px`)
  el.style.setProperty('--ind-h', `${alvo.offsetHeight}px`)
}

export default {
  mounted(el, binding) {
    if (binding.value === false) return
    el.classList.add('com-indicador')
    const atualizar = () => medir(el)
    // troca de aba (classe), abas novas, mudança de tamanho e rolagem lateral das abas
    const mutacao = new MutationObserver(atualizar)
    mutacao.observe(el, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true })
    const tamanho = new ResizeObserver(atualizar)
    tamanho.observe(el)
    el.addEventListener('scroll', atualizar, { passive: true })
    el._indicador = { mutacao, tamanho, atualizar }
    // 1ª medida sem animação; depois disso o deslizar fica ligado
    requestAnimationFrame(() => {
      atualizar()
      requestAnimationFrame(() => el.classList.add('indicador-pronto'))
    })
  },
  unmounted(el) {
    const i = el._indicador
    if (!i) return
    i.mutacao.disconnect()
    i.tamanho.disconnect()
    el.removeEventListener('scroll', i.atualizar)
    delete el._indicador
  },
}
