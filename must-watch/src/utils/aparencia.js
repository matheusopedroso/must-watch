/*
 * Aparência: o que a pessoa escolhe em Perfil → Aparência.
 *
 *   cartao   'poster' (2:3, o padrão) ou 'cena' (16:9, o banner do título)
 *   cartaoMostra  o que aparece no cartão (nota, selo de série, ano, ações)
 *   densidade     quantos cartões por linha nas grades
 *   sugestoes 'banner' (o padrão: uma cena grande no topo da Início) ou 'cartoes' (o carrossel de pôsteres)
 *   passarSozinho  as Sugestões trocam de título sozinhas (ligado por padrão)
 *   nomeTitulo 'logo' (a logo oficial no topo da página do título, quando há uma legível) ou 'texto'
 *   destaque a cor do app (--gold e tudo que deriva dela)
 *   temas    os temas do momento (Natal, Halloween, Oscar) trocam a cor e o clima (utils/temas.js)
 *   abertura a tela que o app abre
 *   abas     quais abas aparecem na barra, e em que ordem
 *   tamanhoTexto  'normal', 'grande' ou 'maior': o texto do app inteiro (o tamanho da raiz do
 *            documento; todo texto do app é em rem). Aplicado também antes do app abrir (index.html)
 *
 * Tudo isso viaja no mesmo documento de configurações que já era gravado (stores/config.js):
 * nenhuma leitura ou gravação a mais no Firestore.
 *
 * A cor é aplicada em variáveis no <html>, não em folha de estilo: o app inteiro usa
 * var(--gold) / rgba(var(--gold-rgb), …) / var(--sobre-destaque), então trocar as três
 * variáveis troca a cor em todo lugar de uma vez — inclusive nos botões do design system,
 * por causa da regra em assets/base/_variaveis.scss que liga --button-h/s/l a elas.
 *
 * Testes em tests/aparencia.test.mjs.
 */

/* Todas as cores aqui são claras o bastante para o texto escuro em cima delas passar de
   4.5:1 (o mínimo da WCAG AA) — foi por isso que não entrou um seletor de cor livre. */
import { pode } from './planos.js'

export const DESTAQUES = [
  { id: 'dourado', nome: 'Dourado', h: 41, s: 78, l: 60, rgb: '233, 182, 73', sobre: '#231803' },
  { id: 'coral', nome: 'Coral', h: 14, s: 85, l: 67, rgb: '242, 133, 99', sobre: '#28120b' },
  { id: 'verde', nome: 'Verde', h: 142, s: 48, l: 60, rgb: '104, 202, 140', sobre: '#0b2816' },
  { id: 'azul', nome: 'Azul', h: 199, s: 80, l: 65, rgb: '94, 192, 237', sobre: '#0b1f28' },
  { id: 'lilas', nome: 'Lilás', h: 270, s: 62, l: 74, rgb: '189, 148, 230', sobre: '#190b28' },
  { id: 'rosa', nome: 'Rosa', h: 336, s: 80, l: 72, rgb: '241, 126, 172', sobre: '#280b17' },
]

/*
 * como as Sugestões da Início aparecem: o banner (padrão, fixo no topo da Início, na largura da
 * tela) ou os cartões de pôster (no lugar que a pessoa escolher em Seções da Início).
 * O id dos cartões é 'cartoes' e não o antigo 'cards' de propósito: 'cards' foi o padrão até
 * out/2026 e ficou salvo em todo aparelho — quem tem 'cards' não escolheu, então vai para o banner.
 */
export const FORMATOS_SUGESTOES = [
  { id: 'banner', nome: 'Banner', descricao: 'Um título por vez, numa cena grande no topo da Início.' },
  { id: 'cartoes', nome: 'Cartões', descricao: 'Pôsteres lado a lado, no lugar que você escolher.' },
]

/* o nome no topo da página do título: a logo oficial (utils/logoTitulo.js) ou sempre em texto */
export const NOMES_DO_TITULO = [
  { id: 'logo', nome: 'Logo oficial', descricao: 'A logo do filme ou da série, quando há uma em português que aparece bem.' },
  { id: 'texto', nome: 'Texto', descricao: 'Sempre o nome escrito, na fonte do app.' },
]
export const usaLogoNoTitulo = (aparencia) => aparencia?.nomeTitulo !== 'texto'

