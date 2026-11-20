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
  /* as abas do topo e da barra de baixo (TopoApp, TabBar) */
  inicio: '<path d="m4 10 8-6 8 6v9H4z" /><path d="M9 19v-6h6v6" />',
  descobrir: '<circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />',
  listas: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />',
  admin: '<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" />',
  /* as ordens (utils/ordenarLista.js) */
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" />',
  az: '<path d="M3 18 6.5 6 10 18M4.2 14h4.6" /><path d="M14 6h6l-6 12h6" />',
  'seta-direita': '<path d="m9 5 7 7-7 7" />',
  'seta-direita-curta': '<path d="m9 18 6-6-6-6" />',
  'seta-esquerda': '<path d="m15 18-6-6 6-6" />',
  'seta-baixo': '<path d="m6 9 6 6 6-6" />',
  'seta-cima': '<path d="m6 15 6-6 6 6" />',
  fechar: '<path d="M6 6l12 12M18 6 6 18" />',
  mais: '<path d="M12 5v14M5 12h14" />',
  lupa: '<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />',
  filtro: '<path d="M4 6h16M7 12h10M10 18h4" />',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />',
  'mais-vertical': '<circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />',
  'mais-vertical-fino': '<circle cx="12" cy="5.5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="18.5" r="1.4" />',
  arrastar: '<circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" />', // a alça de mudar a ordem
  trocar: '<path d="M7 7h11l-3-3M17 17H6l3 3" />',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />',
  'ja-vi': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><path d="m9 12 2 2 4-4" />',
  'visto-circulo': '<circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" />',
  trofeu: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" /><path d="M12 13v4M8 20h8M9.5 17h5" />',
  estrela: '<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9Z" />',
  imagem: '<rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="8.5" cy="9" r="1.5" />',
  tela: '<rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" />',
  /* o seletor Pôster | Cena das grades (SeletorFormato.vue) */
  'formato-poster': '<rect x="7" y="3" width="10" height="18" rx="2" />',
  'formato-cena': '<rect x="3" y="6.5" width="18" height="11" rx="2" />',
  microfone: '<rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />',
  pessoa: '<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />',
  perfil: '<circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />',
  /* os da folha de ações (ModalAcoes), que tinha um dicionário só dela */
  excluir: '<path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />',
  sincronizar: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" />',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />',
  importar: '<path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" />',
  // globo: lista pública (tem link, aparece em Populares)
  globo: '<circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />',
  // roleta: o círculo com os raios e o centro
  roleta: '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" /><path d="M12 3v7M12 14v7M3 12h7M14 12h7" />',
  estudio: '<path d="M4 20h16" /><path d="M6 20V10l6-5 6 5v10" /><path d="M10 20v-5h4v5" />',
  externo: '<path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />',
  texto: '<path d="M5 6h14" /><path d="M5 10h14" /><path d="M5 14h9" /><path d="m15 18 2-4 2 4" /><path d="M15.6 17h2.8" />',
  visto: '<path d="m5 12.5 4.5 4.5L19 7.5" />',
  pausar: '<path d="M9 5v14" /><path d="M15 5v14" />',
  retomar: '<path d="M8 5v14l11-7Z" />',
  sino: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" /><path d="M10 20a2 2 0 0 0 4 0" />',
  assistir: '<path d="M8 5v14l11-7Z" />',
  desativar: '<path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z" /><path d="m5.6 5.6 12.8 12.8" />',
  ocultar: '<path d="M3 3l18 18" /><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4" /><path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />',
  wiki: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" /><path d="M4 19a2 2 0 0 1 2-2h13" /><path d="M9 7h6" /><path d="M9 11h4" />',
  reportar: '<path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" />',
  info: '<circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />',
  erro: '<circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" />',
  atencao: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" />',
  apoiar: '<path d="M12 20s-7-4.5-9.3-8.7C1.3 8.4 2.7 5 5.8 5c1.9 0 3.2 1.1 4 2.4h4.4C15 6.1 16.3 5 18.2 5c3.1 0 4.5 3.4 3.1 6.3C19 15.5 12 20 12 20Z" />',
  compartilhar: '<path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />',
  /* o passo a passo de instalar (PassosInstalar.vue): os botões dos navegadores */
  'mais-horizontal': '<circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" />',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" />',
  'adicionar-tela': '<rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" />',
  conectar: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />',
  /* o menu da administração (utils/adminMenu.js) */
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" />',
  lampada: '<path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />',
  banco: '<path d="M4 5c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />',
  grafico: '<path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" />',
  analise: '<path d="M3 3v18h18" /><path d="M8 17v-5" /><path d="M13 17V8" /><path d="M18 17v-9" />',
  // o pódio da Tier List (1º no meio, 2º e 3º dos lados)
  podio: '<path d="M9 20V8h6v12" /><path d="M3 20v-7h6M15 20v-4h6v4" /><path d="M2 20h20" /><path d="M12 3v2" />',
  ajustes: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" />',
  relogio: '<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />',
  // amostras de voz do dublador (components/pessoa/ModalAmostrasVoz.vue)
  ouvir: '<path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a10 10 0 0 1 0 14" />',
  carrossel: '<rect x="3" y="6" width="12" height="12" rx="2" /><path d="M18 8v8M21 10v4" />',
  'nao-dublador': '<path d="M10 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /><path d="M3 21a7 7 0 0 1 11-5.7" /><path d="m16 16 5 5" /><path d="m21 16-5 5" />',
  // redes (rodapé): a nota do TikTok, em traço como os outros
  tiktok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M14 4c.4 2.6 2.2 4.3 5 4.5" />',
}
/* o mesmo desenho com outro nome: a folha de ações chama o "fechar" de "remover" */
ICONES.remover = ICONES.fechar
/* a aba "Buscar" (utils/aparencia.js) usa o id do recurso */
ICONES.busca = ICONES.lupa

/*
 * O desenho em elementos ({ tag, attrs }), para o IconeApp montar sem v-html. Lido uma vez
 * por ícone e guardado: a mesma seta em 14 cartões não é lida 14 vezes.
 */
const lidos = new Map()
export const temIcone = (nome) => Boolean(nome && ICONES[nome])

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
