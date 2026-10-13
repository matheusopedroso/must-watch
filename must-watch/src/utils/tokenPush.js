/*
 * O token dos avisos no celular (FCM) deste aparelho, guardado no localStorage — o token é só
 * deste navegador. Fica à parte para quem só precisa SABER se os avisos estão ligados
 * (stores/acompanhamento.js, montado na abertura) não puxar o módulo inteiro das notificações
 * (services/firebase/notificacoes.js, que liga, desliga e renova).
 */
const CHAVE = 'mustwatch:push-token'

/* este aparelho já está ligado? '' quando não */
export const tokenDesteAparelho = () => {
  try { return localStorage.getItem(CHAVE) || '' } catch { return '' }
}

/* guarda o token novo ('' apaga) */
export const guardarTokenDoAparelho = (token) => {
  try { token ? localStorage.setItem(CHAVE, token) : localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ }
}
