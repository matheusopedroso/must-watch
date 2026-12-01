/*
 * O TMDB entrega o personagem sempre no idioma original (o parâmetro de idioma
 * não traduz esse campo). Nomes próprios ficam como estão ("White Rabbit");
 * traduzimos só o que é genérico e se repete muito:
 *   anotações  "(voice)" -> "(voz)", "(uncredited)" -> "(não creditado)"
 *   papéis     "Host" -> "Apresentador", "Audience Member" -> "Membro da plateia"
 * Vale para cada parte de "A / B" e "Self - Host".
 * "Self", "Himself", "Herself" (e "Si mesmo", "Ele mesmo"… já traduzidos e gravados) SAEM: é gente
 * de verdade (reality, documentário, talk show), não personagem — "Self - Host" vira "Apresentador",
 * e só "Self" vira '' (quem mostra usa o nome da pessoa: "voz de Rick Harrison").
 */
import { semAcentoMinusculo } from './texto.js' // relativo: o vite.config.js carrega esta cadeia sem o atalho @/

// entre parênteses (sem diferenciar maiúsculas)
const ANOTACOES = [
  [/\(singing voice\)/gi, '(voz cantada)'],
  [/\(speaking voice\)/gi, '(voz falada)'],
  [/\(voice\)/gi, '(voz)'],
  [/\(uncredited\)/gi, '(não creditado)'],
  [/\(archive footage\)|\(archival footage\)/gi, '(imagens de arquivo)'],
  [/\(archive sound\)/gi, '(áudio de arquivo)'],
  [/\(credit only\)/gi, '(só nos créditos)'],
  [/\(cameo\)/gi, '(participação especial)'],
  [/\(scenes deleted\)/gi, '(cenas cortadas)'],
  [/\(rumored\)/gi, '(não confirmado)'],
  [/\(as ([^)]+)\)/gi, '(como $1)'],
]

// a pessoa como ela mesma (em inglês, como vem do TMDB, ou já traduzido e gravado)
const SI_MESMO = /^(self|himself|herself|themselves|si mesm[oa]|ele mesmo|ela mesma|eles mesmos|elas mesmas)$/i
const ehSiMesmo = (trecho) => SI_MESMO.test(String(trecho).replace(/\s*\(.*\)\s*$/, '').trim())

// papéis genéricos: o trecho inteiro precisa ser igual (sem diferenciar maiúsculas)
const PAPEIS = {
  host: 'Apresentador',
  'co-host': 'Coapresentador',
  presenter: 'Apresentador',
  narrator: 'Narrador',
  guest: 'Convidado',
  'special guest': 'Convidado especial',
  'musical guest': 'Convidado musical',
  'guest host': 'Apresentador convidado',
  judge: 'Jurado',
  contestant: 'Participante',
  interviewee: 'Entrevistado',
  interviewer: 'Entrevistador',
  'audience member': 'Membro da plateia',
  'additional voices': 'Vozes adicionais',
  'various characters': 'Vários personagens',
  various: 'Vários',
  'voice over': 'Narração',
  'narrator / host': 'Narrador / Apresentador',
}

function traduzirTrecho(trecho) {
  const limpo = trecho.trim()
  // separa a anotação do fim ("Narrator (voice)") para comparar só o papel
  const m = limpo.match(/^(.*?)(\s*\(.*\))?$/)
  const papel = m?.[1]?.trim() || ''
  const resto = m?.[2] || ''
  const traduzido = PAPEIS[papel.toLowerCase()]
  return traduzido ? `${traduzido}${resto}` : limpo
}

export function personagemPtBr(texto) {
  if (!texto) return texto ?? null
  let s = String(texto)
  for (const [padrao, troca] of ANOTACOES) s = s.replace(padrao, troca)
  // "A / B" e "Self - Host": traduz cada parte; "Self" sai (sobrando nada, '')
  return s
    .split(' / ')
    .map((parte) => parte.split(/\s+[-–—]\s+/).filter((t) => t.trim() && !ehSiMesmo(t)).map(traduzirTrecho).join(' - '))
    .filter(Boolean)
    .join(' / ')
}

/*
 * O papel de quem tem vários na série (créditos agregados do TMDB: um papel por episódio, roles[]):
 * o que aparece em MAIS episódios; no empate, o mais curto — o cadastro malfeito costuma ser o
 * comprido ("Self - Motion Pictures, The Internet, Matthew's Longtime Friend" × "Self - Matthew's
 * Friend", em "Aquele Sobre Matthew Perry", 12/2026). Antes era sempre o primeiro.
 *   roles: [{ character, episode_count }] → o texto do personagem (cru, como veio) ou null
 */
