/*
 * O texto que o reconhecimento de voz devolve, pronto para a busca (composables/useBuscaPorVoz.js):
 * sem o ponto final que alguns navegadores põem ("Goku." → "Goku") e sem espaços sobrando.
 * E a mensagem de cada erro do navegador. Testes em tests/fala.test.mjs.
 */
export const limparFala = (texto) => String(texto || '').replace(/\s+/g, ' ').trim().replace(/[.!?…]+$/u, '').trim()

const ERROS = {
  'not-allowed': 'Libere o microfone para o Must Watch nas permissões do navegador.',
  'service-not-allowed': 'Libere o microfone para o Must Watch nas permissões do navegador.',
  'audio-capture': 'Não achei um microfone neste aparelho.',
  network: 'A busca por voz precisa de internet.',
  'no-speech': 'Não ouvi nada. Toque no microfone e fale.',
}
/* aborted: a própria tela parou (trocou de página, tocou de novo) — sem aviso */
export const mensagemDoErroDeVoz = (codigo) => (codigo === 'aborted' ? '' : ERROS[codigo] || 'A busca por voz falhou. Tente de novo.')
