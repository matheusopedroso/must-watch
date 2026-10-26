/*
 * Primeiro acesso (/boas-vindas, views/BoasVindasView.vue): quem acabou de entrar com um código
 * de convite passa por poucos passos que deixam o app com a cara dela logo no primeiro uso.
 *   conta       só para quem entrou sem Google (visitante): salvar o acesso na conta
 *   foco        organizar, dublagem ou os dois (utils/foco.js): ordena os passos seguintes
 *   streamings  onde assiste (o "onde assistir" e o filtro da Início)
 *   historico   trazer o que já viu (Trakt, Letterboxd)
 *   vozes       seguir dubladores (das obras que viu + os destaques da semana)
 *
 * O estado fica no aparelho (localStorage), com o passo em que parou: o retorno do Trakt e do
 * login do Google recarregam a página, e a pessoa volta para o mesmo passo.
 *   { estado: 'pendente' | 'feito', passo, volta }
 * Tudo puro (o armazenamento é injetável): tests/boas-vindas.test.mjs.
 */
import { plural } from '@/utils/midia'
import { passosDoFoco } from '@/utils/foco'

export const CHAVE_BOAS_VINDAS = 'mustwatch:boas-vindas'
// a pergunta de streamings da Início (composables/usePerguntaStreamings.js): quem passou
// pelas boas-vindas já respondeu
export const CHAVE_PERGUNTOU_STREAMINGS = 'mustwatch:perguntou-streamings'

export const PASSOS_BOAS_VINDAS = {
  conta: {
    titulo: 'Guarde seu acesso',
    texto: 'Você entrou com o código, como visitante: o que marcar fica só neste aparelho. Com o Google, o acesso e tudo o que você marcar seguem com você em qualquer aparelho.',
  },
  foco: {
    titulo: 'O que te trouxe ao Must Watch?',
    texto: 'Escolha o que mais te interessa e o app coloca isso em primeiro lugar na Início e nos títulos.',
  },
  streamings: {
    titulo: 'Onde você assiste?',
    texto: 'Marque os serviços que assina: eles aparecem primeiro em "onde assistir" e as sugestões da Início podem ficar só neles.',
  },
  historico: {
    titulo: 'Traga o que você já viu',
    texto: 'Com o histórico, o app sabe o que sugerir, mostra quem dublou o que você viu e monta a sua retrospectiva.',
  },
  vozes: {
    titulo: 'Vozes para seguir',
    texto: 'Siga dubladores e receba um aviso quando entrar título novo com a voz deles.',
  },
}

/* os passos de quem está entrando: o da conta só para quem ainda não tem Google; depois do foco,
   a ordem segue o que a pessoa escolheu */
export const passosDoPrimeiroAcesso = ({ google = false, foco } = {}) =>
  [...(google ? [] : ['conta']), 'foco', ...passosDoFoco(foco)]

/* o passo a mostrar: o salvo, se ainda existe (a conta some ao entrar com o Google), ou o 1º */
export const passoValido = (passos, salvo) => (passos.includes(salvo) ? salvo : passos[0])

/* o seguinte, ou null no último (= terminar) */
export function proximoPasso(passos, atual) {
  const i = passos.indexOf(atual)
  return i >= 0 && i < passos.length - 1 ? passos[i + 1] : null
}

/* só volta para dentro do app (o mesmo cuidado do /entrar) */
export function voltaSegura(volta) {
  const v = typeof volta === 'string' ? volta : ''
  return v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/boas-vindas') ? v : '/'
}

/* ── estado no aparelho ── */
const armazenamentoPadrao = () => (typeof localStorage === 'undefined' ? null : localStorage)

export function lerBoasVindas(armazenamento = armazenamentoPadrao()) {
  try {
    const salvo = JSON.parse(armazenamento?.getItem(CHAVE_BOAS_VINDAS) || 'null')
    return salvo && (salvo.estado === 'pendente' || salvo.estado === 'feito') ? salvo : null
  } catch {
    return null
  }
}
export const boasVindasPendentes = (armazenamento) => lerBoasVindas(armazenamento)?.estado === 'pendente'

