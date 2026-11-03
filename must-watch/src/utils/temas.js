/*
 * Os temas do momento: Halloween, Natal e Oscar. Enquanto um tema vale, o app troca a cor de
 * destaque (--gold e o que deriva dela) e a luz do fundo (.luz-fundo, _ambiente.scss).
 *
 * Quando vale:
 *   calendário  as datas ficam aqui (zero leitura); as do Oscar mudam a cada ano, na tabela OSCAR
 *   ajuste      o admin pode forçar um tema ou desligar, até uma data (Admin → Tema e integrações;
 *               fica em indices/tema, lido no máximo a cada 6 h — stores/tema.js)
 *   a pessoa    pode desligar em Perfil → Aparência → Temas do momento (config.aparencia.temas)
 *
 * Só regra, sem rede: quem lê o ajuste é stores/tema.js e quem aplica é stores/config.js.
 * Testes em tests/temas.test.mjs.
 */
import { chaveDoDia } from './datas.js'

/*
 * As datas do Oscar (press.oscars.org): o tema entra no dia dos indicados e sai no dia seguinte à
 * cerimônia. A cerimônia vai no horário de Brasília (o bolão fecha nela).
 */
export const OSCAR = {
  2027: { edicao: 99, indicados: '2027-01-21', cerimonia: '2027-03-14T21:00:00-03:00' },
}

const diaSeguinte = (dia) => {
  const [a, m, d] = dia.split('-').map(Number)
  return chaveDoDia(new Date(a, m - 1, d + 1))
}

/*
 * Cada tema:
 *   destaque  a cor dos botões e selos (o formato de utils/aparencia.js → DESTAQUES: texto escuro em
 *             cima com contraste de 4.5:1 ou mais)
 *   tom       o fundo do app inteiro: o grafite, os vidros (menus), o véu e o texto apagado
 *             (as variáveis de assets/base/_variaveis.scss)
 *   luz       a segunda luz do fundo (a primeira é o próprio destaque)
 *   arte      o filtro da arte do topo das telas de conteúdo (components/ArteTopo.vue)
 *   enfeite   a figurinha ao lado da logo (components/tema/EnfeiteLogo.vue) e no cabeçalho da faixa
 *   faixa     o título e a descrição da faixa do tema na Início (components/tema/FaixaTema.vue;
 *             o do Oscar muda com a edição: utils/faixaTema.js → tituloDoOscar)
 * A decoração que se mexe (abóboras, teias, neve, pisca-pisca, holofotes) é a de cada tema em
 * components/tema/DecoracaoTema.vue.
 * periodo(ano) → [primeiro dia, último dia], os dois inclusive, no dia local; null = não tem.
 */
export const TEMAS = [
  {
    id: 'halloween',
    nome: 'Halloween',
    descricao: 'Fundo roxo, abóboras flutuando, teias nos cantos e morcegos, do fim de outubro ao Dia de Finados.',
    destaque: { h: 28, s: 92, l: 59, rgb: '247, 145, 54', sobre: '#2a1402' },
    tom: { ink: '19, 12, 24', ink2: '32, 21, 40', ink3: '#3d2a4a', vidro: '28, 17, 36', veu: '10, 5, 13', muted: '#b3a3c2' },
    luz: '150, 90, 220',
    enfeite: 'abobora',
    faixa: { titulo: 'Terror para o Halloween', rotulo: 'Filmes de Halloween e de terror' },
    arte: 'hue-rotate(-12deg) saturate(1.15) brightness(0.6)',
    periodo: (ano) => [`${ano}-10-20`, `${ano}-11-02`],
  },
  {
    id: 'natal',
    nome: 'Natal',
    descricao: 'Fundo verde-pinheiro, neve caindo e pisca-pisca no topo, do começo de dezembro ao Natal.',
    destaque: { h: 0, s: 78, l: 67, rgb: '236, 104, 104', sobre: '#2a0606' },
    tom: { ink: '9, 19, 15', ink2: '17, 32, 26', ink3: '#27402f', vidro: '13, 26, 21', veu: '4, 9, 7', muted: '#a3b8aa' },
    luz: '72, 170, 110',
    enfeite: 'gorro',
    faixa: { titulo: 'Especiais de Natal', rotulo: 'Filmes e séries de Natal' },
    arte: 'hue-rotate(-32deg) saturate(1.05) brightness(0.58)',
    periodo: (ano) => [`${ano}-12-01`, `${ano}-12-25`],
  },
  {
    id: 'oscar',
    nome: 'Oscar',
    descricao: 'Preto e dourado, holofotes e brilho caindo, dos indicados até a noite da cerimônia.',
    destaque: { h: 42, s: 83, l: 65, rgb: '240, 196, 92', sobre: '#241900' },
    tom: { ink: '10, 9, 7', ink2: '24, 20, 13', ink3: '#362d1b', vidro: '19, 16, 10', veu: '4, 3, 2', muted: '#b8ac8e' },
    luz: '255, 225, 160',
    enfeite: 'estrela',
    faixa: { titulo: 'Oscar', rotulo: 'Os indicados ao Oscar' },
    arte: 'sepia(0.7) saturate(1.2) hue-rotate(-6deg) brightness(0.62)',
    periodo: (ano) => (OSCAR[ano] ? [OSCAR[ano].indicados, diaSeguinte(OSCAR[ano].cerimonia.slice(0, 10))] : null),
  },
]

