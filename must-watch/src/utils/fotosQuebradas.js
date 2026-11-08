/*
 * Fotos de pessoas que não carregaram nesta sessão (link apagado, site fora do ar, hotlink
 * bloqueado). Quem mostra a foto consulta aqui e, se ela quebrou, cai no visual de "sem foto"
 * da própria tela, em vez da imagem quebrada. A chave é o valor salvo (caminho do TMDB ou link),
 * então a mesma foto quebrada não é pedida de novo em outra tela.
 *   <img v-if="fotoOk(foto)" :src="imagem(foto)" @error="aoFalharFoto($event, foto)" />
 *   <span v-else>…sem foto…</span>
 *
 * Uma falha não é sentença: no celular a rede oscila, e a foto que caiu uma vez era marcada como
 * quebrada pela sessão inteira — em todas as telas ("a foto local não carrega sempre").
 * aoFalharFoto tenta de novo UMA vez, um pouco depois e com o endereço levemente diferente (para
 * o navegador não reaproveitar a falha); só a segunda falha marca a foto.
 */
import { reactive } from 'vue'

const quebradas = reactive(new Set())

export const fotoOk = (foto) => Boolean(foto) && !quebradas.has(foto)

export function marcarFotoQuebrada(foto) {
  if (foto) quebradas.add(foto)
}

/* o mesmo endereço com um parâmetro a mais: o navegador pede de novo em vez de lembrar a falha */
export function comNovaTentativa(src) {
  const texto = String(src || '')
  if (!texto) return texto
  return `${texto}${texto.includes('?') ? '&' : '?'}tentativa=1`
}

const ESPERA_NOVA_TENTATIVA = 1200

/* @error de uma foto: 1ª falha → tenta de novo daqui a pouco; 2ª → marca como quebrada */
export function aoFalharFoto(evento, foto) {
  const img = evento?.target
  if (!img || img.dataset.tentou === '1' || /[?&]tentativa=1/.test(img.src)) {
    marcarFotoQuebrada(foto)
    return
  }
  img.dataset.tentou = '1'
  const original = img.src
  setTimeout(() => {
    // a <img> pode ter trocado de foto ou saído da tela nesse meio-tempo
    if (img.isConnected && img.src === original) img.src = comNovaTentativa(original)
  }, ESPERA_NOVA_TENTATIVA)
}
