/*
 * Divulgação → Contatos → "Escrever mensagem": modelos por situação, preenchidos com o que o app
 * sabe do contato (nome, personagens dele no app, link da página aberta, convite). Só as regras;
 * a tela é components/admin/divulgacao/GeradorMensagem.vue. Testes em tests/contatos-divulgacao.test.mjs.
 *
 * Cada modelo: { id, rotulo, tipos, etapa?, convite?, links?, texto(v) } — `etapa` é para onde o
 * contato vai ao "copiar e marcar"; `convite` diz que o texto pede um código de convite; `links`, os
 * endereços que o texto leva (para mandar numa mensagem à parte).
 *
 * Link à parte (mensagemEmPartes): no Instagram, link no meio da mensagem muitas vezes não abre
 * (pedido de mensagem ainda não aceito). Com `separarLinks`, o texto avisa que o link vem logo
 * abaixo e os endereços saem sozinhos, para mandar depois.
 */
import { EMAIL_CONTATO, origemPublica } from '@/utils/dominio'
import { linkDoConvite } from '@/utils/listaEspera'
import { linkDoContato } from '@/utils/contatosDivulgacao'
import { ordenarPorDestaque, personagemDeDestaque } from '@/utils/personagem'
import { numero } from '@/utils/numeros'

export const MAX_DESTAQUES = 3

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || ''
const juntar = (itens) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`)
const linhas = (...partes) => partes.filter(Boolean).join('\n\n')

/* ─── a carreira no app (dubladores/{id}.obras) ─── */

/*
 * Uma entrada por obra (o 1º personagem de verdade dela), com o personagem limpo ("(voice)",
 * "Additional Voices", "Self" saem: utils/personagem.js) e os mais reconhecidos primeiro; no
 * empate, os mais novos.
 */
export function personagensDaCarreira(obras = []) {
  const vistas = new Set()
  return ordenarPorDestaque([...obras]
    .map((o) => ({ ...o, personagem: personagemDeDestaque(o?.personagem) }))
    .filter((o) => o?.chave && o.personagem && o.titulo)
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    .filter((o) => (vistas.has(o.chave) ? false : vistas.add(o.chave)))
    .map((o) => ({ chave: String(o.chave), personagem: o.personagem, titulo: String(o.titulo), ano: String(o.ano || '').slice(0, 4) })))
}

/* os que já vêm marcados: personagens diferentes (Lula Molusco na série e no filme conta 1 vez) */
export function destaquesIniciais(carreira = [], max = 2) {
  const nomes = new Set()
  const chaves = []
  for (const o of carreira) {
    const nome = o.personagem.toLocaleLowerCase('pt-BR')
    if (nomes.has(nome)) continue
    nomes.add(nome)
    chaves.push(o.chave)
    if (chaves.length === max) break
  }
  return chaves
}

/* "Penelope em Bridgerton e Young-Hee em Round 6" */
export const textoDosDestaques = (escolhidos = []) => juntar(escolhidos.map((o) => `${o.personagem} em ${o.titulo}`))

/*
 * ─── as variáveis que os modelos usam ───
 * estudio: { obras, vozes } do estúdio ligado (a lista de estúdios que o app guarda por 1 dia)
 */
export function variaveisDoContato(c = {}, { carreira = [], destaques = [], convite = '', origem = origemPublica(), estudio = null } = {}) {
  const pagina = linkDoContato(c, origem)
  const volta = c.pessoaId ? `/ator/${encodeURIComponent(c.pessoaId)}` : c.estudioId ? `/estudio/${encodeURIComponent(c.estudioId)}` : ''
  const contagem = (n) => (Number(n) > 0 ? numero(n) : '')
  return {
    // estúdio: o nome inteiro ("Delart"); gente: o primeiro nome
    nome: c.tipo === 'estudio' ? String(c.nome || '').trim() : primeiroNome(c.nome),
    titulos: contagem(estudio?.obras),
    vozes: contagem(estudio?.vozes),
    total: carreira.length,
    destaques: textoDosDestaques(destaques),
    papeis: String(c.papeis || '').trim(),
    pagina,
    convite: convite ? linkDoConvite(convite, { volta, origem }) : '',
    codigo: convite || '',
  }
}

/* "seus trabalhos de dublagem: 34 títulos, com Penelope em Bridgerton e Young-Hee em Round 6" */
function trabalhos(v) {
  const qtd = v.total > 1 ? `${v.total} títulos` : ''
  if (qtd && v.destaques) return `${qtd}, com ${v.destaques}`
  return qtd || v.destaques || ''
}

/* "523 títulos dublados e 310 vozes que passaram pelo estúdio" */
function numerosDoEstudio(v) {
  const partes = [v.titulos && `${v.titulos} títulos dublados`, v.vozes && `${v.vozes} vozes que passaram pelo estúdio`].filter(Boolean)
  return juntar(partes)
}

/*
 * O link no texto, ou — com o link à parte — a frase que avisa que ele vem logo abaixo.
 *   comLink(v, 'pagina', (url) => `A página abre sem cadastro: ${url}`, 'Te mando o link logo abaixo 👇')
 */
const comLink = (v, campo, frase, aviso = '') => (v[campo] ? frase(v[campo]) : v.separado && v.tinha?.[campo] ? aviso : '')

/* ─── os modelos ─── */
export const MODELOS = [
  {
    id: 'creditos', rotulo: 'Corrigir créditos', tipos: ['dublador'], etapa: 'enviada', links: ['pagina'],
    texto: (v) => linhas(
      `Oi, ${v.nome}! Tudo bem? Sou muito fã do seu trabalho 🙂`,
      `Estou criando o Must Watch, um app para quem ama a dublagem brasileira, e montei uma página com os seus trabalhos por lá${trabalhos(v) ? `: ${trabalhos(v)}` : ''}.`,
      'O app ainda está em desenvolvimento e os dados vão entrando aos poucos, a partir da Dublagem Wiki e de fichas de dublagem, então pode ter algo faltando ou errado. Se notar algum personagem que não é seu, ou algum que ficou de fora, me conta que eu corrijo na hora.',
      comLink(v, 'pagina', (url) => `A página abre sem cadastro: ${url}`, 'Vou te mandar o link da página logo abaixo, ela abre sem cadastro 👇'),
      `Se preferir, é só escrever para ${EMAIL_CONTATO}.`,
      'Um abraço!',
    ),
  },
  {
    id: 'estudio', rotulo: 'Página do estúdio', tipos: ['estudio'], etapa: 'enviada', links: ['pagina'],
    texto: (v) => linhas(
      `Oi, pessoal da ${v.nome}! Tudo bem?`,
      `Estou criando o Must Watch, um app para quem ama a dublagem brasileira, e a ${v.nome} ganhou uma página por lá${numerosDoEstudio(v) ? `: ${numerosDoEstudio(v)}` : ''}.`,
      'O app ainda está em desenvolvimento e os dados vão entrando aos poucos, a partir da Dublagem Wiki e de fichas de dublagem, então pode ter coisa faltando ou errada. Se quiserem, completo com o logo, a descrição e o site de vocês, e corrijo o que precisar.',
      comLink(v, 'pagina', (url) => `A página abre sem cadastro: ${url}`, 'Vou mandar o link da página logo abaixo, ela abre sem cadastro 👇'),
      'E se gostarem, preparo uma imagem do estúdio para vocês postarem.',
      `Se for melhor por e-mail: ${EMAIL_CONTATO}`,
      'Um abraço!',
    ),
  },
  {
    id: 'pauta', rotulo: 'Pauta com dados', tipos: ['canal', 'podcast', 'outro'], etapa: 'enviada',
    // tom de conversa, não de proposta: quem recebe é uma pessoa que gosta de dublagem
    texto: (v) => linhas(
      `Oi, ${v.nome}! Tudo bem? Sou fã do seu conteúdo sobre dublagem${v.papeis ? ` (${v.papeis})` : ''}, e foi assim que cheguei até aqui 🙂`,
      'Estou criando o Must Watch, um app para quem ama a dublagem brasileira: dá para ver quem dublou cada personagem, as redublagens e as vozes que mais aparecem nos filmes e séries.',
      'Ele ainda está em desenvolvimento, e os dados vão entrando aos poucos, título por título. Mesmo assim, já aparecem umas curiosidades bem legais, como os títulos com mais dublagens diferentes ou o mesmo personagem com vozes diferentes em cada versão.',
      'Pensei que isso poderia render umas pautas bacanas para você. Se tiver interesse, eu adoraria montar uma lista com as fontes, sem compromisso nenhum e sem precisar citar o app.',
      `Se preferir conversar por e-mail: ${EMAIL_CONTATO}`,
      'Um abraço!',
    ),
  },
  {
    id: 'followup', rotulo: 'Follow-up', tipos: ['dublador', 'estudio', 'canal', 'podcast', 'outro'], etapa: 'followup', links: ['pagina'],
    texto: (v) => linhas(
      `Oi, ${v.nome}! Passando de novo só para saber se você viu a mensagem.`,
      comLink(v, 'pagina', (url) => `Se tiver qualquer coisa errada na sua página, eu corrijo em minutos: ${url}`, 'Se tiver qualquer coisa errada na sua página, eu corrijo em minutos. Mando o link de novo aqui embaixo 👇')
        || 'Se fizer sentido para vocês, mando o material ainda esta semana.',
      'Prometo não insistir mais 🙂',
    ),
  },
  {
    id: 'convite', rotulo: 'Convite para o beta', tipos: ['dublador', 'estudio', 'canal', 'podcast', 'outro'], etapa: 'respondeu', convite: true, links: ['convite', 'pagina'],
    texto: (v) => linhas(
      `Que bom que você gostou, ${v.nome}!`,
      `O Must Watch ainda está em beta fechado, só com convite. Separei um para você, vale por 30 dias${v.separado && v.tinha?.convite ? ': o link vai na próxima mensagem 👇' : ':'}`,
      v.separado && v.tinha?.convite ? '' : v.convite || '[gere o convite]',
      'Lá dentro você vê as dublagens de cada título, segue as vozes que gosta e recebe aviso quando elas dublam algo novo.',
      comLink(v, 'pagina', (url) => `E se quiser mostrar a sua página para quem te acompanha, o link abre para qualquer pessoa: ${url}`, 'E se quiser mostrar a sua página para quem te acompanha, mando o link dela também, ele abre para qualquer pessoa.'),
    ),
  },
  {
    id: 'corrigido', rotulo: 'Correção feita', tipos: ['dublador', 'estudio'], etapa: 'respondeu', links: ['pagina'],
    texto: (v) => linhas(
      `Prontinho, ${v.nome}! Já corrigi a sua página. Muito obrigado por avisar, isso ajuda demais a deixar os créditos certos.`,
      comLink(v, 'pagina', (url) => url, 'O link vai logo abaixo 👇'),
      'Se lembrar de mais algum personagem, é só me mandar.',
    ),
  },
]

export const modelosDoTipo = (tipo = 'dublador') => MODELOS.filter((m) => m.tipos.includes(tipo || 'dublador'))
export const modeloPorId = (id) => MODELOS.find((m) => m.id === id) || null

/* o modelo sugerido pela etapa: quem ainda não recebeu nada → primeiro contato; quem recebeu → follow-up; quem respondeu → convite */
export function modeloSugerido(c = {}) {
  const lista = modelosDoTipo(c.tipo)
  const porEtapa = { abordar: lista[0]?.id, enviada: 'followup', followup: 'convite', respondeu: 'convite', entrou: 'corrigido' }
  const id = porEtapa[c.status] || lista[0]?.id
  return lista.find((m) => m.id === id)?.id || lista[0]?.id
}

export const escreverMensagem = (modeloId, variaveis) => modeloPorId(modeloId)?.texto(variaveis) || ''

/*
 * A mensagem e, com `separarLinks`, os links para mandar depois (cada um sozinho, que o Instagram
 * deixa tocar). → { texto, links: [{ id: 'convite' | 'pagina', rotulo, url }] }
 */
const ROTULO_LINK = { convite: 'Link do convite', pagina: 'Link da página' }
export function mensagemEmPartes(modeloId, variaveis, { separarLinks = false } = {}) {
  const modelo = modeloPorId(modeloId)
  if (!modelo) return { texto: '', links: [] }
  const links = separarLinks ? (modelo.links || []).filter((c) => variaveis[c]).map((c) => ({ id: c, rotulo: ROTULO_LINK[c], url: variaveis[c] })) : []
  if (!links.length) return { texto: modelo.texto(variaveis), links: [] }
  const sem = { ...variaveis, separado: true, tinha: Object.fromEntries(links.map((l) => [l.id, true])) }
  for (const l of links) sem[l.id] = ''
  return { texto: modelo.texto(sem), links }
}

/* link à parte já ligado: quem se fala pelo Instagram (link no meio da mensagem muitas vezes não abre) */
export const separarLinksPorPadrao = (c = {}) => /instagram/i.test(String(c.redes?.[0]?.rede || ''))
