/*
 * Planos do Must Watch.
 *
 * ─── Duas camadas ─────────────────────────────────────────────────────────────
 * 1. O PADRÃO, aqui no código (RECURSOS e LIMITES). É o que vale quando não há mais nada,
 *    e é a rede de segurança: documento ausente, corrompido ou com chave que não existe
 *    mais cai aqui em vez de deixar o app sem gate nenhum — ou com tudo bloqueado.
 * 2. A MATRIZ, num documento do Firestore (indices/planos), montada em
 *    Perfil → Administração → Planos. Ela só MOVE o que já existe: liga e desliga recurso
 *    por plano e troca os números dos limites. Recurso novo continua exigindo código, porque
 *    alguém precisa chamar `pode('x')` em algum lugar — a tela lê a lista daqui, então nunca
 *    mostra nada que não exista.
 *
 * A matriz entra uma vez, na abertura (aplicarMatriz), e fica num módulo em vez de ser
 * passada de parâmetro em parâmetro: senão `pode()` precisaria do documento em cada um dos
 * lugares que perguntam, e esquecer um deles seria um buraco no gate.
 *
 * ─── De onde vem o plano da pessoa ────────────────────────────────────────────
 * De uma custom claim do Firebase Auth (`plano`), como `admin` e `testador`. Só o Admin SDK
 * escreve; o cliente lê o token e nunca se promove. Plano guardado em configuracoes/ não
 * serviria: aquele documento a própria pessoa escreve (ver firestore.rules).
 *
 * ─── Onde o bloqueio acontece ─────────────────────────────────────────────────
 * CUSTOMIZAÇÃO (cor, banner, abas, abertura, agenda) — só na interface. As preferências vivem
 * num documento que a pessoa pode escrever pelo SDK; quem abrir o devtools troca a cor sem
 * pagar, e tudo bem — o prejuízo é zero.
 * CUSTO DE VERDADE (frequência do Trakt, amanhã a IA) — na Cloud Function, lendo a claim e a
 * mesma matriz (functions/planos.js). Aí a conta chega, e cliente não é lugar de confiar.
 *
 * ─── A trava fica na LEITURA, não na gravação ─────────────────────────────────
 * Quem perde o plano continua com a escolha GUARDADA; o app é que lê o padrão enquanto o
 * plano não permite. Assinar devolve tudo na hora, e cancelar (ou mover um recurso de plano)
 * não apaga configuração de ninguém.
 *
 * Testes em tests/planos.test.mjs.
 */
/*
 * `letra` e `cor` (rgb, para as transparências) são a identidade do plano, a mesma em todo o app:
 * o hexágono com a letra (components/HexagonoPlano.vue — no selo dos recursos, na tela de Planos
 * e ao lado do nome no Perfil) e os cartões da tela de Planos. Cores fixas de propósito: o
 * dourado do app muda com a cor de destaque que a pessoa escolhe, e o plano é sempre o mesmo.
 */
export const PLANOS = [
  { id: 'gratis', nome: 'Grátis', nivel: 0, letra: 'G', cor: '244, 237, 224' },
  { id: 'pro', nome: 'Pro', nivel: 1, letra: 'P', cor: '233, 182, 73' },
  { id: 'cinefilo', nome: 'Cinéfilo', nivel: 2, letra: 'C', cor: '170, 128, 232' },
]

export const PLANO_PADRAO = 'gratis'
export const IDS_DOS_PLANOS = PLANOS.map((p) => p.id)

/*
 * Os recursos que existem. `nome` é o que a interface mostra no selo e na tela de admin,
 * então escreva pensando em quem vai ler. `chamada` é a frase do modal que aparece quando
 * alguém toca no recurso sem ter o plano (components/app/ModalPlanoPago.vue).
 * `minimo` é só o PADRÃO — a matriz pode mudar.
 */