export function papelPrincipal(roles = []) {
  const validos = (Array.isArray(roles) ? roles : []).filter((r) => String(r?.character || '').trim())
  if (!validos.length) return null
  return validos.reduce((melhor, r) => {
    const n = Number(r.episode_count) || 0
    const m = Number(melhor.episode_count) || 0
    if (n !== m) return n > m ? r : melhor
    return String(r.character).trim().length < String(melhor.character).trim().length ? r : melhor
  }).character
}

/*
 * O personagem para DESTACAR (cartões, mensagens, prévia do link): o TMDB e a Wiki trazem o papel
 * como veio do crédito ("Mario Hugo / Old Icey / Additional Voices (voice)", "Self", "Chorus").
 * Aqui sai só o que identifica alguém: sem anotações entre parênteses, sem "vozes adicionais",
 * "si mesmo", "coro"…, com no máximo 2 nomes ("Mario Hugo / Old Icey") e o genérico traduzido.
 * Papel só de figuração → '' (fica de fora). O servidor (prévia do link) usa esta mesma regra,
 * empacotada por utils/paraServidor.js.
 */
const semAcento = (t) => semAcentoMinusculo(t).trim()
// figuração / crédito técnico: não identifica personagem
const FIGURACAO = [
  /^(self|himself|herself|themselves|si mesmo|ele mesmo|ela mesma|eles mesmos|elas mesmas)$/,
  /\b(voices?|vozes|voz)\b/, // "Additional Voices", "Rejected Rocky Voice", "Vozes adicionais"
  /^(additional|adicionais?|outras?|outros?|others?|misc\.?|miscellaneous|various|varios|varias)\b/,
  /^(chorus|choir|coro|ensemble|crowd|multidao|extras?|figurantes?|background|uncredited|nao creditado)$/,
  /^(various|varios) (characters|personagens)$/,
]
// papel de verdade, mas genérico (vai para o fim da fila)
const GENERICO = /^(narrator|narrador|narradora|host|co-host|apresentador|apresentadora|coapresentador|presenter|guest|convidad[oa]|judge|jurad[oa]|announcer|locutor|locutora|interviewer|entrevistador|entrevistadora)$/
export const MAX_NOMES_DO_PERSONAGEM = 2

export function analisarPersonagem(texto) {
  const partes = String(texto || '')
    .replace(/\([^)]*(\)|$)/g, ' ').replace(/\[[^\]]*(\]|$)/g, ' ')
    .split(/\s*\/\s*/)
    .map((p) => p.replace(/^(self|himself|herself|themselves)\s+[-–—]\s+/i, '').replace(/\s+/g, ' ').trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim())
    .filter(Boolean)
  const uteis = partes.filter((p) => !FIGURACAO.some((r) => r.test(semAcento(p))))
  return {
    nome: uteis.slice(0, MAX_NOMES_DO_PERSONAGEM).join(' / '),
    nomes: uteis.length,
    cortados: partes.length - uteis.length,
    generico: uteis.length > 0 && uteis.every((p) => GENERICO.test(semAcento(p))),
  }
}

export function personagemDeDestaque(texto) {
  const { nome } = analisarPersonagem(texto)
  return nome ? personagemPtBr(nome) : ''
}

/*
 * Peso para ordenar (sem leitura a mais): o personagem que volta em várias obras da voz (Lula
 * Molusco na série e nos filmes) é quem o público reconhece; um nome só vale mais que "A / B / C";
 * crédito que vinha com "vozes adicionais" junto e papel genérico (Narrador) ficam por último.
 */
export function pesoDoPersonagem(texto, vezes = 1) {
  const a = analisarPersonagem(texto)
  if (!a.nome) return -1
  return (a.generico ? 0 : 10) + Math.min(Math.max(vezes, 1), 5) * 2 - (a.nomes > 1 ? 2 : 0) - (a.cortados ? 3 : 0)
}

/* a lista na ordem de destaque (estável: no empate fica a ordem que veio, ex.: os mais novos primeiro) */
export function ordenarPorDestaque(lista = [], { personagem = (o) => o.personagem, obra = (o) => o.chave } = {}) {
  const obrasDoNome = new Map()
  for (const o of lista) {
    const nome = semAcento(analisarPersonagem(personagem(o)).nome)
    if (!nome) continue
    if (!obrasDoNome.has(nome)) obrasDoNome.set(nome, new Set())
    obrasDoNome.get(nome).add(String(obra(o) ?? ''))
  }
  const peso = (o) => pesoDoPersonagem(personagem(o), obrasDoNome.get(semAcento(analisarPersonagem(personagem(o)).nome))?.size || 1)
  return lista.map((o, i) => ({ o, i, p: peso(o) })).sort((a, b) => b.p - a.p || a.i - b.i).map((x) => x.o)
}
