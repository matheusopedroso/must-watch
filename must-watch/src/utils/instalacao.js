/*
 * Quando o banner "Instale o Must Watch" aparece (components/BannerInstalar.vue). Antes a
 * instalação ficava escondida em Perfil → App; agora ela vem até a pessoa, mas sem insistir:
 * "Agora não" guarda o dia e o banner só volta depois de DIAS_DISPENSADO dias.
 * Testes em tests/instalacao.test.mjs.
 */
export const DIAS_DISPENSADO = 30
const DIA_MS = 24 * 60 * 60 * 1000

/*
 * modo: o da store (prompt | ios | menu | null — null = já instalado ou não dá)
 * celular: toque/tela pequena. No computador, só com o botão de instalar do navegador
 *          ('prompt'): "abra o menu e procure Instalar" no PC é ruído.
 */
export function deveMostrarBanner({ modo = null, celular = false, dispensadoEm = 0, agora = Date.now() } = {}) {
  if (!modo) return false
  if (modo !== 'prompt' && !celular) return false
  const quando = Number(dispensadoEm) || 0
  return !quando || agora - quando >= DIAS_DISPENSADO * DIA_MS
}
