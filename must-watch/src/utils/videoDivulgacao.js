/*
 * Vídeos de divulgação (Admin → Divulgação → Vídeos): vídeo vertical 1080×1920 para TikTok, Reels e
 * Shorts, montado com o que o app já tem. Aqui só as regras (testáveis sem canvas): o roteiro, as
 * cenas com o tempo de cada uma, a legenda sugerida e o formato do arquivo. O desenho e a gravação
 * ficam em services/videoDivulgacao.js; a tela, em components/admin/divulgacao/GeradorVideo.vue.
 *
 * Roteiros (o conteúdo muda a cada vídeo; o formato se repete, o que ajuda a manter a constância):
 *   voz      "Esses personagens têm a mesma voz no Brasil" → um personagem por vez (pôster, nome,
 *            obra) → "Todos com a voz de" + foto e nome da voz → chamada final
 *   versoes  "{titulo} tem {n} dublagens brasileiras" → uma dublagem por vez (estúdio, ano,
 *            personagem → voz) → "Com qual você cresceu?" → chamada final
 * Sem áudio de propósito: a música entra no próprio TikTok (os sons em alta ajudam o alcance).
 * Testes em tests/video-divulgacao.test.mjs.
 */
import { DOMINIO } from '@/utils/dominio'
import { CORES, preencher } from '@/utils/cartaoDivulgacao'

export const TAMANHO_VIDEO = { largura: 1080, altura: 1920 }
export const QUADROS_POR_SEGUNDO = 30
export const MAX_PERSONAGENS_VIDEO = 6

export const ROTEIROS = [
  {
    id: 'voz',
    rotulo: 'Uma voz, vários personagens',
    gancho: 'Esses personagens têm a mesma voz no Brasil',
    revelacao: 'Todos com a voz de',
    pergunta: '',
    chamada: 'Descubra quem dubla o que você assiste',
  },
  {
    id: 'versoes',
    rotulo: 'As dublagens de um título',
    gancho: '{titulo} tem {n} dublagens brasileiras',
    revelacao: '',
    pergunta: 'Com qual você cresceu?',
    chamada: 'Compare as dublagens no Must Watch',
  },
]
export const roteiroPorId = (id) => ROTEIROS.find((r) => r.id === id) || ROTEIROS[0]

/* os textos que dá para editar em cada roteiro (o que não se aplica fica de fora) */
export const CAMPOS_DO_ROTEIRO = {
  voz: [
    { id: 'gancho', rotulo: 'Gancho (a primeira tela)', max: 70 },
    { id: 'revelacao', rotulo: 'Antes do nome da voz', max: 40 },
    { id: 'chamada', rotulo: 'Chamada final', max: 60 },
  ],
  versoes: [
    { id: 'gancho', rotulo: 'Gancho (a primeira tela)', max: 70 },
    { id: 'pergunta', rotulo: 'Pergunta (puxa comentário)', max: 50 },
    { id: 'chamada', rotulo: 'Chamada final', max: 60 },
  ],
}

/* quanto dura cada parte (s). As cenas se cruzam em TRANSICAO: uma sai enquanto a outra entra */
export const DURACAO = {
  gancho: 3.2,
  personagem: 2.2,
  revelacao: 3.6,
  versao: 3.4,
  pergunta: 2.8,
  final: 4,
}
export const TRANSICAO = 0.4

/* ─── a animação (funções puras: o mesmo t dá sempre o mesmo quadro) ─── */
export const limitar = (x) => Math.max(0, Math.min(1, x))
// sai rápido e chega devagar (ease-out cúbico)
export const suave = (x) => 1 - (1 - limitar(x)) ** 3
// 0 antes de a, 1 depois de b, linear no meio
export const faixa = (t, a, b) => (b > a ? limitar((t - a) / (b - a)) : Number(t >= b))
/* a presença de uma cena: entra em [inicio, inicio+d], sai em [fim-d, fim] */
export const presenca = (t, inicio, fim, d = TRANSICAO) =>
  Math.min(suave(faixa(t, inicio, inicio + d)), 1 - suave(faixa(t, fim - d, fim)))
/* o texto "digitado": quantas letras aparecem */
export const letrasVisiveis = (texto, p) => String(texto || '').slice(0, Math.round(String(texto || '').length * limitar(p)))

/*
 * As cenas em sequência: [{ tipo, inicio, fim, ...o que a cena mostra }]. A próxima começa
 * TRANSICAO antes de a anterior acabar (a troca fica cruzada, sem tela vazia).
 */
function emSequencia(partes) {
  const cenas = []
  let t = 0
  for (const { duracao, ...resto } of partes) {
    const inicio = cenas.length ? t - TRANSICAO : 0
    const fim = inicio + duracao
    cenas.push({ ...resto, inicio: Math.round(inicio * 100) / 100, fim: Math.round(fim * 100) / 100 })
    t = fim
  }
  return cenas
}

