/*
 * Fotos de pessoas que não carregaram nesta sessão (link apagado, site fora do ar, hotlink
 * bloqueado). Quem mostra a foto consulta aqui e, se ela quebrou, cai no visual de "sem foto"
 * da própria tela, em vez da imagem quebrada. A chave é o valor salvo (caminho do TMDB ou link),
 * então a mesma foto quebrada não é pedida de novo em outra tela.
 *   <img v-if="fotoOk(foto)" :src="imagem(foto)" @error="marcarFotoQuebrada(foto)" />
 *   <span v-else>…sem foto…</span>
 */
import { reactive } from 'vue'

const quebradas = reactive(new Set())

export const fotoOk = (foto) => Boolean(foto) && !quebradas.has(foto)

export function marcarFotoQuebrada(foto) {
  if (foto) quebradas.add(foto)
}