export const RECURSOS = {
  cores: { nome: 'Cores de destaque', minimo: 'pro', chamada: 'Escolha a cor de destaque do app.' },
  abas: { nome: 'Abas da barra', minimo: 'pro', chamada: 'Escolha as abas da barra de navegação.' },
  abertura: { nome: 'Tela de abertura', minimo: 'pro', chamada: 'Escolha a tela que abre primeiro.' },
  agenda: { nome: 'Agenda da semana', minimo: 'pro', chamada: 'Veja os episódios da semana num calendário.' },
  ordenarPorNota: { nome: 'Ordenar listas por nota', minimo: 'pro', chamada: 'Ordene suas listas pela nota de cada título.' },
  bannerLista: { nome: 'Banner da lista', minimo: 'pro', chamada: 'Escolha a arte que aparece no topo da lista.' },
  bannerPerfil: { nome: 'Banner do perfil', minimo: 'pro', chamada: 'Escolha a arte que aparece no topo do seu perfil.' },
  notasImdbEpisodios: { nome: 'Notas do IMDb por episódio', minimo: 'pro', chamada: 'Veja a nota do IMDb de cada episódio da série.' },
  palavrasChave: { nome: 'Descobrir por palavra-chave', minimo: 'pro', chamada: 'Descubra títulos parecidos por palavra-chave.' },
  conectarApps: { nome: 'Catálogos no Stremio e no Nuvio', minimo: 'pro', chamada: 'Veja o seu Quero ver, o Continuar assistindo e as suas listas dentro do Stremio e do Nuvio.' },
  bannerTitulo: { nome: 'Banner dos filmes e séries', minimo: 'cinefilo', chamada: 'Escolha a cena que aparece no topo de cada filme e série.' },
  ia: { nome: 'Indicação por IA', minimo: 'cinefilo', chamada: 'Receba indicações feitas sob medida para você.' },
}

/* os limites numéricos. `null` = sem limite. */
export const LIMITES = {
  gratis: { listas: 3, titulosOcultos: 10, traktMinutos: 60, dubladores: 5 },
  pro: { listas: 30, titulosOcultos: 200, traktMinutos: 15, dubladores: 50 },
  cinefilo: { listas: null, titulosOcultos: null, traktMinutos: 5, dubladores: null },
}

/*
 * O que cada limite aceita — a tela de admin usa para o rótulo e para não deixar passar
 * absurdo. `publico` é o rótulo da tela de Planos quando o nome técnico ficaria estranho ao
 * lado do valor ("Minutos entre sincronizações" seguido de "A cada 15 minutos").
 */
export const CHAVES_DE_LIMITE = {
  listas: { nome: 'Listas criadas', minimo: 1, maximo: 1000, aceitaSemLimite: true },
  titulosOcultos: { nome: 'Títulos escondidos', minimo: 1, maximo: 1000, aceitaSemLimite: true },
  traktMinutos: { nome: 'Minutos entre sincronizações do Trakt', publico: 'Sincronizar com o Trakt', minimo: 1, maximo: 1440, aceitaSemLimite: false },
  dubladores: { nome: 'Dubladores seguidos', minimo: 1, maximo: 1000, aceitaSemLimite: true },
}

const porId = (id) => PLANOS.find((p) => p.id === id) || PLANOS[0]
export const nivelDe = (plano) => porId(plano).nivel
export const nomeDoPlano = (plano) => porId(plano).nome
export const planoValido = (plano) => IDS_DOS_PLANOS.includes(plano)
/* o que o selo mostra: { nome, letra, cor }; `null` (recurso desligado em todos) → um traço cinza */
export function identidadeDoPlano(plano) {
  if (!plano) return { nome: 'Indisponível', letra: '–', cor: '120, 114, 106' }
  const p = porId(plano)
  return { nome: p.nome, letra: p.letra, cor: p.cor }
}

/* ─── a matriz ────────────────────────────────────────────────────────────── */

