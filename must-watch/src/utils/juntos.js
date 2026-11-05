/*
 * "Vamos ver juntos?": você manda um link; a outra pessoa (sem conta) diz quais streamings tem e
 * marca o que topa ver do seu "Quero ver"; o app mostra o que os dois querem e onde dá para ver.
 * A tela: views/JuntosView.vue. O banco: services/firebase/juntos.js (juntos/{id}). O aviso para
 * você quando a pessoa responde: functions/juntos.js. Aqui, as regras (puras, testadas).
 *
 * juntos/{id}:
 *   { dono, nomeDono, criadoEm, expiraEm, streamingsDono: [id TMDB],
 *     opcoes: [{ chave, tipo, id, titulo, poster, ano }],
 *     resposta: null | { nome, streamings: [id], topa: [chave], em } }
 * As mesmas regras estão no firestore.rules (tamanhos e prazos).
 */

import { PROVEDORES_TMDB } from '@/utils/saindoDoStreaming'

export const MAX_OPCOES = 24
export const MAX_STREAMINGS = 30
export const MAX_NOME = 40
export const VALIDADE = 7 * 86400000 // o link vale 7 dias

/* as opções: o seu "Quero ver" na ordem dele (o último guardado primeiro), até MAX_OPCOES, só com pôster */
export function montarOpcoes(queroVer, max = MAX_OPCOES) {
  return (queroVer || [])
    .filter((i) => i?.chave && i.id && (i.tipo === 'filme' || i.tipo === 'serie') && i.poster)
    .slice(0, max)
    .map((i) => ({
      chave: String(i.chave),
      tipo: i.tipo,
      id: Number(i.id),
      titulo: String(i.titulo || '').slice(0, 120),
      poster: String(i.poster),
      ano: i.ano ? String(i.ano).slice(0, 4) : '',
    }))
}

/*
 * Os streamings que quem recebeu o link pode marcar: os grandes do Brasil (a lista do TMDB vem
 * cheia de serviço que quase ninguém tem). Cada um vale pelos ids dele no TMDB (o app, o plano com
 * anúncios, o canal dentro de outro app: utils/saindoDoStreaming.js). O Pluto TV fica de fora:
 * grátis, aparece sozinho no "onde ver".
 */
export const SERVICOS_PARA_MARCAR = ['netflix', 'prime', 'disney', 'hbo', 'globoplay', 'apple', 'paramount', 'crunchyroll', 'mubi']
  .map((chave) => ({ chave, ids: PROVEDORES_TMDB[chave] }))

/* os ids do TMDB dos serviços marcados (as chaves de SERVICOS_PARA_MARCAR) */
export const idsDosServicos = (chaves) => SERVICOS_PARA_MARCAR.filter((s) => chaves.includes(s.chave)).flatMap((s) => s.ids)

/* o primeiro nome (o link mostra "Matheus quer ver algo com você") */
export const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0]?.slice(0, MAX_NOME) || ''

/* a resposta limpa, nos limites das regras; só chaves que estão nas opções */
export function limparResposta({ nome = '', streamings = [], topa = [] } = {}, opcoes = [], agora = Date.now()) {
  const validas = new Set(opcoes.map((o) => o.chave))
  return {
    nome: String(nome || '').trim().slice(0, MAX_NOME),
    streamings: [...new Set(streamings.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_STREAMINGS),
    topa: [...new Set(topa.filter((c) => validas.has(c)))].slice(0, MAX_OPCOES),
    em: agora,
  }
}

export const expirou = (juntos, agora = Date.now()) => !juntos || Number(juntos.expiraEm || 0) <= agora

/* o que os dois querem: as opções que a pessoa topou (as opções já são o seu "Quero ver") */
export const combinados = (juntos) => {
  const topa = new Set(juntos?.resposta?.topa || [])
  return (juntos?.opcoes || []).filter((o) => topa.has(o.chave))
}

/* o serviço de um id do TMDB: o app e o plano com anúncios são o mesmo serviço (utils/saindoDoStreaming.js) */
const SERVICO_DO_ID = new Map(Object.entries(PROVEDORES_TMDB).flatMap(([chave, ids]) => ids.map((id) => [id, chave])))
const servicoDe = (id) => SERVICO_DO_ID.get(Number(id)) || `id:${id}`

/*
 * Onde ver um título juntos: os serviços de assinatura (ou grátis) dele que um de vocês tem — um
 * por serviço (o "com anúncios" não aparece de novo ao lado do normal).
 *   provedores: { assinatura: [{ id, nome, logo }], gratis, anuncios } (services/tmdb/detalhes.js)
 * → { servicos: [{ id, nome, logo, quem: 'os-dois' | 'dono' | 'convidado' | 'gratis' }], melhor }
 * melhor: 0 os dois têm · 1 um de vocês · 2 grátis · 3 em nenhum dos seus
 */
export function ondeVerJuntos(provedores, streamingsDono = [], streamingsConvidado = []) {
  const dono = new Set(streamingsDono.map(servicoDe))
  const convidado = new Set(streamingsConvidado.map(servicoDe))
  const vistos = new Set()
  const servicos = []
  for (const p of provedores?.assinatura || []) {
    const s = servicoDe(p.id)
    if (vistos.has(s)) continue
    const temDono = dono.has(s)
    const temConvidado = convidado.has(s)
    if (!temDono && !temConvidado) continue
    vistos.add(s)
    servicos.push({ ...p, quem: temDono && temConvidado ? 'os-dois' : temDono ? 'dono' : 'convidado' })
  }
  for (const p of [...(provedores?.gratis || []), ...(provedores?.anuncios || [])]) {
    const s = servicoDe(p.id)
    if (vistos.has(s)) continue
    vistos.add(s)
    servicos.push({ ...p, quem: 'gratis' })
  }
  const ordem = { 'os-dois': 0, dono: 1, convidado: 1, gratis: 2 }
  servicos.sort((a, b) => ordem[a.quem] - ordem[b.quem])
  return { servicos, melhor: servicos.length ? ordem[servicos[0].quem] : 3 }
}

/* a frase de cada serviço, do ponto de vista de quem olha (eu = dono ou convidado) */
export function quemTem(quem, { souDono, nomeDono, nomeConvidado }) {
  if (quem === 'os-dois') return 'vocês dois têm'
  if (quem === 'gratis') return 'grátis'
  const dele = quem === 'dono' ? !souDono : souDono
  if (!dele) return 'você tem'
  return `${(quem === 'dono' ? nomeDono : nomeConvidado) || 'a outra pessoa'} tem`
}
