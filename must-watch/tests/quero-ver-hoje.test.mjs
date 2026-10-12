import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PERGUNTAS,
  MOTIVO_DE_FORA,
  PESOS,
  PESOS_SURPRESA,
  RESPOSTA_PADRAO,
  respostaGuardada,
  TETO_DE_DURACAO,
  COMPANHIAS,
  cabeHoje,
  comEpisodio,
  episodioParaHoje,
  escolherConferindo,
  escolherHoje,
  filtroDeStreaming,
  generosFavoritos,
  generosForaDeHoje,
  legendaDaEscolha,
  parametrosDaResposta,
  pontuar,
  precisaConferir,
  primeiroDeOutroGenero,
  trocarNaLista,
  respostaCompleta,
  sementeDoDia,
} from '@/utils/queroVerHoje'

const COMEDIA = 35
const DRAMA = 18
const TERROR = 27
const ANIMACAO = 16

const midia = (chave, extra = {}) => ({
  chave, tipo: 'filme', titulo: chave, poster: '/p.jpg', nota: 7, generoIds: [DRAMA], ...extra,
})
const resposta = { tempo: 'sessao', companhia: 'sozinho', pegada: 'qualquer' }

test('a resposta padrão é uma resposta válida', () => {
  assert.equal(respostaCompleta(RESPOSTA_PADRAO), true)
})

test('resposta pela metade não vale (a tela não deixa buscar)', () => {
  assert.equal(respostaCompleta({ tempo: 'pouco' }), false)
  assert.equal(respostaCompleta({ ...RESPOSTA_PADRAO, pegada: 'inventada' }), false)
  assert.equal(respostaCompleta(null), false)
})

test('toda pergunta tem id, título e pelo menos duas opções', () => {
  for (const p of PERGUNTAS) {
    assert.ok(p.id && p.titulo, p.id)
    assert.ok(p.opcoes.length >= 2, p.id)
    for (const o of p.opcoes) assert.ok(o.id && o.rotulo, `${p.id}/${o.id}`)
  }
})

/* ── o filtro vai para o TMDB: menos página baixada por candidato aproveitado ── */

test('tempo curto vira teto de duração — mas só em filme', () => {
  assert.equal(parametrosDaResposta({ tempo: 'pouco' }, 'filme')['with_runtime.lte'], TETO_DE_DURACAO.pouco)
  assert.equal(
    parametrosDaResposta({ tempo: 'pouco' }, 'serie')['with_runtime.lte'],
    undefined,
    'em série o runtime do TMDB é o do episódio: o teto do filme não se aplica',
  )
})

test('a noite toda não limita duração', () => {
  assert.equal(parametrosDaResposta({ tempo: 'aberto' }, 'filme')['with_runtime.lte'], undefined)
})

test('a pegada puxa uns gêneros e empurra outros', () => {
  const p = parametrosDaResposta({ pegada: 'leve' }, 'filme')
  assert.ok(p.with_genres.includes(String(COMEDIA)))
  assert.ok(p.without_genres.includes(String(TERROR)))
})

test('"me surpreenda" não filtra gênero nenhum', () => {
  const p = parametrosDaResposta({ pegada: 'qualquer' }, 'filme')
  assert.equal(p.with_genres, undefined)
  assert.equal(p.without_genres, undefined)
})

test('em família: classificação e, mesmo assim, sem terror', () => {
  const p = parametrosDaResposta({ companhia: 'familia', pegada: 'qualquer' }, 'filme')
  assert.equal(p.certification_country, 'US')
  assert.ok(p.certification.includes('PG'))
  assert.ok(p.without_genres.split(',').includes(String(TERROR)))
})

test('em família com pegada tensa: o terror entra uma vez só na lista de exclusão', () => {
  const fora = parametrosDaResposta({ companhia: 'familia', pegada: 'tenso' }, 'filme').without_genres.split(',')
  assert.equal(fora.filter((g) => g === String(TERROR)).length, 1)
})

/* ── quem entra na disputa ──────────────────────────────────────────────────── */