/* os personagens da voz que entram no vídeo (com pôster), sem repetir o mesmo papel */
export function personagensDoVideo(obras = [], max = MAX_PERSONAGENS_VIDEO) {
  const vistos = new Set()
  return obras
    .filter((o) => o?.poster && String(o.personagem || '').trim())
    .filter((o) => {
      const chave = `${String(o.personagem).trim().toLocaleLowerCase('pt-BR')}|${o.titulo || ''}`
      return vistos.has(chave) ? false : vistos.add(chave)
    })
    .slice(0, max)
    .map((o) => ({ personagem: String(o.personagem).trim(), titulo: String(o.titulo || '').trim(), poster: o.poster }))
}

/*
 * A graça da redublagem: o personagem que mudou de voz. Cada linha ganha `mudou` quando uma versão
 * anterior tinha outra voz para o mesmo personagem (o vídeo pinta essa voz na cor).
 */
export function marcarVozesNovas(versoes = []) {
  const antes = new Map() // personagem → vozes que já teve
  return versoes.map((v) => {
    const linhas = (v.linhas || []).map((l) => {
      const p = String(l.personagem || '').trim().toLocaleLowerCase('pt-BR')
      const voz = String(l.dublador || '').trim().toLocaleLowerCase('pt-BR')
      const ja = antes.get(p)
      return { ...l, mudou: Boolean(ja?.size && !ja.has(voz)) }
    })
    for (const l of v.linhas || []) {
      const p = String(l.personagem || '').trim().toLocaleLowerCase('pt-BR')
      if (!antes.has(p)) antes.set(p, new Set())
      antes.get(p).add(String(l.dublador || '').trim().toLocaleLowerCase('pt-BR'))
    }
    return { ...v, linhas }
  })
}

/*
 * Tudo o que o desenho precisa, ou null se faltar com o que montar:
 *   { roteiro, cor, duracao, cenas, textos, voz?, obra?, posteres, dominio }
 * voz:  { nome, foto, obras: [{ personagem, titulo, poster }] }  (o que Escolher voz emite)
 * obra: { titulo, ano, poster, versoes: [{ estudio, ano, linhas: [{ personagem, dublador }] }] }
 */
export function montarVideo({ roteiro = 'voz', cor = CORES[0].cor, textos = {}, voz = null, obra = null, posteres = [] } = {}) {
  const base = roteiroPorId(roteiro)
  const t = (campo) => preencher(textos[campo] ?? base[campo], voz, null, obra)
  const comum = { roteiro: base.id, cor, dominio: DOMINIO, tamanho: TAMANHO_VIDEO }

  if (base.id === 'voz') {
    const personagens = personagensDoVideo(voz?.obras)
    if (!voz?.nome || !personagens.length) return null
    const textosVoz = { gancho: t('gancho'), revelacao: t('revelacao'), chamada: t('chamada') }
    const cenas = emSequencia([
      { tipo: 'gancho', duracao: DURACAO.gancho },
      ...personagens.map((p, i) => ({ tipo: 'personagem', indice: i, total: personagens.length, ...p, duracao: DURACAO.personagem })),
      { tipo: 'revelacao', duracao: DURACAO.revelacao },
      { tipo: 'final', duracao: DURACAO.final },
    ])
    return {
      ...comum,
      textos: textosVoz,
      voz: { nome: String(voz.nome).trim(), foto: voz.foto || null, personagens },
      obra: null,
      // o fundo é feito dos títulos dela (completa com os em alta se forem poucos)
      posteres: [...new Set([...personagens.map((p) => p.poster), ...posteres])].filter(Boolean).slice(0, 18),
      cenas,
      duracao: cenas.at(-1).fim,
    }
  }

  /*
   * Cada voz aparece com a foto do dublador e, em cima, a do personagem: a do ator no TMDB (filme e
   * série com gente) ou, em animação (a foto seria de quem fez a voz original), o pôster do título.
   */
  const versoes = marcarVozesNovas((obra?.versoes || []).filter((v) => v?.linhas?.length))
    .map((v) => ({
      ...v,
      linhas: v.linhas.map((l) => ({ ...l, foto: l.foto || null, fotoPersonagem: obra?.animacao ? null : l.fotoPersonagem || null })),
    }))
  if (!obra?.titulo || versoes.length < 2) return null
  const textosVersoes = { gancho: t('gancho'), pergunta: t('pergunta'), chamada: t('chamada') }
  const cenas = emSequencia([
    { tipo: 'gancho', duracao: DURACAO.gancho },
    ...versoes.map((v, i) => ({ tipo: 'versao', indice: i, total: versoes.length, ...v, duracao: DURACAO.versao })),
    { tipo: 'pergunta', duracao: DURACAO.pergunta },
    { tipo: 'final', duracao: DURACAO.final },
  ])
  return {
    ...comum,
    textos: textosVersoes,
    voz: null,
    obra: { titulo: String(obra.titulo).trim(), ano: String(obra.ano || '').slice(0, 4), poster: obra.poster || null, animacao: Boolean(obra.animacao), versoes },
    posteres: [...new Set([obra.poster, ...posteres])].filter(Boolean).slice(0, 18),
    cenas,
    duracao: cenas.at(-1).fim,
  }
}