export function gravarBoasVindas(dados, armazenamento = armazenamentoPadrao()) {
  try {
    armazenamento?.setItem(CHAVE_BOAS_VINDAS, JSON.stringify({ ...lerBoasVindas(armazenamento), ...dados }))
  } catch { /* sem armazenamento: as boas-vindas só não lembram o passo */ }
}

/* convite resgatado agora: as boas-vindas ficam marcadas (uma vez por aparelho) */
export function iniciarBoasVindas(volta, armazenamento = armazenamentoPadrao()) {
  if (lerBoasVindas(armazenamento)) return false
  gravarBoasVindas({ estado: 'pendente', passo: null, volta: voltaSegura(volta) }, armazenamento)
  return true
}

/* o código não valeu: desfaz a marca que iniciarBoasVindas acabou de pôr */
export function cancelarBoasVindas(armazenamento = armazenamentoPadrao()) {
  const salvo = lerBoasVindas(armazenamento)
  if (salvo?.estado !== 'pendente' || salvo.passo) return
  try { armazenamento?.removeItem(CHAVE_BOAS_VINDAS) } catch { /* sem armazenamento */ }
}

/* terminou ou pulou: não pergunta mais nada (nem os streamings, na Início) */
export function concluirBoasVindas(armazenamento = armazenamentoPadrao()) {
  gravarBoasVindas({ estado: 'feito', passo: null, em: Date.now() }, armazenamento)
  try { armazenamento?.setItem(CHAVE_PERGUNTOU_STREAMINGS, String(Date.now())) } catch { /* sem armazenamento */ }
}

/*
 * O Trakt devolve a pessoa para /ajustes?trakt=connected (functions/index.js). Sem ?aba, o
 * Perfil abre na lista e o cartão do Trakt (que conclui a conexão) nem aparece: leva para a
 * aba Conectar — ou de volta às boas-vindas, se ela conectou de lá. null = segue como está.
 */
export function retornoDoTrakt(query = {}, pendentes = false) {
  if (typeof query.trakt !== 'string' || query.aba) return null
  const extra = { trakt: query.trakt, ...(typeof query.motivo === 'string' ? { motivo: query.motivo } : {}) }
  return pendentes
    ? { name: 'boas-vindas', query: extra, replace: true }
    : { name: 'ajustes', query: { aba: 'conectar', ...extra }, replace: true }
}

/*
 * As vozes sugeridas: primeiro quem dublou o que a pessoa já viu (mais títulos primeiro), depois
 * os destaques da semana (indices/dublagemDestaques), sem repetir. Quem ela já segue continua
 * na lista (o botão vira "Seguindo"): sumir ao tocar confundiria.
 *   doHistorico: [{ id, total, pessoa: { nome, foto } }]   (topVozes + a lista de dubladores)
 *   destaques:   [{ id, nome, foto, total }]
 * → [{ id, nome, foto, motivo }]
 */
export function vozesParaSeguir({ doHistorico = [], destaques = [], limite = 8, maxHistorico = 6 } = {}) {
  const vistos = new Set()
  const lista = []
  const incluir = (id, nome, foto, motivo) => {
    const chave = String(id ?? '')
    if (!chave || !String(nome || '').trim() || vistos.has(chave)) return
    vistos.add(chave)
    lista.push({ id: chave, nome: String(nome).trim(), foto: foto || null, motivo })
  }
  for (const v of doHistorico.slice(0, maxHistorico)) {
    incluir(v?.id, v?.pessoa?.nome, v?.pessoa?.foto, `Em ${plural(v.total, 'título que você viu', 'títulos que você viu')}`)
  }
  for (const d of destaques) {
    incluir(d?.id, d?.nome, d?.foto, Number(d?.total) > 0 ? `Destaque da semana · ${plural(Number(d.total), 'título', 'títulos')} no app` : 'Destaque da semana')
  }
  return lista.slice(0, limite)
}