/*
 * O que aparece em cima e embaixo do cartão. Tudo ligado por padrão — isto existe para quem
 * não liga para nota do TMDB não carregar aquele número em cada cartão para sempre.
 * O TÍTULO não está aqui de propósito: cartão sem nome não é cartão enxuto, é adivinhação.
 */
export const CARTAO_CAMPOS = [
  { id: 'nota', nome: 'Nota do TMDB', descricao: 'A estrela com a média, quando há votos suficientes.' },
  { id: 'tipo', nome: 'Selo de série', descricao: 'A etiqueta que diferencia série de filme.' },
  { id: 'ano', nome: 'Ano', descricao: 'O ano embaixo do título, nas grades e nas faixas.' },
  { id: 'acoes', nome: 'Ações no cartão', descricao: 'Quero ver, Já vi e Salvar em lista. No computador, aparecem ao passar o mouse; no celular, o Quero ver fica à vista e o resto aparece ao segurar o cartão.' },
]

export const CARTAO_MOSTRA_PADRAO = Object.fromEntries(CARTAO_CAMPOS.map((c) => [c.id, true]))

/* um campo está ligado? (campo desconhecido = ligado, para nada sumir por engano) */
export function mostraNoCartao(aparencia, campo) {
  const valor = aparencia?.cartaoMostra?.[campo]
  return typeof valor === 'boolean' ? valor : true
}

/*
 * Quantos cartões por linha nas grades, em três faixas de tela:
 *
 *   colunas        computador (≥ 900 px)
 *   colunasTablet  tablet e celular deitado (561–899 px)
 *   colunasMovel   celular em pé (≤ 560 px)
 *
 * Os cortes são 560 e 900 de propósito: são os mesmos de TrilhoComSetas.vue e os mesmos que
 * o `sizes` do cartão declara ao navegador. Quando a grade trocava de colunas em 719 px e o
 * cartão dizia "30vw até 899", o tablet pegava a contagem do computador (seis colunas de
 * 110 px no Compacto) e ainda baixava a imagem do tamanho errado.
 */
export const DENSIDADES = [
// o conteúdo cresce com a tela (até --largura-conteudo, 1552px): a cada faixa de computador
// entra uma coluna, para o pôster ficar do mesmo tamanho em vez de inflar
//   colunasXl ≥1600px · colunasLargo 1200–1599px · colunas 900–1199px
  { id: 'grande', nome: 'Grande', descricao: 'Menos títulos por linha, pôster maior.', colunasXl: 5, colunasLargo: 4, colunas: 3, colunasTablet: 2, colunasMovel: 2 },
  { id: 'padrao', nome: 'Padrão', descricao: 'O equilíbrio de sempre.', colunasXl: 6, colunasLargo: 5, colunas: 4, colunasTablet: 3, colunasMovel: 2 },
  { id: 'compacto', nome: 'Compacto', descricao: 'Mais títulos de uma vez, pôster menor.', colunasXl: 8, colunasLargo: 7, colunas: 6, colunasTablet: 4, colunasMovel: 3 },
]

/*
 * O `sizes` do <img> dos cartões DA GRADE: quanto da tela cada cartão ocupa em cada faixa.
 * Sem isto o navegador acredita no valor fixo que estava escrito no cartão (230 px) e baixa
 * um w500 para um cartão de 160 px no Compacto, ou um w500 borrado para os 336 px do Grande.
 *
 * As contas usam a grade de verdade: o miolo para em 1552 px (--largura-conteudo, em
 * assets/base/_variaveis.scss) e há 16 px entre cartões. Nas faixas que acompanham a tela sai em
 * vw, contando só 16 px de beirada (a de verdade, --margem-lateral, é maior ou igual): declarar
 * um pouco mais é seguro (imagem um degrau maior), declarar menos deixa borrado.
 */
const LARGURA_MAXIMA_GRADE = 1552
const ESPACO_GRADE = 16

const vwPorColuna = (n, larguraDeReferencia) =>
  Math.ceil(((larguraDeReferencia - ESPACO_GRADE * (n + 1)) / n / larguraDeReferencia) * 100)

