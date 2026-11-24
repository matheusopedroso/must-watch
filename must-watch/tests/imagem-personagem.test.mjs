import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listaComImagem, nomeDoArquivoDoPersonagem, opcoesDaObra } from '@/utils/imagemPersonagem'

const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2Fmanual-filme-263115-2.webp?alt=media&token=abc&v=1'

test('o arquivo: um por papel, só letras, números e hífen (a regra do Storage)', () => {
  assert.equal(nomeDoArquivoDoPersonagem('filme:263115', 2), 'manual-filme-263115-2.webp')
  assert.match(nomeDoArquivoDoPersonagem('serie:4608', 'mw-fulano_de_tal'), /^manual-[a-z0-9-]+\.webp$/)
  assert.equal(nomeDoArquivoDoPersonagem('', 2), null)
})

test('a imagem vai para todos os dubladores do papel; link de fora não grava nada', () => {
  const lista = [{ nome: 'A', imagem: null }, { nome: 'B' }]
  assert.deepEqual(listaComImagem(lista, STORAGE).map((d) => d.imagem), [STORAGE, STORAGE])
  assert.equal(listaComImagem(lista, 'https://exemplo.com/x.jpg'), null)
  assert.equal(listaComImagem([], STORAGE), null)
})

test('as opções da obra: o pôster e as cenas, sem repetir', () => {
  assert.deepEqual(opcoesDaObra({ poster: '/p.jpg', galeria: ['/a.jpg', '/p.jpg', 'x'] }), ['/p.jpg', '/a.jpg'])
})

test('origemDaImagem e o arquivo do envio', async () => {
  const { nomeDoArquivoDoPersonagem, origemDaImagem } = await import('@/utils/imagemPersonagem')
  assert.equal(nomeDoArquivoDoPersonagem('serie:1', '99', { envio: true }), 'manual-serie-1-99-envio.webp')
  const base = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2F'
  assert.equal(origemDaImagem(`${base}manual-serie-1-99-envio.webp?alt=media`), 'Enviada do aparelho')
  assert.equal(origemDaImagem(`${base}manual-serie-1-99.webp?alt=media`), 'Escolhida do TMDB')
  assert.equal(origemDaImagem(`${base}e24dd1c585.webp?alt=media`), 'Da Dublagem Wiki')
  assert.equal(origemDaImagem(''), '')
})

test('vários papéis no mesmo crédito: cada um com a sua imagem (o Borges não troca a do Capachão)', async () => {
  const { listaComImagemDoPapel, arquivoDoPapel } = await import('@/utils/imagemPersonagem')
  const { imagemDoPapelNoCredito } = await import('@/utils/papelDublador')
  const base = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2F'
  const credito = { personagem: 'Capachão / Borges', lista: [{ id: 99, nome: 'Mauro', imagem: `${base}a.webp` }] }
  const borges = listaComImagemDoPapel(credito, 'Borges', `${base}b.webp`)
  assert.equal(borges[0].imagem, `${base}a.webp`) // a do crédito (Capachão) fica
  assert.deepEqual(borges[0].imagensPorPapel, { borges: `${base}b.webp` })
  const capachao = listaComImagemDoPapel({ ...credito, lista: borges }, 'Capachão', `${base}c.webp`)
  assert.equal(capachao[0].imagem, `${base}c.webp`)
  assert.deepEqual(capachao[0].imagensPorPapel, { borges: `${base}b.webp`, capachao: `${base}c.webp` })
  // a leitura: cada papel com a sua; sem a própria, a do crédito só no primeiro
  assert.equal(imagemDoPapelNoCredito(capachao[0], 'Borges', 1, 2), `${base}b.webp`)
  assert.equal(imagemDoPapelNoCredito({ imagem: `${base}a.webp` }, 'Borges', 1, 2), null)
  assert.equal(imagemDoPapelNoCredito({ imagem: `${base}a.webp` }, 'Capachão', 0, 2), `${base}a.webp`)
  // um papel só: como antes
  assert.equal(listaComImagemDoPapel({ personagem: 'Quindim', lista: [{ id: 1 }] }, 'Quindim', `${base}q.webp`)[0].imagem, `${base}q.webp`)
  // o arquivo: um por papel quando são vários
  assert.equal(arquivoDoPapel('serie:1', '99', credito, 'Borges'), 'manual-serie-1-99-borges.webp')
  assert.equal(arquivoDoPapel('serie:1', '99', { personagem: 'Quindim' }, 'Quindim'), 'manual-serie-1-99.webp')
})