test('já visto, escondido e sem pôster ficam de fora', () => {
  const contexto = { vistos: new Set(['filme:2']), ehOculto: (m) => m.chave === 'filme:3' }
  assert.equal(cabeHoje(midia('filme:1'), resposta, contexto), true)
  assert.equal(cabeHoje(midia('filme:2'), resposta, contexto), false)
  assert.equal(cabeHoje(midia('filme:3'), resposta, contexto), false)
  assert.equal(cabeHoje(midia('filme:4', { poster: null }), resposta, contexto), false)
})

test('filme mais longo que o tempo disponível fica de fora', () => {
  const curto = { ...resposta, tempo: 'pouco' }
  assert.equal(cabeHoje(midia('filme:1', { duracao: 95 }), curto, {}), true)
  assert.equal(cabeHoje(midia('filme:1', { duracao: 180 }), curto, {}), false)
  assert.equal(cabeHoje(midia('filme:1', { duracao: 180 }), { ...resposta, tempo: 'aberto' }, {}), true)
})

test('o que a pegada evita NÃO entra, nem vindo do Quero ver', () => {
  // a primeira medição devolvia terror numa noite "leve, em família": o Quero ver mandava mais
  // que a pegada, e a resposta ficava errada
  const leve = { ...resposta, pegada: 'leve' }
  const contexto = { queroVer: new Set(['filme:1']) }
  assert.equal(cabeHoje(midia('filme:1', { generoIds: [TERROR] }), leve, contexto), false)
  assert.equal(cabeHoje(midia('filme:1', { generoIds: [COMEDIA] }), leve, contexto), true)
})

test('"leve" é a mesma definição do momento Leve da Início', () => {
  const { with_genres: querem, without_genres: evitam } = parametrosDaResposta({ pegada: 'leve' }, 'filme')
  assert.deepEqual(querem.split('|').map(Number).sort((a, b) => a - b), [16, 35, 10749, 10751])
  assert.deepEqual(evitam.split(',').map(Number).sort((a, b) => a - b), [27, 53, 80, 10752])
  assert.equal(querem.includes('12'), false, 'aventura em "leve" fez o motor chamar Mad Max de leve')
})

test('em família: terror, guerra e crime ficam de fora mesmo com classificação boa', () => {
  const familia = { ...resposta, companhia: 'familia' }
  for (const g of [27, 10752, 80]) {
    assert.equal(cabeHoje(midia('filme:1', { generoIds: [g] }), familia, {}), false, String(g))
  }
  assert.equal(cabeHoje(midia('filme:1', { generoIds: [ANIMACAO] }), familia, {}), true)
})

test('o que já foi oferecido não volta (é o que faz o "Trocar" trocar)', () => {
  const contexto = { jaOferecidos: new Set(['filme:1']) }
  assert.equal(cabeHoje(midia('filme:1'), resposta, contexto), false)
  assert.equal(cabeHoje(midia('filme:2'), resposta, contexto), true)
  const r = escolherHoje([midia('filme:1'), midia('filme:2')], resposta, contexto, { max: 3 })
  assert.deepEqual(r.map((i) => i.midia.chave), ['filme:2'])
})

test('título sem nome não é oferecido (o TMDB às vezes manda um vazio)', () => {
  assert.equal(cabeHoje(midia('filme:1', { titulo: '' }), resposta, {}), false)
  assert.equal(cabeHoje(midia('filme:1', { titulo: '   ' }), resposta, {}), false)
})

test('duração desconhecida não elimina (o discover não manda duração)', () => {
  assert.equal(cabeHoje(midia('filme:1'), { ...resposta, tempo: 'pouco' }, {}), true)
})

test('série não é medida pelo teto de filme', () => {
  const serie = midia('serie:1', { tipo: 'serie', duracao: 200 })
  assert.equal(cabeHoje(serie, { ...resposta, tempo: 'pouco' }, {}), true)
})

/* ── o placar e o porquê ────────────────────────────────────────────────────── */

test('o que ela mesma separou ganha de um título qualquer', () => {
  const contexto = { queroVer: new Set(['filme:1']) }
  const dela = pontuar(midia('filme:1', { nota: 6 }), resposta, contexto)
  const outro = pontuar(midia('filme:2', { nota: 8.5 }), resposta, contexto)
  assert.ok(dela.pontos > outro.pontos, `${dela.pontos} vs ${outro.pontos}`)
  assert.equal(dela.motivo, 'Está no seu Quero ver')
})

