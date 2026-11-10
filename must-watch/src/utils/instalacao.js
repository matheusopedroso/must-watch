/*
 * Instalar o app. Quando o banner "Instale o Must Watch" aparece (components/BannerInstalar.vue)
 * e o passo a passo de cada navegador (passosParaInstalar, usado também em /instalar). Antes a
 * instalação ficava escondida em Perfil → App; agora ela vem até a pessoa, mas sem insistir:
 * "Agora não" guarda o dia e o banner só volta depois de DIAS_DISPENSADO dias.
 * Testes em tests/instalacao.test.mjs.
 */
export const DIAS_DISPENSADO = 30
const DIA_MS = 24 * 60 * 60 * 1000

/*
 * Só pede para instalar quem já mostrou interesse: voltou outro dia (2ª visita) ou já andou pelo
 * app nesta visita (3+ telas). Quem chegou agora por um link vê a tela que veio ver, sem o aviso
 * cobrindo a ficha e os botões.
 *   visitas: quantas vezes abriu o app (uma por sessão do navegador) · telas: quantas abriu agora
 */
export const VISITAS_PARA_PEDIR = 2
export const TELAS_PARA_PEDIR = 3
export const pessoaEngajada = ({ visitas = 0, telas = 0 } = {}) =>
  (Number(visitas) || 0) >= VISITAS_PARA_PEDIR || (Number(telas) || 0) >= TELAS_PARA_PEDIR

/*
 * engajada: pessoaEngajada (sem ela, nunca)
 * modo: o da store (prompt | app | ios | menu | null — null = já instalado)
 * celular: toque/tela pequena. No computador, só com o botão de instalar do navegador
 *          ('prompt'): "abra o menu e procure Instalar" no PC é ruído.
 */
export function deveMostrarBanner({ modo = null, celular = false, dispensadoEm = 0, engajada = true, agora = Date.now() } = {}) {
  if (!modo || !engajada) return false
  if (modo !== 'prompt' && !celular) return false
  const quando = Number(dispensadoEm) || 0
  return !quando || agora - quando >= DIAS_DISPENSADO * DIA_MS
}

/*
 * O passo a passo de instalar para o navegador de quem abriu (utils/navegador.js → lerNavegador).
 * → { passos: [{ icone, texto }], acoes: ['chrome' | 'copiar'], nota }
 *   texto: **assim** vira negrito (components/app/PassosInstalar.vue)
 *   acoes: 'chrome' = botão que abre no Chrome (Android, dentro de outro app);
 *          'copiar' = copiar o link para colar no navegador certo
 */
const passo = (icone, texto) => ({ icone, texto })

const PASSOS_ANDROID = {
  chrome: [
    passo('mais-vertical', 'Toque em **⋮**, no canto de cima.'),
    passo('adicionar-tela', 'Toque em **Instalar app** ou **Adicionar à tela inicial**.'),
    passo('visto', 'Confirme em **Instalar**.'),
  ],
  samsung: [
    passo('menu', 'Toque em **≡**, na barra de baixo.'),
    passo('adicionar-tela', 'Toque em **Adicionar página a** e escolha **Tela inicial**.'),
    passo('visto', 'Confirme em **Adicionar**.'),
  ],
  firefox: [
    passo('mais-vertical', 'Toque em **⋮**, no canto da tela.'),
    passo('adicionar-tela', 'Toque em **Instalar** ou **Adicionar à tela inicial**.'),
    passo('visto', 'Confirme em **Adicionar**.'),
  ],
  opera: [
    passo('mais-vertical', 'Toque em **⋮**, no canto de cima.'),
    passo('adicionar-tela', 'Toque em **Tela inicial** ou **Adicionar à tela inicial**.'),
    passo('visto', 'Confirme em **Adicionar**.'),
  ],
  edge: [
    passo('menu', 'Toque em **≡**, na barra de baixo.'),
    passo('adicionar-tela', 'Toque em **Adicionar ao telefone**.'),
    passo('visto', 'Confirme em **Instalar**.'),
  ],
}

const PASSOS_IOS_OUTROS = [
  passo('compartilhar', 'Toque em **Compartilhar** (o quadrado com a seta), perto da barra de endereço.'),
  passo('adicionar-tela', 'Toque em **Adicionar à Tela de Início**. Se não aparecer, toque em **Mais** e procure na lista.'),
  passo('visto', 'Confirme em **Adicionar**.'),
]