/* as fotos de dubladores e personagens que o vídeo usa, sem repetir (cada uma é baixada uma vez) */
export function fotosDoVideo(video) {
  const linhas = (video?.obra?.versoes || []).flatMap((v) => v.linhas.slice(0, 4))
  return [...new Set(linhas.flatMap((l) => [l.foto, l.fotoPersonagem]).filter(Boolean))]
}

/* as cenas que aparecem no instante t (na troca, duas) */
export const cenasNoInstante = (video, t) => (video?.cenas || []).filter((c) => t >= c.inicio && t <= c.fim)

/* ─── a legenda do post ─── */

/* "Glauco Marques" → "#glaucomarques"; nome curto ou comprido demais não vira hashtag */
export function hashtag(texto) {
  const limpo = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return limpo.length >= 3 && limpo.length <= 30 ? `#${limpo}` : ''
}

const juntar = (itens) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`)

/* legenda + até 6 hashtags (mais que isso parece spam e não ajuda o alcance) */
export function legendaDoVideo(video) {
  if (!video) return ''
  const fixas = ['#dublagem', '#dublagembrasileira']
  let texto = ''
  let proprias = []
  if (video.roteiro === 'voz') {
    const v = video.voz
    const exemplos = v.personagens.slice(0, 3).map((p) => (p.titulo ? `${p.personagem} (${p.titulo})` : p.personagem))
    texto = [
      `${juntar(exemplos)}${v.personagens.length > 3 ? ' e outros' : ''}: todos com a voz de ${v.nome} na dublagem brasileira 🎙️`,
      'Qual desses você reconhece? Conta aqui 👇',
      'Veja todos os personagens no Must Watch (link na bio).',
    ].join('\n\n')
    proprias = ['#dubladores', hashtag(v.nome), hashtag(v.personagens[0]?.titulo)]
  } else {
    const o = video.obra
    const lista = o.versoes.map((v, i) => `${i + 1}ª: ${v.estudio}${v.ano ? ` (${v.ano})` : ''}`)
    texto = [
      `${o.titulo} tem ${o.versoes.length} dublagens brasileiras 🎙️`,
      lista.join('\n'),
      `${video.textos.pergunta || 'Com qual você cresceu?'} Conta aqui 👇`,
      'Compare as vozes de cada versão no Must Watch (link na bio).',
    ].join('\n\n')
    proprias = ['#redublagem', hashtag(o.titulo), '#nostalgia']
  }
  const tags = [...new Set([...fixas, ...proprias.filter(Boolean), '#mustwatch'])].slice(0, 6)
  return `${texto}\n\n${tags.join(' ')}`
}

/* ─── o arquivo ─── */

/*
 * Como gravar: quadro a quadro (WebCodecs, services/videoDivulgacao.js) quando o navegador codifica
 * H.264 (→ MP4) ou VP9/VP8 (→ WebM): sai com 30 quadros por segundo certinhos, mais rápido que o
 * tempo real e mesmo com a aba em segundo plano. Sem WebCodecs, o MediaRecorder grava o canvas em
 * tempo real — e aí só MP4 com H.264 declarado (o "video/mp4" sem codec sai em VP9 em alguns
 * navegadores) ou WebM. `suporta` é MediaRecorder.isTypeSupported. → { mime, extensao } ou null
 */
export const FORMATOS_DE_GRAVACAO = [
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1.4d002a',
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
]
export function formatoDeGravacao(suporta) {
  if (typeof suporta !== 'function') return null
  const mime = FORMATOS_DE_GRAVACAO.find((m) => { try { return suporta(m) } catch { return false } })
  return mime ? { mime, extensao: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null
}

/* quadro a quadro: os codecs na ordem de preferência e o arquivo de cada um */
export const CODECS_QUADRO_A_QUADRO = [
  { codec: 'avc', extensao: 'mp4', mime: 'video/mp4' },
  { codec: 'vp9', extensao: 'webm', mime: 'video/webm' },
  { codec: 'vp8', extensao: 'webm', mime: 'video/webm' },
]

/* o vídeo gravado segura a tela final um pouco mais (dá tempo de ler o endereço) */
export const SEGURAR_NO_FIM = 0.8
export const duracaoGravada = (duracao) => Math.round((duracao + SEGURAR_NO_FIM) * 100) / 100
export const totalDeQuadros = (duracao, fps = QUADROS_POR_SEGUNDO) => Math.ceil(duracaoGravada(duracao) * fps)

/* must-watch-video-voz-glauco-marques / must-watch-video-versoes-o-rei-leao */
export function nomeDoVideo(video) {
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return ['must-watch-video', video?.roteiro, slug(video?.voz?.nome || video?.obra?.titulo)].filter(Boolean).join('-')
}

/* "0:23" */
export const tempoDoVideo = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