test('o motivo é o fato mais forte, não o último encontrado', () => {
  const contexto = {
    queroVer: new Set(['filme:1']),
    emListas: new Map([['filme:1', 'Clássicos']]),
    generosFavoritos: new Map([[DRAMA, 1]]),
  }
  const r = pontuar(midia('filme:1', { nota: 9 }), resposta, contexto)
  assert.equal(r.motivo, 'Está no seu Quero ver')
  assert.ok(r.motivos.includes('Da sua lista Clássicos'))
  assert.ok(r.motivos.includes('Você avalia bem Drama'))
})

test('sem nenhum dado da pessoa ainda sai um motivo', () => {
  const r = pontuar(midia('filme:9', { nota: 0, poster: '/p.jpg' }), resposta, {})
  assert.ok(r.motivo, 'nenhuma escolha pode aparecer sem porquê')
})

test('quem chama pode dar o motivo de reserva (é o que a busca por frase usa)', () => {
  const simples = midia('filme:9', { nota: 0 })
  const r = pontuar(simples, resposta, {}, { motivoPadrao: 'Besteirol · Anos 2000' })
  assert.equal(r.motivo, 'Besteirol · Anos 2000')
  // mas um fato da pessoa continua ganhando: "está no seu Quero ver" diz mais
  const dela = pontuar(simples, resposta, { queroVer: new Set(['filme:9']) }, { motivoPadrao: 'Besteirol · Anos 2000' })
  assert.equal(dela.motivo, 'Está no seu Quero ver')
})

test('o motivo de reserva chega até as escolhas', () => {
  const r = escolherHoje([midia('filme:1', { nota: 0 })], resposta, {}, { motivoPadrao: 'Terror · Anos 80' })
  assert.equal(r[0].motivo, 'Terror · Anos 80')
})

test('nota alta vira motivo; nota morna não', () => {
  assert.ok(pontuar(midia('filme:1', { nota: 8.2 }), resposta, {}).motivos.some((m) => m.includes('8,2')))
  assert.equal(pontuar(midia('filme:1', { nota: 6.1 }), resposta, {}).motivos.some((m) => m.includes('6,1')), false)
})

test('o gênero da pegada pontua e se explica', () => {
  const leve = { ...resposta, pegada: 'leve' }
  const comedia = pontuar(midia('filme:1', { generoIds: [COMEDIA] }), leve, {})
  const drama = pontuar(midia('filme:1', { generoIds: [DRAMA] }), leve, {})
  assert.ok(comedia.pontos > drama.pontos)
  assert.ok(comedia.motivos.some((m) => m.toLowerCase().includes('leve')))
})

test('o mesmo título com a mesma semente dá o mesmo placar (dá para testar e para repetir)', () => {
  const a = pontuar(midia('filme:1'), resposta, {}, { semente: 'x' })
  const b = pontuar(midia('filme:1'), resposta, {}, { semente: 'x' })
  const c = pontuar(midia('filme:1'), resposta, {}, { semente: 'y' })
  assert.equal(a.pontos, b.pontos)
  assert.notEqual(a.pontos, c.pontos, '"Trocar" precisa mudar de resultado')
})

/* ── as gêneros favoritos saem do que ela avaliou, sem buscar nada ─────────── */

test('gêneros favoritos: só conta o que ela avaliou bem', () => {
  const conhecidos = new Map([
    ['filme:1', { generoIds: [DRAMA] }],
    ['filme:2', { generoIds: [DRAMA] }],
    ['filme:3', { generoIds: [TERROR] }],
  ])
  const favoritos = generosFavoritos({
    'filme:1': { nota: 9 },
    'filme:2': { nota: 8 },
    'filme:3': { nota: 3 },   // avaliou mal: não vira gosto
  }, conhecidos)
  assert.equal(favoritos.get(DRAMA), 1)
  assert.equal(favoritos.get(TERROR), undefined)
})

test('gêneros favoritos: título avaliado que o app não conhece não quebra nada', () => {
  assert.equal(generosFavoritos({ 'filme:7': { nota: 10 } }, new Map()).size, 0)
  assert.equal(generosFavoritos(null, new Map()).size, 0)
})