function passosNoSafari(versao) {
  // iOS 26: o Compartilhar foi para dentro do "⋯"; antes, ficava solto na barra de baixo
  const inicio = versao >= 26
    ? [passo('mais-horizontal', 'Toque em **⋯**, ao lado da barra de endereço.'), passo('compartilhar', 'Toque em **Compartilhar**.')]
    : versao
      ? [passo('compartilhar', 'Toque em **Compartilhar** (o quadrado com a seta), na barra de baixo.')]
      : [passo('compartilhar', 'Toque em **Compartilhar** (o quadrado com a seta). No iOS 26, ele fica dentro do **⋯**.')]
  return [
    ...inicio,
    passo('adicionar-tela', 'Role a lista e toque em **Adicionar à Tela de Início**.'),
    passo('visto', 'Deixe **Abrir como App Web** ligado, se aparecer, e toque em **Adicionar**.'),
  ]
}

export function passosParaInstalar({ sistema = 'outro', navegador = 'outro', app = null, versaoSafari = 0 } = {}) {
  const certo = sistema === 'ios' ? 'Safari' : 'Chrome'
  if (app) {
    const onde = app.nome ? `do ${app.nome}` : 'do app'
    return {
      passos: [
        passo(sistema === 'ios' ? 'mais-horizontal' : 'mais-vertical', `Toque em **${sistema === 'ios' ? '⋯' : '⋮'}**, no canto da tela ${onde}.`),
        passo('externo', `Escolha **Abrir no navegador** (ou **Abrir no ${certo}**).`),
        passo('adicionar-tela', 'Lá, o Must Watch mostra o passo a passo para instalar.'),
      ],
      acoes: sistema === 'android' ? ['chrome', 'copiar'] : ['copiar'],
      nota: `O navegador ${onde} não instala apps. Não achou a opção? Copie o link e cole no ${certo}.`,
    }
  }
  if (sistema === 'ios') {
    if (navegador === 'safari') return { passos: passosNoSafari(versaoSafari), acoes: [], nota: '' }
    if (navegador === 'outro') {
      return { passos: [passo('externo', 'Abra este link no **Safari**.')], acoes: ['copiar'], nota: '' }
    }
    return { passos: PASSOS_IOS_OUTROS, acoes: ['copiar'], nota: 'Não achou? Copie o link e abra no Safari.' }
  }
  if (sistema === 'android') {
    const passos = PASSOS_ANDROID[navegador]
    if (passos) return { passos, acoes: [], nota: navegador === 'chrome' ? '' : 'Não achou? Abra no Chrome, que é onde funciona melhor.' }
    return { passos: [passo('externo', 'Abra este link no **Chrome**.')], acoes: ['chrome', 'copiar'], nota: '' }
  }
  if (navegador === 'safari') {
    return { passos: [passo('tela', 'No menu **Arquivo**, escolha **Adicionar ao Dock**.')], acoes: [], nota: '' }
  }
  if (navegador === 'chrome' || navegador === 'edge') {
    return {
      passos: [
        passo('tela', 'Clique no ícone de **instalar**, no fim da barra de endereço.'),
        passo('mais-vertical', 'Não aparece? Abra o menu **⋮** e procure **Instalar Must Watch** (no Chrome, fica em **Transmitir, salvar e compartilhar**).'),
      ],
      acoes: [],
      nota: '',
    }
  }
  return { passos: [passo('externo', 'Abra este link no **Chrome** ou no **Edge** para instalar.')], acoes: ['copiar'], nota: '' }
}

/* /instalar → "Outro aparelho?": os guias que dá para ver de qualquer lugar (ex.: lendo no PC) */
export const GUIAS_APARELHO = [
  { id: 'iphone', rotulo: 'iPhone', info: { sistema: 'ios', navegador: 'safari', app: null, versaoSafari: 0 } },
  { id: 'android', rotulo: 'Android', info: { sistema: 'android', navegador: 'chrome', app: null } },
  { id: 'samsung', rotulo: 'Samsung Internet', info: { sistema: 'android', navegador: 'samsung', app: null } },
  { id: 'computador', rotulo: 'Computador', info: { sistema: 'outro', navegador: 'chrome', app: null } },
]