/*
 * O ano da cerimônia que interessa em `agora`: a deste ano até o dia seguinte a ela; depois, a do
 * ano que vem. Ano fora da tabela OSCAR: conta com o fim de março.
 */
export function anoDoOscar(agora = Date.now()) {
  const dia = chaveDoDia(agora)
  const ano = Number(dia.slice(0, 4))
  const cerimonia = OSCAR[ano]?.cerimonia.slice(0, 10) || `${ano}-03-31`
  return dia <= diaSeguinte(cerimonia) ? ano : ano + 1
}

export const temaPorId = (id) => TEMAS.find((t) => t.id === id) || null

/* o tema do calendário no dia de `agora` (ou null) */
export function temaDoCalendario(agora = Date.now()) {
  const dia = chaveDoDia(agora)
  const ano = Number(dia.slice(0, 4))
  return TEMAS.find((t) => {
    const p = t.periodo(ano)
    return p && dia >= p[0] && dia <= p[1]
  }) || null
}

/*
 * O ajuste do admin (indices/tema): { modo: 'auto' | 'forcar' | 'desligado', tema?, ate? }.
 * `ate` é o último dia em que o ajuste vale (inclusive); depois dele, volta o calendário.
 * Sem ajuste, modo desconhecido ou tema que não existe: o calendário.
 */
export function ajusteValendo(ajuste, agora = Date.now()) {
  if (!ajuste || !['forcar', 'desligado'].includes(ajuste.modo)) return null
  if (ajuste.ate && chaveDoDia(agora) > ajuste.ate) return null
  if (ajuste.modo === 'forcar' && !temaPorId(ajuste.tema)) return null
  return ajuste
}

export function temaDoMomento(agora = Date.now(), ajuste = null) {
  const valendo = ajusteValendo(ajuste, agora)
  if (valendo?.modo === 'desligado') return null
  if (valendo?.modo === 'forcar') return temaPorId(valendo.tema)
  return temaDoCalendario(agora)
}

/* um tema só vale para quem não desligou em Aparência (sem escolha = ligado) */
export const temasLigados = (aparencia) => aparencia?.temas !== false
/* o que se mexe na decoração (abóboras, neve, confete): também ligado por padrão */
export const temasAnimados = (aparencia) => aparencia?.temasAnimados !== false

/* "Natal · até 25/12 (automático)" — o resumo do Admin */
export function resumoDoTema(agora = Date.now(), ajuste = null) {
  const tema = temaDoMomento(agora, ajuste)
  const valendo = ajusteValendo(ajuste, agora)
  const dataCurta = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
  if (valendo?.modo === 'desligado') return `Desligado pelo admin${valendo.ate ? ` até ${dataCurta(valendo.ate)}` : ''}`
  if (!tema) return 'Nenhum tema agora (calendário)'
  if (valendo?.modo === 'forcar') return `${tema.nome}, ligado pelo admin${valendo.ate ? ` até ${dataCurta(valendo.ate)}` : ''}`
  const fim = tema.periodo(Number(chaveDoDia(agora).slice(0, 4)))[1]
  return `${tema.nome} até ${dataCurta(fim)} (calendário)`
}

/* as variáveis que um tema escreve no <html> (sem tema, saem e voltam as de _variaveis.scss) */
export function variaveisDoTema(tema) {
  if (!tema) return {}
  const { tom } = tema
  return {
    '--luz-2-rgb': tema.luz,
    '--arte-filtro': tema.arte,
    '--ink-rgb': tom.ink,
    '--ink-2-rgb': tom.ink2,
    '--ink-3': tom.ink3,
    '--vidro-rgb': tom.vidro,
    '--veu-rgb': tom.veu,
    '--muted': tom.muted,
  }
}
const VARIAVEIS = Object.keys(variaveisDoTema(TEMAS[0]))

/* o tema no <html>: data-tema (para o CSS de cada tema) e as variáveis (tom, luzes, arte) */
export function aplicarTema(tema, raiz = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!raiz) return
  if (tema) raiz.dataset.tema = tema.id
  else delete raiz.dataset.tema
  const valores = variaveisDoTema(tema)
  for (const nome of VARIAVEIS) {
    if (valores[nome]) raiz.style.setProperty(nome, valores[nome])
    else raiz.style.removeProperty(nome)
  }
  // a cor da barra do navegador e do app instalado acompanha o fundo
  const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="theme-color"]') : null
  if (meta) {
    if (!meta.dataset.original) meta.dataset.original = meta.getAttribute('content') || ''
    meta.setAttribute('content', tema ? `rgb(${tema.tom.ink})` : meta.dataset.original)
  }
}