/* ── a escolha ──────────────────────────────────────────────────────────────── */

test('devolve no máximo o que foi pedido, do melhor para o pior', () => {
  const candidatos = [
    midia('filme:1', { nota: 5 }),
    midia('filme:2', { nota: 9, generoIds: [COMEDIA] }),
    midia('filme:3', { nota: 7, generoIds: [TERROR] }),
    midia('filme:4', { nota: 6, generoIds: [ANIMACAO] }),
  ]
  const r = escolherHoje(candidatos, resposta, {}, { max: 2 })
  assert.equal(r.length, 2)
  assert.ok(r[0].pontos >= r[1].pontos)
  for (const item of r) assert.ok(item.motivo, 'toda escolha vem com o porquê')
})

test('o mesmo título vindo da lista E do discover aparece uma vez só', () => {
  const r = escolherHoje([midia('filme:1'), midia('filme:1')], resposta, {}, { max: 3 })
  assert.equal(r.length, 1)
})

test('não devolve três do mesmo gênero quando há variedade disponível', () => {
  const candidatos = [
    midia('a', { generoIds: [COMEDIA], nota: 9 }),
    midia('b', { generoIds: [COMEDIA], nota: 8.9 }),
    midia('c', { generoIds: [COMEDIA], nota: 8.8 }),
    midia('d', { generoIds: [DRAMA], nota: 7 }),
    midia('e', { generoIds: [TERROR], nota: 6.5 }),
  ]
  const generos = escolherHoje(candidatos, resposta, {}, { max: 3 }).map((i) => i.midia.generoIds[0])
  assert.equal(new Set(generos).size, 3, generos.join(','))
})

test('sem variedade, repete gênero em vez de devolver menos', () => {
  const candidatos = [
    midia('a', { generoIds: [COMEDIA] }),
    midia('b', { generoIds: [COMEDIA] }),
    midia('c', { generoIds: [COMEDIA] }),
  ]
  assert.equal(escolherHoje(candidatos, resposta, {}, { max: 3 }).length, 3)
})

test('sem candidato nenhum devolve lista vazia, não quebra', () => {
  assert.deepEqual(escolherHoje([], resposta, {}), [])
  assert.deepEqual(escolherHoje(null, resposta, {}), [])
})

test('tudo já visto devolve vazio (a tela avisa em vez de inventar)', () => {
  const vistos = new Set(['filme:1', 'filme:2'])
  assert.deepEqual(escolherHoje([midia('filme:1'), midia('filme:2')], resposta, { vistos }), [])
})

test('o peso do Quero ver é o maior de todos (é a regra do motor)', () => {
  const outros = [PESOS.lista, PESOS.generoFavorito, PESOS.pegada, PESOS.nota, PESOS.poster]
  for (const p of outros) assert.ok(PESOS.queroVer > p)
})

/* ─── conferir os finalistas (duração e Meus streamings) ───────────────────── */

const NETFLIX = 8
const MAX = 1899
const naNetflix = { assinatura: [{ id: NETFLIX, nome: 'Netflix', logo: '/n.png' }], gratis: [], anuncios: [] }
const naMax = { assinatura: [{ id: MAX, nome: 'Max', logo: '/m.png' }], gratis: [], anuncios: [] }
const pouco = { ...resposta, tempo: 'pouco' }

test('Meus streamings: o discover já pede filtrado, na mesma chamada', () => {
  const p = parametrosDaResposta(resposta, 'filme', { streamings: [NETFLIX, MAX], pais: 'BR' })
  assert.equal(p.with_watch_providers, `${NETFLIX}|${MAX}`)
  assert.equal(p.watch_region, 'BR')
  assert.equal(p.with_watch_monetization_types, 'flatrate|free|ads')
  assert.deepEqual(filtroDeStreaming([]), {})
  assert.equal(parametrosDaResposta(resposta, 'filme').with_watch_providers, undefined)
})

test('a semente muda com o dia e com o Trocar', () => {
  const dia1 = new Date(2026, 9, 12, 10).getTime()
  const dia2 = new Date(2026, 9, 13, 10).getTime()
  assert.notEqual(sementeDoDia(1, dia1), sementeDoDia(1, dia2))
  assert.notEqual(sementeDoDia(1, dia1), sementeDoDia(2, dia1))
  assert.equal(sementeDoDia(1, dia1), sementeDoDia(1, dia1 + 3600e3))
})

