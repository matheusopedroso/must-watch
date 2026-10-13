/*
 * "Reportar um problema" (components/app/ModalRelato.vue → Admin → Relatos), na parte que é só
 * REGRA: os tipos, o contexto que vai junto sem a pessoa digitar e o intervalo entre envios.
 * Testes em tests/relatos.test.mjs.
 */

export const TIPOS_RELATO = [
  { id: 'problema', rotulo: 'Algo não funciona', dica: 'O que você fez, o que esperava e o que aconteceu.' },
  { id: 'dublagem', rotulo: 'Dublagem errada', dica: 'Qual título, qual personagem e o que está errado.' },
  { id: 'ideia', rotulo: 'Sugestão', dica: 'O que faria o app melhor para você?' },
]
export const MAX_TEXTO_RELATO = 2000
export const INTERVALO_RELATO = 60 * 1000 // um envio por minuto (o banco também limita o tamanho)

/* "Android · Chrome · 390×844 · app instalado" — sem a string inteira do navegador */
export function aparelhoResumido(userAgent = '', { largura = 0, altura = 0, instalado = false } = {}) {
  const ua = String(userAgent)
  const sistema = /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
      : /Windows/.test(ua) ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
          : /Linux/.test(ua) ? 'Linux' : 'outro sistema'
  const navegador = /Edg\//.test(ua) ? 'Edge'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
      : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
        : /CriOS|Chrome\//.test(ua) ? 'Chrome'
          : /Safari\//.test(ua) ? 'Safari' : 'outro navegador'
  return [sistema, navegador, largura && altura ? `${largura}×${altura}` : '', instalado ? 'app instalado' : 'no navegador']
    .filter(Boolean).join(' · ')
}

/* o que vai junto com o relato: a tela em que a pessoa estava, a versão do app e o aparelho */
export function contextoDoRelato({ rota = '', titulo = '', versao = '', build = '', aparelho = '' } = {}) {
  return {
    rota: String(rota).slice(0, 300),
    tela: String(titulo).replace(/\s*[—-]\s*Must Watch\s*$/, '').slice(0, 150),
    versao: [versao, build].filter(Boolean).join(' · ').slice(0, 60),
    aparelho: String(aparelho).slice(0, 200),
  }
}

/* pode mandar outro agora? → { pode, espera } (espera em segundos, para a mensagem) */
export function podeEnviarRelato(ultimoEnvio = 0, agora = Date.now()) {
  if (!ultimoEnvio) return { pode: true, espera: 0 }
  const falta = Number(ultimoEnvio || 0) + INTERVALO_RELATO - agora
  return falta > 0 ? { pode: false, espera: Math.ceil(falta / 1000) } : { pode: true, espera: 0 }
}
