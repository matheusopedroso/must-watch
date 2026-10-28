/* Cartões de divulgação: números, textos e o que cada modelo leva (utils/cartaoDivulgacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FORMATOS, MODELOS, codigoValido, dadosDaDivulgacao, nomeDoArquivo, numeroDeDivulgacao, numerosDaBase, obrasDaVoz, posteresDoMosaico, preencher,
} from '@/utils/cartaoDivulgacao'

test('numeroDeDivulgacao: arredonda para baixo com "+", exato abaixo de 100', () => {
  assert.equal(numeroDeDivulgacao(12347), '12.300+')
  assert.equal(numeroDeDivulgacao(224), '220+')
  assert.equal(numeroDeDivulgacao(1000), '1.000+')
  assert.equal(numeroDeDivulgacao(87), '87')
  assert.equal(numeroDeDivulgacao(0), null)
  assert.equal(numeroDeDivulgacao(undefined), null)
})

test('numerosDaBase: títulos, vozes (o maior dos dois índices) e estúdios; zero sai', () => {
  assert.deepEqual(numerosDaBase({ cobertura: { obras: 12347, dubladores: 3100 }, dubladores: 3215, estudios: 224 }), [
    { valor: '12.300+', rotulo: 'TÍTULOS COM DUBLAGEM' },
    { valor: '3.200+', rotulo: 'VOZES BRASILEIRAS' },
    { valor: '220+', rotulo: 'ESTÚDIOS DE DUBLAGEM' },
  ])
  assert.deepEqual(numerosDaBase({ dubladores: 40 }), [{ valor: '40', rotulo: 'VOZES BRASILEIRAS' }])
  assert.deepEqual(numerosDaBase(), [])
})

test('pôsteres, obras da voz e {nome}', () => {
  assert.deepEqual(posteresDoMosaico([{ poster: '/a' }, { poster: '/a' }, { poster: null }, { poster: '/b' }]), ['/a', '/b'])
  assert.deepEqual(obrasDaVoz({ obras: [{ poster: '/p', personagem: 'Shrek' }, { poster: null }, { poster: '/q', titulo: 'Filme' }] }),
    [{ poster: '/p', personagem: 'Shrek' }, { poster: '/q', personagem: 'Filme' }])
  assert.equal(preencher('Com a voz de {nome}', { nome: 'Mauro Ramos' }), 'Com a voz de Mauro Ramos')
})

test('dadosDaDivulgacao: cada modelo leva o seu bloco; textos editados valem', () => {
  const app = dadosDaDivulgacao({ modelo: 'app', formato: 'story', posteres: ['/a', '/b'] })
  assert.equal(app.titulo, MODELOS[0].titulo)
  assert.deepEqual(app.tamanho, FORMATOS.story)
  assert.equal(app.recursos.length, 3)
  assert.deepEqual(app.posteres, ['/a', '/b'])
  assert.equal(app.dominio, 'mustwatch.com.br')

  const editado = dadosDaDivulgacao({ modelo: 'app', textos: { titulo: '  Novo   título ', chamada: '' } })
  assert.equal(editado.titulo, 'Novo título')
  assert.equal(editado.chamada, '')
  assert.equal(dadosDaDivulgacao({ modelo: 'app', textos: { titulo: ' ' } }), null) // sem título, não gera

  const numeros = [{ valor: '1', rotulo: 'A' }, { valor: '2', rotulo: 'B' }, { valor: '3', rotulo: 'C' }, { valor: '4', rotulo: 'D' }]
  assert.equal(dadosDaDivulgacao({ modelo: 'numeros', numeros }).numeros.length, 3)
  assert.equal(dadosDaDivulgacao({ modelo: 'numeros', numeros: [] }), null)

  const voz = { nome: 'Guilherme Briggs', foto: '/gb', obras: [{ poster: '/p', personagem: 'Buzz' }] }
  const v = dadosDaDivulgacao({ modelo: 'voz', formato: 'quadrado', voz })
  assert.equal(v.titulo, 'Guilherme Briggs')
  assert.equal(v.subtitulo, 'Uma voz, muitos personagens')
  assert.equal(app.subtitulo, '')
  assert.deepEqual(v.voz, { nome: 'Guilherme Briggs', foto: '/gb', obras: [{ poster: '/p', personagem: 'Buzz' }] })
  assert.equal(dadosDaDivulgacao({ modelo: 'voz', voz: null }), null)
  assert.equal(dadosDaDivulgacao({ modelo: 'inexistente', formato: 'x' }).modelo, 'app')
  assert.equal(nomeDoArquivo(v), 'must-watch-voz-guilherme-briggs-quadrado')
  assert.equal(nomeDoArquivo(app), 'must-watch-app-story')
})

test('convite: {para} com o primeiro nome (ou some), código válido e o link do QR', () => {
  assert.equal(preencher('{para}, seu convite chegou', null, { para: 'Ana Lima' }), 'Ana, seu convite chegou')
  assert.equal(preencher('{para}, seu convite chegou', null, { para: 'Ana, grupo de dublagem' }), 'Ana, seu convite chegou')
  assert.equal(preencher('{para}, seu convite chegou', null, { para: '' }), 'Seu convite chegou')
  assert.ok(codigoValido(' mw-abcd-efgh '))
  assert.ok(!codigoValido('MW-ABCD'))
  const c = dadosDaDivulgacao({ modelo: 'convite', formato: 'story', convite: { codigo: 'mw-abcd-efgh', para: 'Bia', link: 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH' } })
  assert.equal(c.titulo, 'Bia, seu convite chegou')
  assert.deepEqual(c.convite, { codigo: 'MW-ABCD-EFGH', link: 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH', endereco: 'mustwatch.com.br/entrar' })
  assert.equal(nomeDoArquivo(c), 'must-watch-convite-mw-abcd-efgh-story')
  assert.equal(dadosDaDivulgacao({ modelo: 'convite', convite: { codigo: 'errado', link: 'x' } }), null)
})

test('uma voz: personagens sem repetir, atores diferentes primeiro, busca sem acento', async () => {
  const { obrasParaEscolher, escolhaInicialDeObras, buscarVozes } = await import('@/utils/cartaoDivulgacao')
  const obras = obrasParaEscolher([
    { chave: 'filme:1', titulo: 'Toy Story', poster: '/a', personagem: 'Buzz', atorId: 10 },
    { chave: 'filme:2', titulo: 'Toy Story 2', poster: '/b', personagem: 'Buzz', atorId: 10 },
    { chave: 'filme:2', titulo: 'Toy Story 2', poster: '/b', personagem: 'buzz', atorId: 10 }, // mesmo papel, mesma obra
    { chave: 'filme:3', titulo: 'Sem pôster', poster: null, personagem: 'X', atorId: 11 },
    { chave: 'filme:4', titulo: 'Shrek', poster: '/c', personagem: 'Burro', atorId: 12 },
    { chave: 'filme:5', titulo: 'Sem papel', poster: '/d', personagem: '', atorId: 13 },
  ])
  assert.deepEqual(obras.map((o) => o.chave), ['filme:1', 'filme:2', 'filme:4'])
  assert.deepEqual(escolhaInicialDeObras(obras, 2), ['filme:1|Buzz', 'filme:4|Burro'])
  const lista = [{ id: 1, nome: 'Guilherme Briggs', obras: 300 }, { id: 2, nome: 'Ângela Bonatti', obras: 50 }, { id: 3, nome: 'Briggs Júnior', obras: 2 }]
  assert.deepEqual(buscarVozes(lista, 'briggs').map((d) => d.id), [3, 1]) // começa com o termo vem antes
  assert.deepEqual(buscarVozes(lista, 'angela').map((d) => d.id), [2])
  assert.deepEqual(buscarVozes(lista, 'b'), [])
})

test('dublagens de um título: estúdio, ano e as primeiras vozes de cada versão', async () => {
  const { versoesDoCartao, dadosDaDivulgacao } = await import('@/utils/cartaoDivulgacao')
  const versoes = [{ id: 'v1', estudio: 'Megassom', ano: '1995' }, { id: 'v2', estudio: 'Double Sound / (1ª-2ª Temporada)', ano: '1998' }]
  const atores = {
    10: { lista: [{ nome: 'Nelson Machado', foto: '/nelson.jpg', versoes: ['v1'] }, { nome: 'Marcelo Coutinho', versoes: ['v2'] }] },
    11: { lista: [{ nome: 'Fulana', versoes: ['v1', 'v2'] }] },
    99: { lista: [{ nome: 'Fora do elenco', versoes: ['v1'] }] },
  }
  const elenco = [{ id: 10, nome: 'Chris Sarandon', personagem: 'Jack Skellington', foto: '/chris.jpg' }, { id: 11, nome: 'Catherine O\'Hara', personagem: 'Sally' }, { id: 12, nome: 'Sem voz', personagem: 'X' }]
  const r = versoesDoCartao({ atores, elenco, versoes })
  assert.deepEqual(r, [
    { id: 'v1', estudio: 'Megassom', ano: '1995', linhas: [{ personagem: 'Jack Skellington', dublador: 'Nelson Machado', foto: '/nelson.jpg', fotoPersonagem: '/chris.jpg', pessoaId: 'mw-nelson-machado' }, { personagem: 'Sally', dublador: 'Fulana', foto: null, fotoPersonagem: null, pessoaId: 'mw-fulana' }] },
    { id: 'v2', estudio: 'Double Sound', ano: '1998', linhas: [{ personagem: 'Jack Skellington', dublador: 'Marcelo Coutinho', foto: null, fotoPersonagem: '/chris.jpg', pessoaId: 'mw-marcelo-coutinho' }, { personagem: 'Sally', dublador: 'Fulana', foto: null, fotoPersonagem: null, pessoaId: 'mw-fulana' }] },
  ])
  assert.deepEqual(versoesDoCartao({ atores, elenco, versoes: [versoes[0]] }), []) // uma dublagem só
  const d = dadosDaDivulgacao({ modelo: 'versoes', obra: { titulo: 'O Estranho Mundo de Jack', ano: '1993', poster: '/j', versoes: r } })
  assert.equal(d.titulo, 'O Estranho Mundo de Jack')
  assert.equal(d.subtitulo, '2 dublagens brasileiras')
  // o subtítulo também se edita (e pode ficar vazio)
  assert.equal(dadosDaDivulgacao({ modelo: 'versoes', textos: { subtitulo: '' }, obra: { titulo: 'X', versoes: r } }).subtitulo, '')
  assert.equal(d.obra.versoes.length, 2)
  assert.equal(dadosDaDivulgacao({ modelo: 'versoes', obra: null }), null)
})

test('lista de espera: QR curto com o canal (/convite/tiktok) e sem código', async () => {
  const { linkDaLista } = await import('@/utils/cartaoDivulgacao')
  assert.equal(linkDaLista('Instagram'), 'https://mustwatch.com.br/convite/instagram')
  assert.equal(linkDaLista('Grupo de Dublagem!'), 'https://mustwatch.com.br/convite/grupo-de-dublagem')
  assert.equal(linkDaLista(''), 'https://mustwatch.com.br/convite')
  const l = dadosDaDivulgacao({ modelo: 'lista', canal: 'tiktok' })
  assert.deepEqual(l.lista, { link: 'https://mustwatch.com.br/convite/tiktok', endereco: 'mustwatch.com.br' })
  assert.equal(l.convite, null)
  assert.equal(dadosDaDivulgacao({ modelo: 'app' }).lista, null)
})

test('carrossel: ordem fixa, numerado, só feed ou quadrado; o que falta fica de fora', async () => {
  const { slidesDoCarrossel, legendaDoCarrossel } = await import('@/utils/cartaoDivulgacao')
  const numeros = [{ valor: '12.300+', rotulo: 'TÍTULOS COM DUBLAGEM' }]
  const voz = { nome: 'Guilherme Briggs', foto: '/gb', obras: [{ poster: '/p', personagem: 'Buzz' }] }
  // escolhidos fora de ordem: o post sai na ordem da história
  const { slides, pulados } = slidesDoCarrossel({ escolhidos: ['lista', 'voz', 'app', 'numeros'], formato: 'story', posteres: ['/a'], numeros, voz })
  assert.deepEqual(slides.map((s) => s.modelo), ['app', 'numeros', 'voz', 'lista'])
  assert.deepEqual(pulados, [])
  assert.ok(slides.every((s) => s.formato === 'feed')) // story não tem carrossel
  assert.deepEqual(slides.map((s) => s.pagina), [1, 2, 3, 4].map((atual) => ({ atual, total: 4 })))
  assert.deepEqual(slides[2].posteres, ['/p']) // a voz usa os pôsteres dela
  assert.equal(nomeDoArquivo(slides[1]), 'must-watch-carrossel-2-de-4-numeros-feed')

  const semDados = slidesDoCarrossel({ escolhidos: ['app', 'numeros', 'voz', 'versoes', 'lista'], formato: 'quadrado' })
  assert.deepEqual(semDados.slides.map((s) => s.modelo), ['app', 'lista'])
  assert.deepEqual(semDados.pulados, ['numeros', 'voz', 'versoes'])
  assert.deepEqual(semDados.slides[1].pagina, { atual: 2, total: 2 })
  // um slide só não é carrossel: sem número no canto
  assert.equal(slidesDoCarrossel({ escolhidos: ['app'] }).slides[0].pagina, null)

  const legenda = legendaDoCarrossel({ slides, numeros, voz })
  assert.match(legenda, /12\.300\+ títulos com dublagem/)
  assert.match(legenda, /personagens de Guilherme Briggs/)
  assert.match(legenda, /pelo QR ou pelo link da bio/)
  assert.match(legenda, /#guilhermebriggs/)
  assert.doesNotMatch(legendaDoCarrossel({ slides: slides.slice(0, 1) }), /QR/)
})

test('prévia do link: formato só da voz (1200x630); em outro modelo volta para o feed', async () => {
  const { formatosDoModelo } = await import('@/utils/cartaoDivulgacao')
  assert.ok(formatosDoModelo('voz').link)
  assert.equal(formatosDoModelo('app').link, undefined)
  assert.deepEqual([FORMATOS.link.largura, FORMATOS.link.altura], [1200, 630])
  assert.equal(dadosDaDivulgacao({ modelo: 'app', formato: 'link' }).formato, 'feed')
  const voz = { nome: 'Glauco Marques', foto: null, obras: [{ chave: 'serie:1', titulo: 'Bob Esponja', poster: '/b.jpg', personagem: 'Lula Molusco' }] }
  const d = dadosDaDivulgacao({ modelo: 'voz', formato: 'link', voz })
  assert.equal(d.formato, 'link')
  assert.deepEqual(d.tamanho, FORMATOS.link)
})

test('um estúdio: nome e números no subtítulo, títulos na grade, logo no canto; sem título com pôster não monta', async () => {
  const { dadosDaDivulgacao, preencher, nomeDoArquivo } = await import('@/utils/cartaoDivulgacao')
  const estudio = {
    id: 'delart', nome: 'Delart', logo: 'https://x/logo.webp', titulos: 1234, vozes: 456,
    obras: [{ titulo: 'Shrek', poster: '/s.jpg' }, { titulo: 'Sem pôster', poster: null }, { titulo: 'Toy Story', poster: '/t.jpg' }],
  }
  const d = dadosDaDivulgacao({ modelo: 'estudio', estudio })
  assert.equal(d.titulo, 'Delart')
  assert.equal(d.subtitulo, '1.200+ títulos · 450+ vozes')
  assert.deepEqual(d.estudio.obras, [{ poster: '/s.jpg', personagem: 'Shrek' }, { poster: '/t.jpg', personagem: 'Toy Story' }])
  assert.equal(d.estudio.logo, 'https://x/logo.webp')
  assert.equal(d.voz, null)
  assert.equal(nomeDoArquivo(d), 'must-watch-estudio-delart-feed')
  // número que falta sai com o pedaço dele
  assert.equal(preencher('{titulos} títulos · {vozes} vozes', null, null, null, { titulos: 80 }), '80 títulos')
  assert.equal(preencher('{titulos} títulos · {vozes} vozes', null, null, null, { vozes: 12 }), '12 vozes')
  assert.equal(dadosDaDivulgacao({ modelo: 'estudio', estudio: { nome: 'X', obras: [] } }), null)
  // os outros modelos não mudam com um estúdio por perto
  assert.equal(dadosDaDivulgacao({ modelo: 'app', estudio }).estudio, null)
})

test('títulos do estúdio: só com pôster, os de mais vozes primeiro, no empate os mais novos', async () => {
  const { titulosDoEstudio } = await import('@/utils/cartaoDivulgacao')
  const obras = [
    { chave: 'filme:1', titulo: 'Antigo', poster: '/a.jpg', ano: '1990' },
    { chave: 'filme:2', titulo: 'Novo', poster: '/n.jpg', ano: '2024' },
    { chave: 'filme:3', titulo: 'Elenco grande', poster: '/e.jpg', ano: '2001' },
    { chave: 'filme:4', titulo: 'Sem pôster', poster: null, ano: '2025' },
  ]
  const dubladores = [{ obras: ['filme:3', 'filme:1'] }, { obras: ['filme:3'] }, { obras: ['filme:2'] }]
  assert.deepEqual(titulosDoEstudio(obras, dubladores).map((o) => [o.titulo, o.vozes]), [['Elenco grande', 2], ['Novo', 1], ['Antigo', 1]])
})