export function sizesDaGrade(densidade) {
  const d = densidade || DENSIDADES.find((x) => x.id === 'padrao')
  // ≥1600: o miolo vai até 1552 px (a beirada fica fora dele)
  const xl = Math.ceil((LARGURA_MAXIMA_GRADE - ESPACO_GRADE * (d.colunasXl - 1)) / d.colunasXl)
  return [
    `(max-width: 560px) ${vwPorColuna(d.colunasMovel, 560)}vw`,
    `(max-width: 899px) ${vwPorColuna(d.colunasTablet, 899)}vw`,
    `(max-width: 1199px) ${vwPorColuna(d.colunas, 1199)}vw`,
    `(max-width: 1599px) ${vwPorColuna(d.colunasLargo, 1599)}vw`,
    `${xl}px`,
  ].join(', ')
}

/*
 * A linha de baixo das faixas ("2014 · Filme"), montada com o que está ligado. As faixas que
 * têm texto próprio (o personagem no "Com a voz de…", o serviço nos grátis) não usam isto.
 */
export function infoDoTitulo(midia, aparencia) {
  const partes = []
  if (midia?.ano && mostraNoCartao(aparencia, 'ano')) partes.push(String(midia.ano))
  if (mostraNoCartao(aparencia, 'tipo')) partes.push(midia?.tipo === 'serie' ? 'Série' : 'Filme')
  return partes.join(' · ')
}

export const densidadeAplicada = (aparencia) =>
  DENSIDADES.find((d) => d.id === aparencia?.densidade) || DENSIDADES.find((d) => d.id === 'padrao')

/*
 * "Passar sozinho": as Sugestões trocam de título a cada poucos segundos. Ligado por padrão
 * (é como o app sempre foi), e desligar é uma escolha de conforto — não entra em plano nenhum.
 * Valor estranho ou ausente = ligado, como no resto da aparência.
 */
export const passaSozinho = (aparencia) =>
  (typeof aparencia?.passarSozinho === 'boolean' ? aparencia.passarSozinho : true)

/* "Esconder spoilers" (utils/spoiler.js): ligado por padrão; valor estranho ou ausente = ligado */
export const escondeSpoilers = (aparencia) =>
  (typeof aparencia?.semSpoiler === 'boolean' ? aparencia.semSpoiler : true)

/* de quanto em quanto tempo cada formato troca de título (o banner é mais lento: tem mais
   para ler em cada troca). Um só lugar: os dois componentes e a nota do ajuste leem daqui. */
export const INTERVALO_SUGESTOES = { cartoes: 6000, banner: 7000 }
export const intervaloDasSugestoes = (aparencia) =>
  INTERVALO_SUGESTOES[sugestoesAplicadas(aparencia)]

/*
 * A regra do relógio, pura para dar para testar sem navegador. Tudo tem de ser verdade:
 * a chave ligada, o sistema sem pedir menos movimento, mais de um título, nada carregando e
 * nenhum motivo de pausa ativo (mouse, foco, dedo, aba, fora da tela, arrasto).
 * Quem cuida dos motivos e do timer é composables/usePassarSozinho.js.
 */
export function devePassarSozinho({ ligado, menosMovimento, total, carregando, pausas }) {
  return Boolean(ligado) && !menosMovimento && total > 1 && !carregando && !pausas
}

export const FORMATOS_CARTAO = [
  { id: 'poster', nome: 'Pôster', descricao: 'A arte vertical do título (2:3).' },
  { id: 'cena', nome: 'Cena', descricao: 'Um quadro do filme ou da série (16:9). Sem cena, mostra o pôster.' },
]

/*
 * O formato de uma tela com grade, escolhido nela mesma (o Pôster | Cena ao lado do Ordenar,
 * components/SeletorFormato.vue): 'biblioteca' (Perfil → Filmes / Séries) e 'lista' (as listas e
 * o Quero ver). Fica nas preferências da conta, aparencia.formatos; sem escolha, vale o de cima.
 */
const formatoValido = (f) => f === 'poster' || f === 'cena'
export function formatoDaTela(aparencia, tela) {
  const escolhido = aparencia?.formatos?.[tela]
  if (formatoValido(escolhido)) return escolhido
  return aparencia?.cartao === 'cena' ? 'cena' : 'poster'
}
export function comFormatoDaTela(aparencia, tela, formato) {
  if (!formatoValido(formato)) return aparencia
  return { ...(aparencia || {}), formatos: { ...(aparencia?.formatos || {}), [tela]: formato } }
}