/* o padrão em forma de matriz: cada recurso ligado do `minimo` para cima */
export function matrizPadrao() {
  const recursos = {}
  for (const [id, r] of Object.entries(RECURSOS)) {
    recursos[id] = Object.fromEntries(PLANOS.map((p) => [p.id, p.nivel >= nivelDe(r.minimo)]))
  }
  const limites = Object.fromEntries(PLANOS.map((p) => [p.id, { ...LIMITES[p.id] }]))
  return { recursos, limites }
}

/*
 * Peneira tudo o que vem do Firestore. Chave desconhecida é descartada, valor estranho cai no
 * padrão daquele campo. É isto que impede um documento ruim de bagunçar o app: no pior caso,
 * volta tudo ao padrão do código.
 */
export function normalizarMatriz(bruta) {
  const padrao = matrizPadrao()
  if (!bruta || typeof bruta !== 'object') return padrao

  const recursos = {}
  for (const id of Object.keys(RECURSOS)) {
    const linha = bruta.recursos?.[id]
    recursos[id] = Object.fromEntries(PLANOS.map((p) => [
      p.id,
      typeof linha?.[p.id] === 'boolean' ? linha[p.id] : padrao.recursos[id][p.id],
    ]))
  }

  const limites = {}
  for (const p of PLANOS) {
    const linha = bruta.limites?.[p.id]
    limites[p.id] = {}
    for (const [chave, regra] of Object.entries(CHAVES_DE_LIMITE)) {
      const valor = linha?.[chave]
      if (valor === null && regra.aceitaSemLimite) limites[p.id][chave] = null
      else if (Number.isInteger(valor) && valor >= regra.minimo && valor <= regra.maximo) limites[p.id][chave] = valor
      else limites[p.id][chave] = padrao.limites[p.id][chave]
    }
  }
  return { recursos, limites }
}

let matriz = matrizPadrao()

/* chamado uma vez na abertura, com o que veio do Firestore (ou nada) */
export function aplicarMatriz(bruta) {
  matriz = normalizarMatriz(bruta)
  return matriz
}
export const matrizAtual = () => matriz
export const reporMatrizPadrao = () => { matriz = matrizPadrao() }

/* a matriz é igual ao padrão do código? (a tela de admin mostra isso) */
export function ehMatrizPadrao(m = matriz) {
  return JSON.stringify(normalizarMatriz(m)) === JSON.stringify(matrizPadrao())
}

/* ─── as perguntas que o app faz ──────────────────────────────────────────── */

export function planoDaConta(usuario) {
  if (usuario?.admin) return 'cinefilo'
  return planoValido(usuario?.plano) ? usuario.plano : PLANO_PADRAO
}

export function pode(plano, recurso) {
  if (!(recurso in RECURSOS)) return true // recurso fora da tabela é livre
  return matriz.recursos[recurso]?.[porId(plano).id] === true
}

/*
 * O plano mais barato que libera isto — é o que o selo mostra. `null` quando o recurso está
 * desligado em todos os planos (vira um interruptor geral: ninguém tem).
 */
export function planoQueLibera(recurso) {
  const linha = matriz.recursos[recurso]
  if (!linha) return PLANO_PADRAO
  return PLANOS.find((p) => linha[p.id] === true)?.id || null
}

export function limiteDe(plano, chave) {
  const linha = matriz.limites[porId(plano).id] || {}
  return chave in linha ? linha[chave] : null
}

/* já bateu no teto? (`null` = sem limite, então nunca bate) */
export function atingiuLimite(plano, chave, quantidade) {
  const teto = limiteDe(plano, chave)
  return teto !== null && Number(quantidade) >= teto
}

/* ─── a tela de Planos (/planos) ──────────────────────────────────────────── */

/*
 * Onde um número MENOR é melhor. É só o Trakt: "a cada 5 minutos" ganha de "a cada 1 hora",
 * enquanto em listas e títulos escondidos quem manda é o maior (e `null` = sem limite).
 */