test('só o que a pessoa salvou precisa ser conferido, e só quando há o que conferir', () => {
  const salvo = midia('salvo')
  assert.equal(precisaConferir(salvo, pouco, {}), true) // filme sem duração, com teto de tempo
  assert.equal(precisaConferir(salvo, { ...resposta, tempo: 'aberto' }, {}), false) // sem teto e sem streaming
  assert.equal(precisaConferir(salvo, { ...resposta, tempo: 'aberto' }, { meusStreamings: new Set([NETFLIX]) }), true)
  assert.equal(precisaConferir(midia('curto', { duracao: 90 }), pouco, {}), false)
  assert.equal(precisaConferir(salvo, pouco, { doTmdb: new Set(['salvo']) }), false) // o TMDB já filtrou
  assert.equal(precisaConferir(salvo, pouco, { extras: new Map([['salvo', {}]]) }), false) // já conferido
})

test('conferido: longo demais para "pouco tempo" sai, mesmo estando no Quero ver', () => {
  const ctx = { extras: new Map([['longo', { duracao: 175, provedores: null }]]) }
  assert.equal(cabeHoje(midia('longo'), pouco, ctx), false)
  assert.equal(cabeHoje(midia('longo'), { ...resposta, tempo: 'aberto' }, ctx), true)
})

test('conferido: fora dos streamings da pessoa sai; sem conferir (erro de rede), fica', () => {
  const meus = new Set([NETFLIX])
  const extras = new Map([['na-max', { duracao: 100, provedores: naMax }], ['em-lugar-nenhum', { duracao: 100, provedores: null }], ['na-netflix', { duracao: 100, provedores: naNetflix }], ['sem-rede', {}]])
  const ctx = { meusStreamings: meus, extras }
  assert.equal(cabeHoje(midia('na-max'), resposta, ctx), false)
  assert.equal(cabeHoje(midia('em-lugar-nenhum'), resposta, ctx), false)
  assert.equal(cabeHoje(midia('na-netflix'), resposta, ctx), true)
  assert.equal(cabeHoje(midia('sem-rede'), resposta, ctx), true)
  // chip desligado: o streaming não elimina ninguém
  assert.equal(cabeHoje(midia('na-max'), resposta, { extras }), true)
})

test('escolherConferindo: confere só os finalistas e põe o próximo no lugar de quem cai', async () => {
  const salvos = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((k, i) => midia(k, { nota: 9 - i * 0.3, generoIds: [100 + i] }))
  const duracoes = { a: 180, b: 95, c: 170, d: 90, e: 88, f: 92, g: 99, h: 91, i: 93, j: 94 }
  const conferidos = []
  const conferir = async (m) => { conferidos.push(m.chave); return { duracao: duracoes[m.chave], provedores: naNetflix } }
  // o modal guarda as conferências em contexto.extras: é o que o "Trocar" reaproveita
  const ctx = { queroVer: new Set(salvos.map((m) => m.chave)), extras: new Map() }

  const achadas = await escolherConferindo(salvos, pouco, ctx, { max: 3, semente: 'x' }, { conferir })
  assert.equal(achadas.length, 3)
  assert.ok(achadas.every((i) => duracoes[i.midia.chave] <= 100), 'nenhum filme longo nas escolhas')
  assert.ok(conferidos.length <= 9, `conferiu ${conferidos.length}: só os finalistas, nunca a lista toda`)

  // "Trocar" com o mesmo contexto: quem já foi conferido não vai ao TMDB de novo
  const antes = conferidos.length
  await escolherConferindo(salvos, pouco, ctx, { max: 3, semente: 'y' }, { conferir })
  const repetidos = conferidos.slice(antes).filter((k) => conferidos.slice(0, antes).includes(k))
  assert.deepEqual(repetidos, [])
})

test('escolherConferindo: erro ao conferir não derruba a resposta', async () => {
  const salvos = [midia('um', { generoIds: [1] }), midia('dois', { generoIds: [2] }), midia('tres', { generoIds: [3] })]
  const conferir = async () => { throw new Error('sem rede') }
  const achadas = await escolherConferindo(salvos, pouco, {}, { max: 3 }, { conferir })
  assert.equal(achadas.length, 3)
})