test('trocar imagem grava na obra que o card mostra, não na escolhida para ver as imagens (Knuckles em dois filmes)', async () => {
  const { obraParaGravar } = await import('../src/utils/imagemPersonagem.js')
  const { personagensDoDublador } = await import('../src/utils/personagensDaObra.js')
  const sonic4 = { chave: 'filme:4', tipo: 'filme', id: 4, titulo: 'Sonic 4', atores: [{ id: 7, nome: 'Idris Elba', personagem: 'Knuckles (voz)', personagemImagem: 'https://wiki/logo.png' }] }
  const sonic3 = { chave: 'filme:3', tipo: 'filme', id: 3, titulo: 'Sonic 3', atores: [{ id: 7, nome: 'Idris Elba', personagem: 'Knuckles (voz)' }] }
  const [knuckles] = personagensDoDublador([sonic4, sonic3])
  assert.equal(knuckles.obra.chave, 'filme:4') // o card usa a imagem do Sonic 4
  const obras = knuckles.obras
  const escolhida = obras.find((o) => o.chave === 'filme:3') // o admin foi ver as imagens do Sonic 3
  assert.equal(obraParaGravar(knuckles, obras, escolhida).chave, 'filme:4')
  // card sem obra válida para gravar: usa a escolhida
  assert.equal(obraParaGravar({ obra: { chave: 'jogo:1' } }, obras, escolhida).chave, 'filme:3')
})

test('o card do dublador usa a melhor imagem do personagem, seja qual for o filme (a escolhida à mão ganha da wiki)', async () => {
  const { personagensDoDublador, fotoDoCard } = await import('../src/utils/personagensDaObra.js')
  const { pesoDaImagem } = await import('../src/utils/melhorImagem.js')
  const manual = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2Fmanual-filme-3-7.webp?alt=media'
  const manual2 = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2Fmanual-filme-5-7-envio.webp?alt=media'
  const wiki = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2Fknuckles.png?alt=media'
  assert.equal(pesoDaImagem(manual), 2)
  assert.equal(pesoDaImagem(manual2), 2)
  assert.equal(pesoDaImagem(wiki), 1)
  assert.equal(pesoDaImagem(''), 0)
  const obra = (n, img) => ({ chave: `filme:${n}`, tipo: 'filme', id: n, titulo: `Sonic ${n}`, atores: [{ id: 7, nome: 'Idris Elba', personagem: 'Knuckles (voz)', personagemImagem: img }] })

  // a da wiki vem primeiro, a escolhida em outro filme ganha (e o card abre esse filme)
  const [k] = personagensDoDublador([obra(4, wiki), obra(3, manual)])
  assert.equal(fotoDoCard(k), manual)
  assert.equal(k.obra.chave, 'filme:3')
  // empate (duas da wiki, ou duas escolhidas): fica a primeira
  assert.equal(personagensDoDublador([obra(4, wiki), obra(3, `${wiki}&b`)])[0].imagem, wiki)
  assert.equal(personagensDoDublador([obra(3, manual), obra(5, manual2)])[0].imagem, manual)
  // sem imagem nenhuma: segue o pôster
  assert.equal(personagensDoDublador([obra(4, null)])[0].imagem, null)
})

test('imagem da wiki de filme que ainda não lançou fica atrás da de filme lançado (o logo do Sonic 4)', async () => {
  const { personagensDoDublador } = await import('../src/utils/personagensDaObra.js')
  const { obraLancada, pesoDaImagem } = await import('../src/utils/melhorImagem.js')
  const agora = new Date('2026-11-24T12:00:00')
  assert.equal(obraLancada(2026, agora), true)
  assert.equal(obraLancada('2027-03-19', agora), false)
  assert.equal(obraLancada(null, agora), true)
  assert.equal(pesoDaImagem('https://wiki/x.png', { lancada: false }), 0.5)
  const ano = new Date().getFullYear()
  const obra = (n, img, a) => ({ chave: `filme:${n}`, tipo: 'filme', id: n, ano: a, titulo: `Sonic ${n}`, atores: [{ id: 7, nome: 'Idris Elba', personagem: 'Knuckles (voz)', personagemImagem: img }] })
  const [k] = personagensDoDublador([obra(4, 'https://wiki/logo.png', ano + 1), obra(3, 'https://wiki/knuckles.png', ano - 2)])
  assert.equal(k.imagem, 'https://wiki/knuckles.png')
  assert.equal(k.obra.chave, 'filme:3')
  // só a do filme futuro: ainda é melhor que nada
  assert.equal(personagensDoDublador([obra(4, 'https://wiki/logo.png', ano + 1)])[0].imagem, 'https://wiki/logo.png')
})

