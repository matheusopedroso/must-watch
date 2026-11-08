/*
 * v-surgir: a imagem aparece com um fade curto quando termina de carregar, em vez de
 * "pintar" aos pedaços. Usar direto no <img>:
 *   <img v-surgir :src="…" />
 * Segurança: se a imagem já veio do cache (complete) ou deu erro, aparece na hora —
 * nunca fica escondida. Visual no CSS global (assets/components/_surgir.scss).
 * `chegou`: a imagem veio da rede agora (não do cache) — para quem quer uma entrada própria só
 * nesse caso (FotoPessoa.vue: o círculo brilha enquanto carrega e a foto entra por cima).
 */
function revelar(el) {
  el.classList.add('surgiu')
}

function preparar(el) {
  el.classList.remove('surgiu', 'chegou')
  if (el.complete && el.naturalWidth) revelar(el) // cache: sem fade, já pronta
}

export default {
  mounted(el) {
    el.classList.add('surge')
    const aoTerminar = () => { el.classList.add('chegou'); revelar(el) }
    el.addEventListener('load', aoTerminar)
    el.addEventListener('error', aoTerminar)
    el._surgir = aoTerminar
    preparar(el)
  },
  /*
   * A mesma <img> trocou de src (ex.: a foto do TMDB deu lugar à do cadastro do app). Se ela já
   * estava à mostra, CONTINUA à mostra: o navegador segue pintando a imagem antiga até a nova
   * chegar, e a troca é direta. Antes ela era escondida para entrar de novo, e o quadro piscava
   * vazio "como imagem quebrada" por um instante. Só quem ainda não tinha aparecido espera.
   */
  updated(el, binding, vnode, antigo) {
    if (vnode.props?.src === antigo.props?.src) return
    if (el.classList.contains('surgiu')) return
    preparar(el)
  },
  unmounted(el) {
    el.removeEventListener('load', el._surgir)
    el.removeEventListener('error', el._surgir)
  },
}