/* ─── série em andamento ("Pouco tempo") ───────────────────────────────────── */

const HOJE = new Date(2026, 9, 12, 20)
const resolvida = (id, extra = {}) => ({
  serie: { id, name: `Série ${id}`, poster_path: '/s.jpg', ano: '2024', generoIds: [DRAMA] },
  temporada: 2,
  episodio: { numero: 5, nome: 'O retorno', duracao: 48, data: '2026-01-10' },
  ...extra,
})

test('"Pouco tempo": o próximo episódio da série mais recente vem como resposta', () => {
  const ep = episodioParaHoje([resolvida(1), resolvida(2)], pouco, {}, HOJE)
  assert.equal(ep.midia.chave, 'serie:1')
  assert.deepEqual(ep.midia.proximo, { temporada: 2, episodio: 5, nome: 'O retorno', duracao: 48 })
  assert.equal(ep.motivo, 'Continue de onde parou: O retorno')
})

test('com mais tempo, não entra: a pergunta era sobre pouco tempo', () => {
  assert.equal(episodioParaHoje([resolvida(1)], resposta, {}, HOJE), null) // "Uma sessão"
})

test('pula o que não serve e fica com a próxima série', () => {
  const naoLancou = resolvida(1, { episodio: { numero: 6, nome: 'x', duracao: 50, data: '2026-10-20' } })
  const semData = resolvida(2, { episodio: { numero: 1, nome: 'x', duracao: 50, data: null } })
  const longa = resolvida(3, { episodio: { numero: 1, nome: 'x', duracao: 130, data: '2026-01-01' } })
  const oferecida = resolvida(4)
  const ep = episodioParaHoje([naoLancou, semData, longa, oferecida, resolvida(5)], pouco, { jaOferecidos: new Set(['serie:4']) }, HOJE)
  assert.equal(ep.midia.chave, 'serie:5')
})

test('respeita a pegada e a família, e "Não me mostre"', () => {
  const terror = resolvida(1, { serie: { id: 1, name: 'Assombrada', poster_path: '/s.jpg', generoIds: [TERROR] } })
  assert.equal(episodioParaHoje([terror], { ...pouco, pegada: 'leve' }, {}, HOJE), null)
  assert.equal(episodioParaHoje([terror], { ...pouco, companhia: 'familia' }, {}, HOJE), null)
  assert.equal(episodioParaHoje([resolvida(2)], pouco, { ehOculto: () => true }, HOJE), null)
})

test('episódio sem nome de verdade: motivo sem o "Episódio 5"', () => {
  const ep = episodioParaHoje([resolvida(1, { episodio: { numero: 5, nome: 'Episódio 5', duracao: 40, data: '2026-01-01' } })], pouco, {}, HOJE)
  assert.equal(ep.motivo, 'Continue de onde parou')
})

test('o episódio vai na frente e a mesma série não se repete nas outras vagas', () => {
  const ep = episodioParaHoje([resolvida(1)], pouco, {}, HOJE)
  const outras = [{ midia: midia('serie:1') }, { midia: midia('a') }, { midia: midia('b') }, { midia: midia('c') }]
  assert.deepEqual(comEpisodio(outras, ep, 3).map((i) => i.midia.chave), ['serie:1', 'a', 'b'])
  assert.deepEqual(comEpisodio(outras.slice(1), null, 3).map((i) => i.midia.chave), ['a', 'b', 'c'])
})

/* ─── trocar uma escolha só ────────────────────────────────────────────────── */

const item = (chave, genero) => ({ midia: midia(chave, { generoIds: [genero] }) })

test('o substituto prefere um gênero que ainda não está na tela', () => {
  const naTela = [item('a', COMEDIA), item('b', DRAMA)]
  const fila = [item('c', COMEDIA), item('d', TERROR), item('e', DRAMA)]
  assert.equal(primeiroDeOutroGenero(fila, naTela).midia.chave, 'd')
})

