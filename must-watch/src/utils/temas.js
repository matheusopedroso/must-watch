/*
 * Os temas do momento: Halloween, Natal e Oscar. Enquanto um tema vale, o app troca a cor de
 * destaque (--gold e o que deriva dela) e a luz do fundo (.luz-fundo, _ambiente.scss).
 *
 * Quando vale:
 *   calendário  as datas ficam aqui (zero leitura); as do Oscar mudam a cada ano, na tabela OSCAR
 *   ajuste      o admin pode forçar um tema ou desligar, até uma data (Admin → Sistema → Tema do
 *               app; fica em indices/tema, lido no máximo a cada 6 h — stores/tema.js)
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
 * Cada tema: o destaque (o mesmo formato de utils/aparencia.js → DESTAQUES: texto escuro em cima
 * com contraste de 4.5:1 ou mais), a segunda luz do fundo (a primeira é o próprio destaque) e o
 * filtro da arte do topo das telas de conteúdo (components/ArteTopo.vue).
 * periodo(ano) → [primeiro dia, último dia], os dois inclusive, no dia local; null = não tem.
 */
export const TEMAS = [
  {
    id: 'halloween',
    nome: 'Halloween',
    descricao: 'Laranja e roxo, do fim de outubro ao Dia de Finados.',
    destaque: { h: 28, s: 92, l: 59, rgb: '247, 145, 54', sobre: '#2a1402' },
    luz: '150, 90, 220',
    arte: 'hue-rotate(-12deg) saturate(1.15) brightness(0.6)',
    periodo: (ano) => [`${ano}-10-20`, `${ano}-11-02`],
  },
  {
    id: 'natal',
    nome: 'Natal',
    descricao: 'Vermelho e verde, do começo de dezembro ao Natal.',
    destaque: { h: 0, s: 78, l: 67, rgb: '236, 104, 104', sobre: '#2a0606' },
    luz: '72, 170, 110',
    arte: 'hue-rotate(-32deg) saturate(1.05) brightness(0.58)',
    periodo: (ano) => [`${ano}-12-01`, `${ano}-12-25`],
  },
  {
    id: 'oscar',
    nome: 'Oscar',
    descricao: 'Dourado de estatueta, dos indicados até a noite da cerimônia.',
    destaque: { h: 42, s: 83, l: 65, rgb: '240, 196, 92', sobre: '#241900' },
    luz: '255, 225, 160',
    arte: 'sepia(0.7) saturate(1.2) hue-rotate(-6deg) brightness(0.62)',
    periodo: (ano) => (OSCAR[ano] ? [OSCAR[ano].indicados, diaSeguinte(OSCAR[ano].cerimonia.slice(0, 10))] : null),
  },
]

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

/* o tema no <html>: data-tema (para o CSS de cada tema), a segunda luz do fundo e o tom da arte */
export function aplicarTema(tema, raiz = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!raiz) return
  if (tema) {
    raiz.dataset.tema = tema.id
    raiz.style.setProperty('--luz-2-rgb', tema.luz)
    raiz.style.setProperty('--arte-filtro', tema.arte)
  } else {
    delete raiz.dataset.tema
    raiz.style.removeProperty('--luz-2-rgb')
    raiz.style.removeProperty('--arte-filtro')
  }
}
