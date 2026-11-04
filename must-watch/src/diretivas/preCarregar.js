/*
 * v-pre-carregar="midia": começa a buscar os detalhes do título antes da página abrir —
 * no toque (celular) ou depois de ~120 ms com o mouse em cima (desktop). Quando a
 * página abre, a consulta ao TMDB já está no cache e o conteúdo aparece na hora.
 * Busca sem as notas externas (OMDb), que a página pede ao abrir; cada título é
 * pré-carregado no máximo uma vez por sessão. O serviço dos detalhes só baixa no primeiro
 * pré-carregamento (fora da primeira abertura do app: ele é só de quem toca num título).
 */
const jaPedidos = new Set()

export function preCarregar(midia) {
  if (!midia?.tipo || !midia?.id) return
  const chave = `${midia.tipo}:${midia.id}`
  if (jaPedidos.has(chave)) return
  jaPedidos.add(chave)
  import('@/services/tmdb/detalhes')
    .then(({ detalhes }) => detalhes(midia.tipo, midia.id, { comNotas: false }))
    .catch(() => jaPedidos.delete(chave))
}

export default {
  mounted(el, binding) {
    let timer = null
    const ao = {
      entrar: (e) => {
        if (e.pointerType !== 'mouse') return
        clearTimeout(timer)
        timer = setTimeout(() => preCarregar(el._midia), 120)
      },
      sair: () => clearTimeout(timer),
      tocar: () => preCarregar(el._midia),
    }
    el._midia = binding.value
    el._preCarregar = ao
    el.addEventListener('pointerenter', ao.entrar)
    el.addEventListener('pointerleave', ao.sair)
    el.addEventListener('touchstart', ao.tocar, { passive: true })
  },
  updated(el, binding) {
    el._midia = binding.value
  },
  unmounted(el) {
    const ao = el._preCarregar
    if (!ao) return
    el.removeEventListener('pointerenter', ao.entrar)
    el.removeEventListener('pointerleave', ao.sair)
    el.removeEventListener('touchstart', ao.tocar)
  },
}