test('página do personagem: a melhor imagem entre as obras dos dubladores já abertos (mesmo papel e mesmo ator)', async () => {
  const { melhorRosto } = await import('../src/utils/rostoDoPersonagem.js')
  const ano = new Date().getFullYear()
  const manual = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2Fmanual-filme-3-7.webp?alt=media'
  const obras = [
    { chave: 'filme:3', atorId: '7', ano: ano - 2, personagem: 'Knuckles (voz)', personagemImagem: manual },
    { chave: 'filme:9', atorId: '99', ano: ano - 1, personagem: 'Knuckles', personagemImagem: 'https://wiki/outro.png' }, // outro ator
    { chave: 'serie:1', atorId: '7', ano: ano - 5, personagem: 'Heimdall / Knuckles', personagemImagem: 'https://wiki/heimdall.png', imagensPorPapel: { knuckles: 'https://wiki/k-serie.png' } },
  ]
  // a página do Sonic 4 (logo da wiki, filme futuro): a escolhida à mão no Sonic 3 ganha
  assert.equal(melhorRosto('Knuckles (voz)', { imagem: 'https://wiki/logo.png', ano: ano + 1 }, ['7'], obras), manual)
  // sem a escolhida: a do papel certo no crédito com dois papéis, não a do 1º papel
  assert.equal(melhorRosto('Knuckles', { imagem: null, ano }, [7], obras.slice(1)), 'https://wiki/k-serie.png')
  // nada do mesmo ator: fica a da própria obra
  assert.equal(melhorRosto('Knuckles', { imagem: 'https://wiki/a.png', ano }, ['5'], obras), 'https://wiki/a.png')
  assert.equal(melhorRosto('', { imagem: null }, ['7'], obras), null)
})

test('trocar imagem regrava o ator completo (só o id apagava o personagem do índice: o Carlton de Um Maluco no Pedaço)', async () => {
  const { atorParaGravar } = await import('../src/utils/imagemPersonagem.js')
  const elenco = [{ id: 169440, nome: 'Alfonso Ribeiro', foto: '/a.jpg', personagem: 'Carlton Banks' }]
  assert.deepEqual(atorParaGravar('169440', { elenco }), { id: 169440, nome: 'Alfonso Ribeiro', foto: '/a.jpg', personagem: 'Carlton Banks' })
  // fora do elenco do TMDB: o que a dublagem guardou
  assert.deepEqual(atorParaGravar('77', { elenco, credito: { nome: 'Fulano', personagem: 'Zé', foraDoElenco: true, lista: [] } }),
    { id: '77', nome: 'Fulano', foto: null, personagem: 'Zé', foraDoElenco: true })
  // nem elenco nem crédito: o card
  assert.deepEqual(atorParaGravar('77', { reserva: { atorNome: 'Fulano', atorFoto: '/f.jpg', nomeNaObra: 'Zé' } }),
    { id: '77', nome: 'Fulano', foto: '/f.jpg', personagem: 'Zé' })
  // nada: não grava (melhor que gravar vazio)
  assert.equal(atorParaGravar('77', { credito: { lista: [] } }), null)
  assert.equal(atorParaGravar('', { elenco }), null)
})

test('consertar: acha as entradas que ficaram sem o ator e sem o personagem', async () => {
  const { entradasSemAtor } = await import('../src/services/consertarPersonagens.js')
  const obras = [
    { chave: 'serie:1892', tipo: 'serie', id: 1892, titulo: 'Um Maluco no Pedaço', atorId: '169440', atorNome: '', personagem: null },
    { chave: 'serie:1892', tipo: 'serie', id: 1892, titulo: 'Um Maluco no Pedaço', atorId: '169440', atorNome: '', personagem: null }, // repetida
    { chave: 'serie:107365', tipo: 'serie', id: 107365, titulo: 'Bel-Air', atorId: '2487162', atorNome: 'Olly Sholotan', personagem: 'Carlton Banks' },
    { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Só o personagem', atorId: '5', atorNome: '', personagem: 'Fulano' },
    { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'Ator do app', atorId: 'mw-ze', atorNome: '', personagem: null },
  ]
  assert.deepEqual(entradasSemAtor(obras).map((o) => o.titulo), ['Um Maluco no Pedaço'])
})
