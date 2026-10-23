/*
 * O navegador é um robô de busca ou de prévia (Googlebot, a Inspeção de URL do Search Console,
 * Bing, redes sociais)? Usado para tirar o que é só cortina de carregamento — a tela de abertura
 * (components/AberturaApp.vue) cobria a página inteira na captura do Google. O conteúdo é o mesmo
 * para gente e para robô (nada de cloaking); só a cortina sai. Testes em tests/robo.test.mjs.
 */
const ROBOS = /bot\b|bot\/|crawler|spider|crawling|google-inspectiontool|googleother|mediapartners-google|facebookexternalhit|whatsapp|telegrambot|slurp|duckduckgo|yandex|baiduspider/i

export function ehRobo(agente = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  return ROBOS.test(String(agente || ''))
}