/* As abas da barra. A do Perfil não entra: ela é a saída para os ajustes e fica sempre lá. */
export const ABAS_BARRA = [
  { id: 'inicio', para: '/', rotulo: 'Início', icone: 'inicio' },
  { id: 'busca', para: '/busca', rotulo: 'Buscar', icone: 'busca' },
  { id: 'descobrir', para: '/novidades', rotulo: 'Novidades', icone: 'descobrir' }, // o id fica (é o que está salvo nas preferências)
  { id: 'o-que-ver', para: '/o-que-ver', rotulo: 'O que ver', icone: 'lampada' },
  // nov/2026: Dubladores no lugar de Listas (que foi para o menu da foto e a lateral do Perfil)
  { id: 'dubladores', para: '/dubladores', rotulo: 'Dubladores', icone: 'microfone' },
]
/* aba que trocou de lugar: o que está salvo nas preferências passa para a substituta, na mesma posição */
const ABAS_TROCADAS = { listas: 'dubladores' }
const abaAtual = (id) => ABAS_TROCADAS[id] || id

export const MINIMO_DE_ABAS = 2

/*
 * Aba nova (que a pessoa ainda não conhecia quando montou a barra) entra no fim — senão quem já
 * mexeu na barra nunca a veria. `abasVistas` guarda as que existiam na última mudança; quem montou
 * a barra antes de ele existir conhecia estas:
 */
const ABAS_ANTES_DE_VISTAS = ['inicio', 'busca', 'descobrir', 'listas']
const comVistas = (aparencia) => ({ ...aparencia, abasVistas: ABAS_BARRA.map((a) => a.id) })

export const APARENCIA_PADRAO = {
  cartao: 'poster',
  cartaoMostra: { ...CARTAO_MOSTRA_PADRAO },
  densidade: 'padrao',
  sugestoes: 'banner',
  passarSozinho: true,
  nomeTitulo: 'logo',
  destaque: 'dourado',
  temas: true, // os temas do momento (Natal, Halloween, Oscar: utils/temas.js)
  temasAnimados: true, // a decoração que se mexe nos temas (abóboras, neve, confete)
  abertura: 'inicio',
  abas: ABAS_BARRA.map((a) => a.id),
  semSpoiler: true, // o escudo de spoiler nos episódios que você não viu (utils/spoiler.js)
  tamanhoTexto: 'normal',
}

/*
 * Tamanho do texto (acessibilidade): a raiz do documento em %, e todo texto do app em rem cresce
 * junto; o espaço e as imagens ficam como estão. Em %, soma com o tamanho de letra do navegador.
 * O mesmo mapa está no script do index.html (aplica antes do app abrir, sem o texto "pular").
 */
export const TAMANHOS_TEXTO = [
  { id: 'normal', nome: 'Normal', descricao: 'O tamanho de sempre.', escala: 1 },
  { id: 'grande', nome: 'Grande', descricao: 'Um pouco maior, para ler sem esforço.', escala: 1.125 },
  { id: 'maior', nome: 'Maior', descricao: 'O maior: para quem prefere letra grande.', escala: 1.25 },
]
export const tamanhoDoTexto = (aparencia) => TAMANHOS_TEXTO.find((t) => t.id === aparencia?.tamanhoTexto) || TAMANHOS_TEXTO[0]
export function aplicarTamanhoTexto(id, raiz = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!raiz) return
  const t = tamanhoDoTexto({ tamanhoTexto: id })
  raiz.style.fontSize = t.escala === 1 ? '' : `${t.escala * 100}%`
}

const destaquePorId = (id) => DESTAQUES.find((d) => d.id === id) || DESTAQUES[0]

/*
 * ids válidos, sem repetição, na ordem escolhida; aba nova entra no fim; nunca volta vazio.
 * `plano` sem direito a reorganizar a barra recebe a barra padrão — mas o que a pessoa
 * escolheu continua GUARDADO e volta sozinho se ela assinar (ver utils/planos.js).
 */