test('se todos repetem gênero, fica o melhor; fila vazia, ninguém', () => {
  assert.equal(primeiroDeOutroGenero([item('c', COMEDIA)], [item('a', COMEDIA)]).midia.chave, 'c')
  assert.equal(primeiroDeOutroGenero([], [item('a', COMEDIA)]), null)
})

test('trocar na lista mantém a posição; sem substituto, a vaga sai', () => {
  const lista = [item('a', 1), item('b', 2), item('c', 3)]
  assert.deepEqual(trocarNaLista(lista, 'b', item('x', 4)).map((i) => i.midia.chave), ['a', 'x', 'c'])
  assert.deepEqual(trocarNaLista(lista, 'b', null).map((i) => i.midia.chave), ['a', 'c'])
})

/* ─── "Me surpreenda" ──────────────────────────────────────────────────────── */

const surpreenda = { tempo: 'aberto', companhia: 'sozinho', pegada: 'qualquer' }
// 6 salvos (nota alta) e 6 de fora (nota igual), cada um de um gênero
const salvosS = Array.from({ length: 6 }, (_, i) => midia(`salvo-${i}`, { nota: 8, generoIds: [200 + i] }))
const foraS = Array.from({ length: 6 }, (_, i) => midia(`fora-${i}`, { nota: 8, generoIds: [300 + i] }))
const ctxS = { queroVer: new Set(salvosS.map((m) => m.chave)) }
const deForaNas = (achadas) => achadas.filter((i) => i.midia.chave.startsWith('fora-'))

test('sem surpresa, o Quero ver continua mandando nas três vagas', () => {
  const achadas = escolherHoje([...salvosS, ...foraS], surpreenda, ctxS, { max: 3, semente: 'a' })
  assert.equal(deForaNas(achadas).length, 0)
})

test('"Me surpreenda": pelo menos uma vaga é de fora do que ela salvou, em qualquer dia', () => {
  for (const semente of ['a', 'b', 'c', '2026-10-12#1', '2026-10-13#1']) {
    const achadas = escolherHoje([...salvosS, ...foraS], surpreenda, ctxS, { max: 3, semente, surpresa: true })
    assert.equal(achadas.length, 3)
    assert.ok(deForaNas(achadas).length >= 1, `semente ${semente}: ${achadas.map((i) => i.midia.chave)}`)
  }
})

test('a vaga de fora sem motivo pessoal diz que é uma surpresa', () => {
  const achadas = escolherHoje([...salvosS, ...foraS], surpreenda, ctxS, { max: 3, semente: 'a', surpresa: true })
  for (const item of deForaNas(achadas)) assert.equal(item.motivo, MOTIVO_DE_FORA)
})

test('na surpresa o Quero ver pesa menos e o acaso pesa mais', () => {
  assert.ok(PESOS_SURPRESA.queroVer < PESOS.queroVer)
  assert.ok(PESOS_SURPRESA.ruido > PESOS.ruido)
  // a ordem dos salvos muda de um dia para outro: o acaso agora mexe de verdade
  const ordens = new Set(['d1', 'd2', 'd3', 'd4'].map((semente) =>
    escolherHoje(salvosS, surpreenda, ctxS, { max: 3, semente, surpresa: true }).map((i) => i.midia.chave).join()))
  assert.ok(ordens.size > 1)
})

test('sem nenhum título de fora na disputa, fica com o que ela salvou', () => {
  const achadas = escolherHoje(salvosS, surpreenda, ctxS, { max: 3, semente: 'a', surpresa: true })
  assert.equal(achadas.length, 3)
})

test('a semente do dia muda a ordem dos empatados (o desempate não é só nos últimos bits)', () => {
  const iguais = Array.from({ length: 6 }, (_, i) => midia(`igual-${i}`, { nota: 7, generoIds: [400 + i] }))
  const dias = ['2026-10-12#1', '2026-10-13#1', '2026-10-14#1', '2026-10-15#1']
  const primeiros = new Set(dias.map((semente) => escolherHoje(iguais, resposta, {}, { max: 1, semente })[0].midia.chave))
  assert.ok(primeiros.size > 1, 'o 1º lugar precisa mudar entre os dias')
})

/* ─── "A dois" ─────────────────────────────────────────────────────────────── */