const MENOR_E_MELHOR = new Set(['traktMinutos'])

/* o limite em português, do jeito que vai na tela */
export function textoDoLimite(chave, valor) {
  if (valor === null) return 'Sem limite'
  if (chave === 'traktMinutos') {
    if (valor % 60 === 0) return valor === 60 ? 'A cada hora' : `A cada ${valor / 60} horas`
    return `A cada ${valor} minutos`
  }
  if (chave === 'listas') return valor === 1 ? '1 lista' : `${valor} listas`
  if (chave === 'titulosOcultos') return valor === 1 ? '1 título' : `${valor} títulos`
  if (chave === 'dubladores') return valor === 1 ? '1 dublador' : `${valor} dubladores`
  return String(valor)
}

function melhorDoQue(chave, valor, antes) {
  if (antes === undefined || valor === antes) return false
  if (MENOR_E_MELHOR.has(chave)) return Number(valor) < Number(antes)
  if (valor === null) return true // sem limite ganha de qualquer número
  if (antes === null) return false
  return Number(valor) > Number(antes)
}

/*
 * A tela de Planos em forma de dados, lida da MATRIZ QUE ESTÁ VALENDO — não de uma lista
 * escrita à mão na tela. Mover um recurso de plano em Administração → Planos muda a página
 * de Planos junto, e nenhum plano fica anunciando o que não entrega.
 *
 * `novo`/`melhorou` marcam o que o plano acrescenta em relação ao de baixo, que é como as
 * pessoas leem uma tabela de planos ("tudo do Pro, mais…"). São calculados, não escritos:
 * a matriz é livre, então um plano caro pode até ter menos — e aí nada fica marcado.
 */
export function comparativoDePlanos(m = matriz) {
  const ordenados = [...PLANOS].sort((a, b) => a.nivel - b.nivel)
  return ordenados.map((p, i) => {
    const anterior = ordenados[i - 1] || null
    return {
      id: p.id,
      nome: p.nome,
      nivel: p.nivel,
      herdaDe: anterior?.nome || null,
      recursos: Object.entries(RECURSOS).map(([id, r]) => ({
        id,
        nome: r.nome,
        incluso: m.recursos[id]?.[p.id] === true,
        novo: m.recursos[id]?.[p.id] === true && Boolean(anterior) && m.recursos[id]?.[anterior.id] !== true,
      })),
      limites: Object.entries(CHAVES_DE_LIMITE).map(([chave, regra]) => {
        const valor = (m.limites[p.id] || {})[chave] ?? null
        return {
          chave,
          nome: regra.publico || regra.nome,
          valor,
          texto: textoDoLimite(chave, valor),
          melhorou: anterior ? melhorDoQue(chave, valor, (m.limites[anterior.id] || {})[chave] ?? null) : false,
        }
      }),
    }
  })
}

/*
 * Planos que têm MENOS que um plano mais barato — a tela de admin avisa, porque é quase
 * sempre engano (ninguém paga para perder coisa). Não é proibido: a matriz é livre.
 */
export function incoerencias(m = matriz) {
  const achados = []
  for (const [id, linha] of Object.entries(m.recursos || {})) {
    for (const plano of PLANOS) {
      const abaixo = PLANOS.filter((p) => p.nivel < plano.nivel)
      if (!linha[plano.id] && abaixo.some((p) => linha[p.id])) {
        achados.push({ recurso: id, plano: plano.id })
      }
    }
  }
  return achados
}

/* o aviso de quem tentou seguir mais dubladores do que o plano deixa */
export const avisoLimiteDubladores = (plano) =>
  `O plano ${nomeDoPlano(plano)} segue até ${textoDoLimite('dubladores', limiteDe(plano, 'dubladores'))}. Deixe de seguir alguém (Perfil → Vozes que você segue) ou mude de plano.`
