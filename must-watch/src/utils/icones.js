/*
 * Os ícones do app num lugar só. Cada desenho estava copiado em 2 a 14 telas — a seta "›"
 * sozinha existia 14 vezes. Corrigir um traço era caçar todas as cópias.
 *
 * Os desenhos são de 24×24, em traço (o estilo de cor e espessura continua com quem usa:
 * `stroke`, `fill` e tamanho vêm do CSS de cada tela). Quem desenha é o IconeApp.vue:
 *
 *   <IconeApp nome="lupa" class="frase-lupa" />
 *
 * Ficaram de fora, de propósito, os desenhos que alguma tela estiliza POR DENTRO (o ✓ que se
 * "desenha" em BotaoVisto, os caminhos pintados de BotaoAcompanhar/BotaoQueroVer): o CSS com
 * escopo da tela não alcança o interior de outro componente.
 *
 * Testes em tests/icones.test.mjs.
 */
export const ICONES = {
  'seta-direita': '<path d="m9 5 7 7-7 7" />',
  'seta-direita-curta': '<path d="m9 18 6-6-6-6" />',
  'seta-esquerda': '<path d="m15 18-6-6 6-6" />',
  'seta-baixo': '<path d="m6 9 6 6 6-6" />',
  fechar: '<path d="M6 6l12 12M18 6 6 18" />',
  mais: '<path d="M12 5v14M5 12h14" />',
  lupa: '<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />',
  filtro: '<path d="M4 6h16M7 12h10M10 18h4" />',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />',
  'mais-vertical': '<circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />',
  'mais-vertical-fino': '<circle cx="12" cy="5.5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="18.5" r="1.4" />',
  trocar: '<path d="M7 7h11l-3-3M17 17H6l3 3" />',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />',
  'ja-vi': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><path d="m9 12 2 2 4-4" />',
  'visto-circulo': '<circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" />',
  estrela: '<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9Z" />',
  imagem: '<rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="8.5" cy="9" r="1.5" />',
  tela: '<rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" />',
  microfone: '<rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />',
  pessoa: '<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />',
  perfil: '<circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />',
}

/*
 * O desenho em elementos ({ tag, attrs }), para o IconeApp montar sem v-html. Lido uma vez
 * por ícone e guardado: a mesma seta em 14 cartões não é lida 14 vezes.
 */
const lidos = new Map()
export function elementosDoIcone(nome) {
  if (lidos.has(nome)) return lidos.get(nome)
  const desenho = ICONES[nome] || ''
  const elementos = [...desenho.matchAll(/<(\w+)\s+([^>]*?)\s*\/>/g)].map(([, tag, attrs]) => ({
    tag,
    attrs: Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  }))
  lidos.set(nome, elementos)
  return elementos
}
