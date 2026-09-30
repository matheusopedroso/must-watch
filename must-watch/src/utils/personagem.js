/*
 * O TMDB entrega o personagem sempre no idioma original (o parâmetro de idioma
 * não traduz esse campo). Nomes próprios ficam como estão ("White Rabbit");
 * traduzimos só o que é genérico e se repete muito:
 *   anotações  "(voice)" -> "(voz)", "(uncredited)" -> "(não creditado)"
 *   papéis     "Self" -> "Si mesmo", "Host" -> "Apresentador", "Audience Member" -> "Membro da plateia"
 * Vale para cada parte de "A / B" e "Self - Host".
 */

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

// papéis genéricos: o trecho inteiro precisa ser igual (sem diferenciar maiúsculas)
const PAPEIS = {
  self: 'Si mesmo',
  himself: 'Ele mesmo',
  herself: 'Ela mesma',
  themselves: 'Eles mesmos',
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
  // "A / B" e "Self - Host": traduz cada parte
  return s
    .split(' / ')
    .map((parte) => parte.split(/\s+[-–—]\s+/).map(traduzirTrecho).join(' - '))
    .join(' / ')
}
