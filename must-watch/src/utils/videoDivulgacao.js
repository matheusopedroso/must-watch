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
 *   elenco   "Quem dubla {titulo} no Brasil?" → uma voz por vez (card do dublador, o personagem em
 *            cima) → o elenco todo numa tela → chamada final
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
    gancho: 'Quantos personagens de {nome} você reconhece?',
    revelacao: 'Todos com a voz de',
    pergunta: '',
    chamada: 'Descubra quem dubla o que você assiste',
  },
  {
    id: 'elenco',
    rotulo: 'As vozes de um título',
    gancho: 'Quem dubla {titulo} no Brasil?',
    revelacao: 'O elenco de dublagem',
    pergunta: '',
    chamada: 'Veja a ficha completa no Must Watch',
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
  elenco: [
    { id: 'gancho', rotulo: 'Gancho (a primeira tela)', max: 70 },
    { id: 'revelacao', rotulo: 'Em cima do elenco todo', max: 40 },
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
  vozDoElenco: 2.4,
  elencoTodo: 3.8,
  versao: 3.4,
  pergunta: 2.8,
  final: 4,
}
export const TRANSICAO = 0.4

/*
 * Trechos de áudio da dublagem (opcionais, um por cena de personagem ou de dublagem): o arquivo é do
 * aparelho de quem monta o vídeo e não sai do navegador. O trecho começa ENTRADA_AUDIO depois de a
 * cena entrar e a cena cresce para caber o trecho inteiro (até MAX_TRECHO).
 */
export const MAX_TRECHO = 8
export const ENTRADA_AUDIO = 0.35
export const FOLGA_DEPOIS_DO_AUDIO = 0.5
/* a chave do trecho segue o conteúdo, não a posição: trocar os personagens marcados não troca os áudios */
export const chaveDaCena = (tipo, id) => `${tipo}:${String(id).toLocaleLowerCase('pt-BR')}`
// quanto do trecho toca (0 = cena sem áudio)
export const duracaoDoTrecho = (trecho) => Math.min(MAX_TRECHO, Math.max(0, Number(trecho) || 0))
const duracaoComTrecho = (base, trecho) => {
  const d = duracaoDoTrecho(trecho)
  return d ? Math.max(base, Math.round((ENTRADA_AUDIO + d + FOLGA_DEPOIS_DO_AUDIO) * 100) / 100) : base
}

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

/* onde cada trecho toca no vídeo: [{ chave, inicio, duracao }] (o que a prévia e a mixagem usam) */
export function audiosDoVideo(video, trechos = {}) {
  return (video?.cenas || [])
    .filter((c) => c.chave && duracaoDoTrecho(trechos[c.chave]) > 0)
    .map((c) => ({ chave: c.chave, inicio: Math.round((c.inicio + ENTRADA_AUDIO) * 100) / 100, duracao: duracaoDoTrecho(trechos[c.chave]) }))
}

/* as cenas que podem ganhar um trecho, com o nome que a tela mostra */
export const MAX_TEMPO_POR_VOZ = 8

/*
 * Os marcadores para editar o áudio fora (CapCut): onde cada cena de voz entra no vídeo gravado e
 * quanto tempo fica na tela. → [{ rotulo, inicio, duracao, texto }] e textoDosMarcadores() para copiar.
 */
export function marcadoresDoVideo(video) {
  const rotulos = new Map(cenasComTrecho(video).map((c) => [c.chave, c.rotulo]))
  return (video?.cenas || []).filter((c) => c.chave).map((c) => {
    const inicio = Math.round((c.inicio + ENTRADA_AUDIO) * 10) / 10
    const duracao = Math.round((c.fim - c.inicio - ENTRADA_AUDIO - TRANSICAO) * 10) / 10
    return { rotulo: rotulos.get(c.chave), inicio, duracao, texto: `${tempoComDecimo(inicio)} · ${rotulos.get(c.chave)} (até ${String(duracao).replace('.', ',')} s)` }
  })
}
export const textoDosMarcadores = (video) => marcadoresDoVideo(video).map((m) => m.texto).join('\n')

/* "0:03,2" (o CapCut mostra os décimos) */
export const tempoComDecimo = (s) => {
  const t = Math.max(0, Math.round(s * 10) / 10)
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`
}

export function cenasComTrecho(video) {
  return (video?.cenas || []).filter((c) => c.chave).map((c) => ({
    chave: c.chave,
    rotulo: c.tipo === 'personagem'
      ? `${c.personagem}${c.titulo ? ` · ${c.titulo}` : ''}`
      : c.tipo === 'vozDoElenco'
        ? `${c.personagem} · ${c.dublador}`
        : `${c.indice + 1}ª dublagem · ${c.estudio}${c.ano ? ` (${c.ano})` : ''}`,
  }))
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
 * trechos: { [chave da cena]: segundos } — as cenas com áudio crescem para caber o trecho.
 * voz:  { nome, foto, obras: [{ personagem, titulo, poster }] }  (o que Escolher voz emite)
 * obra: { titulo, ano, poster, versoes: [{ estudio, ano, linhas: [{ personagem, dublador }] }] }
 */
export function montarVideo({
  roteiro = 'voz', cor = CORES[0].cor, textos = {}, voz = null, obra = null, posteres = [], trechos = {}, tempoPorVoz = null,
} = {}) {
  // quanto cada voz fica na tela (para encaixar a fala depois, no CapCut): nunca menos que o padrão
  const porVoz = (padrao) => Math.max(padrao, Math.min(MAX_TEMPO_POR_VOZ, Number(tempoPorVoz) || 0))
  const base = roteiroPorId(roteiro)
  const t = (campo) => preencher(textos[campo] ?? base[campo], voz, null, obra)
  const comum = { roteiro: base.id, cor, dominio: DOMINIO, tamanho: TAMANHO_VIDEO }

  if (base.id === 'voz') {
    const personagens = personagensDoVideo(voz?.obras)
    if (!voz?.nome || !personagens.length) return null
    const textosVoz = { gancho: t('gancho'), revelacao: t('revelacao'), chamada: t('chamada') }
    const cenas = emSequencia([
      { tipo: 'gancho', duracao: DURACAO.gancho },
      ...personagens.map((p, i) => ({
        tipo: 'personagem', indice: i, total: personagens.length, chave: chaveDaCena('personagem', `${p.personagem}|${p.titulo}`), ...p,
        audio: duracaoDoTrecho(trechos[chaveDaCena('personagem', `${p.personagem}|${p.titulo}`)]),
        duracao: duracaoComTrecho(porVoz(DURACAO.personagem), trechos[chaveDaCena('personagem', `${p.personagem}|${p.titulo}`)]),
      })),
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
      comAudio: cenas.some((c) => c.audio > 0),
    }
  }

  if (base.id === 'elenco') {
    // em animação, o "personagem" é o pôster (a foto do ator seria de quem fez a voz original)
    const linhas = (obra?.elenco?.linhas || []).slice(0, MAX_VOZES_DO_ELENCO_VIDEO)
      .map((l) => ({ ...l, foto: l.foto || null, fotoPersonagem: obra?.animacao ? null : l.fotoPersonagem || null }))
    if (!obra?.titulo || !linhas.length) return null
    const chave = (l) => chaveDaCena('voz', `${l.personagem}|${l.dublador}`)
    const cenas = emSequencia([
      { tipo: 'gancho', duracao: DURACAO.gancho },
      ...linhas.map((l, i) => ({
        tipo: 'vozDoElenco', indice: i, total: linhas.length, chave: chave(l), ...l,
        audio: duracaoDoTrecho(trechos[chave(l)]),
        duracao: duracaoComTrecho(porVoz(DURACAO.vozDoElenco), trechos[chave(l)]),
      })),
      ...(linhas.length > 1 ? [{ tipo: 'elencoTodo', duracao: DURACAO.elencoTodo }] : []),
      { tipo: 'final', duracao: DURACAO.final },
    ])
    const e = obra.elenco
    return {
      ...comum,
      textos: { gancho: t('gancho'), revelacao: t('revelacao'), chamada: t('chamada') },
      voz: null,
      obra: {
        titulo: String(obra.titulo).trim(), ano: String(obra.ano || '').slice(0, 4), poster: obra.poster || null, animacao: Boolean(obra.animacao),
        versoes: [], elenco: { estudio: e.estudio || '', ano: String(e.ano || ''), linhas },
      },
      posteres: [...new Set([obra.poster, ...posteres])].filter(Boolean).slice(0, 18),
      cenas,
      duracao: cenas.at(-1).fim,
      comAudio: cenas.some((c) => c.audio > 0),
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
    ...versoes.map((v, i) => ({
      tipo: 'versao', indice: i, total: versoes.length, chave: chaveDaCena('versao', `${i}|${v.estudio}|${v.ano}`), ...v,
      audio: duracaoDoTrecho(trechos[chaveDaCena('versao', `${i}|${v.estudio}|${v.ano}`)]),
      duracao: duracaoComTrecho(porVoz(DURACAO.versao), trechos[chaveDaCena('versao', `${i}|${v.estudio}|${v.ano}`)]),
    })),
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
    comAudio: cenas.some((c) => c.audio > 0),
  }
}

/*
 * As fotos das dublagens, sem repetir (cada uma é baixada uma vez): as dos dubladores (grandes, no
 * card) e as dos personagens (pequenas, em cima). → { dubladores: [], personagens: [] }
 */
export function fotosDoVideo(video) {
  const linhas = [
    ...(video?.obra?.versoes || []).flatMap((v) => v.linhas.slice(0, MAX_VOZES_POR_DUBLAGEM)),
    ...(video?.obra?.elenco?.linhas || []),
  ]
  const unicas = (lista) => [...new Set(lista.filter(Boolean))]
  return { dubladores: unicas(linhas.map((l) => l.foto)), personagens: unicas(linhas.map((l) => l.fotoPersonagem)) }
}
export const MAX_VOZES_POR_DUBLAGEM = 4
export const MAX_VOZES_DO_ELENCO_VIDEO = 6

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
/* comAudio: o vídeo leva trechos da dublagem, e a legenda dá o crédito */
export function legendaDoVideo(video, { comAudio = false } = {}) {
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
      comAudio && `🎧 Áudio: trechos da dublagem brasileira, com a voz de ${v.nome}.`,
    ].filter(Boolean).join('\n\n')
    proprias = ['#dubladores', hashtag(v.nome), hashtag(v.personagens[0]?.titulo)]
  } else if (video.roteiro === 'elenco') {
    const o = video.obra
    const linhas = o.elenco.linhas
    const estudio = o.elenco.estudio ? ` (${o.elenco.estudio}${o.elenco.ano ? `, ${o.elenco.ano}` : ''})` : ''
    texto = [
      `Quem dubla ${o.titulo} no Brasil${estudio} 🎙️`,
      linhas.map((l) => `${l.personagem}: ${l.dublador}`).join('\n'),
      'Qual voz você mais gosta? Conta aqui 👇',
      'A ficha completa da dublagem no Must Watch (link na bio).',
      comAudio && `🎧 Áudio: trechos da dublagem brasileira de ${o.titulo}.`,
    ].filter(Boolean).join('\n\n')
    proprias = ['#dubladores', hashtag(o.titulo), hashtag(linhas[0]?.dublador)]
  } else {
    const o = video.obra
    const lista = o.versoes.map((v, i) => `${i + 1}ª: ${v.estudio}${v.ano ? ` (${v.ano})` : ''}`)
    texto = [
      `${o.titulo} tem ${o.versoes.length} dublagens brasileiras 🎙️`,
      lista.join('\n'),
      `${video.textos.pergunta || 'Com qual você cresceu?'} Conta aqui 👇`,
      'Compare as vozes de cada versão no Must Watch (link na bio).',
      comAudio && `🎧 Áudio: trechos das dublagens brasileiras (${o.versoes.map((v) => v.estudio).join(' e ')}).`,
    ].filter(Boolean).join('\n\n')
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