const ROMANCE = 10749
const FAMILIA = 10751
const aDois = { ...resposta, companhia: 'dois' }

test('"A dois" tira animação e família da disputa, no discover e na peneira', () => {
  const p = parametrosDaResposta(aDois, 'filme')
  const fora = p.without_genres.split(',')
  assert.ok(fora.includes(String(ANIMACAO)) && fora.includes(String(FAMILIA)))
  assert.equal(cabeHoje(midia('anim', { generoIds: [ANIMACAO, COMEDIA] }), aDois, {}), false)
  assert.equal(cabeHoje(midia('rom', { generoIds: [ROMANCE] }), aDois, {}), true)
})

test('"Leve, a dois": a pegada pede comédia e romance, sem pedir o que a companhia tira', () => {
  const p = parametrosDaResposta({ ...aDois, pegada: 'leve' }, 'filme')
  const querem = p.with_genres.split('|')
  assert.ok(querem.includes(String(COMEDIA)) && querem.includes(String(ROMANCE)))
  assert.ok(!querem.includes(String(ANIMACAO)) && !querem.includes(String(FAMILIA)))
})

test('"A dois" favorece romance e comédia (soma, não obriga) e diz por quê', () => {
  const romance = pontuar(midia('r', { generoIds: [ROMANCE], nota: 7 }), aDois, {}, { semente: 'x' })
  const drama = pontuar(midia('r', { generoIds: [DRAMA], nota: 7 }), aDois, {}, { semente: 'x' })
  assert.equal(romance.pontos - drama.pontos, PESOS.companhia)
  assert.ok(romance.motivos.includes('Bom para ver a dois'))
  assert.equal(cabeHoje(midia('d', { generoIds: [DRAMA] }), aDois, {}), true) // drama continua valendo
})

test('o empurrão da companhia é menor que o da pegada e que o do Quero ver', () => {
  assert.ok(PESOS.companhia < PESOS.pegada && PESOS.companhia < PESOS.queroVer)
})

test('"Sozinho" não muda nada; a família continua tirando terror, guerra e crime', () => {
  assert.deepEqual(COMPANHIAS.sozinho, { favorecem: [], evitam: [] })
  assert.deepEqual(generosForaDeHoje({ companhia: 'sozinho', pegada: 'qualquer' }), [])
  assert.deepEqual(generosForaDeHoje({ companhia: 'familia', pegada: 'qualquer' }).sort(), [TERROR, 10752, 80].sort())
})

test('série em andamento de animação não aparece para "a dois"', () => {
  const anim = resolvida(1, { serie: { id: 1, name: 'Desenho', poster_path: '/s.jpg', generoIds: [ANIMACAO] } })
  assert.equal(episodioParaHoje([anim], { ...pouco, companhia: 'dois' }, {}, HOJE), null)
})

/* ─── lembrar a última resposta ────────────────────────────────────────────── */

test('a resposta guardada volta como estava', () => {
  const salva = { tempo: 'pouco', companhia: 'dois', pegada: 'tenso' }
  assert.deepEqual(respostaGuardada(salva), salva)
})

test('guardado quebrado ou de versão antiga volta ao padrão, campo por campo', () => {
  assert.deepEqual(respostaGuardada(null), RESPOSTA_PADRAO)
  assert.deepEqual(respostaGuardada('lixo'), RESPOSTA_PADRAO)
  assert.deepEqual(respostaGuardada({ tempo: 'pouco', companhia: 'turma', pegada: 'tenso', extra: 1 }),
    { tempo: 'pouco', companhia: RESPOSTA_PADRAO.companhia, pegada: 'tenso' })
})

test('legenda: filme com ano; série em andamento com temporada, episódio e duração', () => {
  assert.equal(legendaDaEscolha({ ano: '2014', tipo: 'filme' }), '2014 · Filme')
  assert.equal(legendaDaEscolha({ tipo: 'serie' }), 'Série')
  assert.equal(legendaDaEscolha({ tipo: 'serie', proximo: { temporada: 2, episodio: 5, duracao: 47 } }), 'Série · T2 · E5 · 47 min')
  assert.equal(legendaDaEscolha({ tipo: 'serie', proximo: { temporada: 1, episodio: 1, duracao: null } }), 'Série · T1 · E1')
})