export function abasEscolhidas(aparencia, plano = null) {
  if (plano && !pode(plano, 'abas')) return ABAS_BARRA.map((a) => ({ ...a }))
  const validas = ABAS_BARRA.map((a) => a.id)
  const vistas = (aparencia?.abasVistas || ABAS_ANTES_DE_VISTAS).map(abaAtual)
  const escolhidas = (aparencia?.abas || []).map(abaAtual)
    .filter((id, i, lista) => validas.includes(id) && lista.indexOf(id) === i)
  const novas = escolhidas.length ? validas.filter((id) => !vistas.includes(id) && !escolhidas.includes(id)) : []
  const lista = escolhidas.length >= MINIMO_DE_ABAS ? [...escolhidas, ...novas] : APARENCIA_PADRAO.abas
  return lista.map((id) => ABAS_BARRA.find((a) => a.id === id))
}

/*
 * A aba de abertura que VALE: só pode ser uma das que estão na barra, e sem plano para
 * escolher é a primeira delas. A tela de ajuste e o roteador leem daqui, para não acontecer
 * de o ajuste mostrar "Listas" e o app abrir na Início.
 */
export function aberturaAplicada(aparencia, plano = null) {
  const abas = abasEscolhidas(aparencia, plano)
  if (plano && !pode(plano, 'abertura')) return abas[0]
  return abas.find((a) => a.id === abaAtual(aparencia?.abertura)) || abas[0]
}

export const rotaDeAbertura = (aparencia, plano = null) => aberturaAplicada(aparencia, plano).para

/* liga/desliga uma aba (sem deixar cair abaixo do mínimo) → nova aparência */
export function alternarAbaBarra(aparencia, id, ligada) {
  const atuais = abasEscolhidas(aparencia).map((a) => a.id)
  if (ligada && atuais.includes(id)) return aparencia
  if (!ligada && (!atuais.includes(id) || atuais.length <= MINIMO_DE_ABAS)) return aparencia
  const abas = ligada
    ? ABAS_BARRA.map((a) => a.id).filter((x) => atuais.includes(x) || x === id)
    : atuais.filter((x) => x !== id)
  return comVistas({ ...aparencia, abas, abertura: abas.includes(aparencia?.abertura) ? aparencia.abertura : abas[0] })
}

/* sobe (-1) ou desce (+1) uma aba na barra → nova aparência */
export function moverAbaBarra(aparencia, id, passo) {
  const abas = abasEscolhidas(aparencia).map((a) => a.id)
  const i = abas.indexOf(id)
  const j = i + passo
  if (i < 0 || j < 0 || j >= abas.length) return aparencia
  ;[abas[i], abas[j]] = [abas[j], abas[i]]
  return comVistas({ ...aparencia, abas })
}

/* escreve a cor escolhida nas variáveis do <html> (o id de DESTAQUES, ou a cor pronta de um tema) */
export function aplicarDestaque(id, raiz = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!raiz) return
  const cor = id && typeof id === 'object' ? id : destaquePorId(id)
  raiz.style.setProperty('--gold-h', `${cor.h}`)
  raiz.style.setProperty('--gold-s', `${cor.s}%`)
  raiz.style.setProperty('--gold-l', `${cor.l}%`)
  raiz.style.setProperty('--gold-rgb', cor.rgb)
  raiz.style.setProperty('--sobre-destaque', cor.sobre)
}

export const corDoDestaque = (id) => `rgb(${destaquePorId(id).rgb})`

/*
 * O que o app APLICA de verdade, já respeitando o plano. A escolha da pessoa nunca é apagada:
 * estas funções só devolvem o padrão enquanto o plano não libera, e a escolha volta a valer
 * assim que ele liberar.
 */
export function destaqueAplicado(aparencia, plano = null) {
  const escolhido = aparencia?.destaque || APARENCIA_PADRAO.destaque
  if (escolhido === APARENCIA_PADRAO.destaque) return escolhido
  return !plano || pode(plano, 'cores') ? escolhido : APARENCIA_PADRAO.destaque
}

/* os dois formatos são de todos (o banner deixou de ser do Pro quando virou o padrão) */
export function sugestoesAplicadas(aparencia) {
  return aparencia?.sugestoes === 'cartoes' ? 'cartoes' : 'banner'
}
