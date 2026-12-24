/* Importação da Dublagem Wiki: quem é qual ator do elenco e se a página é a da obra (utils/correspondenciaWiki.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nomeLatino } from '@/utils/nomeLatino'
import { atorDaLinha, avaliarPagina, comoCasou, completarNomesDoElenco, mesmoNomeDeAtor, mesmoPersonagem, nomeForaDoLatim, nomesLatinos, ordenarCandidatas, tituloDaPagina } from '@/utils/correspondenciaWiki'

test('mesmoNomeDeAtor: inicial do meio, sobrenome junto; só o primeiro nome não basta', () => {
  assert.equal(mesmoNomeDeAtor('Richard Castellano', 'Richard S. Castellano'), true)
  assert.equal(mesmoNomeDeAtor('Robert De Niro', 'Robert DeNiro'), true)
  assert.equal(mesmoNomeDeAtor('Talía Shire', 'Talia Shire'), true)
  assert.equal(mesmoNomeDeAtor('Talia Shire', 'Talia Rose Coppola'), false)
  assert.equal(mesmoNomeDeAtor('Cher', 'Cher Lloyd'), false)
  assert.equal(mesmoNomeDeAtor('', 'Al Pacino'), false)
})

test('mesmoPersonagem: um dentro do outro com 2+ palavras', () => {
  assert.equal(mesmoPersonagem('Vito Corleone', 'Don Vito Corleone'), true)
  assert.equal(mesmoPersonagem('Policial', 'Policial 2'), false)
  assert.equal(mesmoPersonagem('Kay Adams', 'Kay Adams-Corleone'), true)
})

test('atorDaLinha: nome, outro nome da célula, nome escrito diferente e por último o personagem', () => {
  const elenco = [
    { id: 1, nome: 'Marlon Brando', personagem: 'Don Vito Corleone' },
    { id: 2, nome: 'Richard S. Castellano', personagem: 'Clemenza' },
    { id: 3, nome: 'Al Lettieri', personagem: 'Sollozzo' },
    { id: 4, nome: 'Danny Elfman', personagem: 'Jack Skellington (singing voice)' },
  ]
  assert.equal(atorDaLinha({ original: 'Marlon Brando', personagem: 'Vito' }, elenco).id, 1)
  assert.equal(atorDaLinha({ original: 'Richard Castellano', personagem: 'Peter Clemenza' }, elenco).id, 2)
  assert.equal(atorDaLinha({ original: 'Chris Sarandon', originais: ['Chris Sarandon', 'Danny Elfman'], personagem: 'Jack' }, elenco).id, 4)
  assert.equal(atorDaLinha({ original: 'Outro Ator', personagem: 'Vito Corleone' }, elenco).id, 1)
  assert.equal(atorDaLinha({ original: 'Ninguém', personagem: 'Garçom' }, elenco), null)
})

test('tituloDaPagina e ordenarCandidatas: o título igual vem antes da continuação', () => {
  assert.deepEqual(tituloDaPagina('O Rei Leão (2019)'), { base: 'o rei leao', ano: '2019' })
  assert.deepEqual(tituloDaPagina('Heroes (série)'), { base: 'heroes', ano: null })
  const busca = [{ titulo: 'O Poderoso Chefão: Parte II' }, { titulo: 'Trilogia O Poderoso Chefão' }, { titulo: 'O Poderoso Chefão (filme)' }]
  assert.deepEqual(ordenarCandidatas(busca, ['O Poderoso Chefão', 'The Godfather']).map((c) => c.titulo),
    ['O Poderoso Chefão (filme)', 'O Poderoso Chefão: Parte II', 'Trilogia O Poderoso Chefão'])
})

test('avaliarPagina: a continuação com elenco em comum não serve; título e ano dão certeza', () => {
  const parteUm = { titulos: ['O Poderoso Chefão', 'The Godfather'], ano: '1972' }
  // a página da Parte II tem Al Pacino, Diane Keaton, Talia Shire, Robert Duvall…
  const parteDois = avaliarPagina({ titulo: 'O Poderoso Chefão: Parte II', tituloOriginal: 'The Godfather Part II', ano: '1974', casados: 6 }, parteUm)
  assert.equal(parteDois.contradiz, true)
  assert.equal(parteDois.confiavel, false)
  const certa = avaliarPagina({ titulo: 'O Poderoso Chefão', tituloOriginal: 'The Godfather', ano: '1972', casados: 4 }, parteUm)
  assert.deepEqual([certa.confiavel, certa.certeza, certa.pontos], [true, true, 13])
  // remake: mesmo título, outro ano e ninguém do elenco
  assert.equal(avaliarPagina({ titulo: 'O Rei Leão', ano: '1994', casados: 0 }, { titulos: ['O Rei Leão'], ano: '2019' }).confiavel, false)
  // ano no título da página vale como o do infobox
  assert.equal(avaliarPagina({ titulo: 'O Rei Leão (2019)', casados: 1 }, { titulos: ['O Rei Leão'], ano: '2019' }).certeza, true)
  // sem ano de um dos lados: segue a regra do elenco
  assert.equal(avaliarPagina({ titulo: 'Outra', casados: 3 }, { titulos: ['Uma'] }).confiavel, true)
  assert.equal(avaliarPagina({ titulo: 'Outra', casados: 2 }, { titulos: ['Uma'] }).confiavel, false)
})

test('remake de mesmo nome: a página da outra versão não serve, mesmo com os mesmos personagens', async () => {
  const { comoCasou } = await import('@/utils/correspondenciaWiki')
  const aladdin2019 = { titulos: ['Aladdin'], ano: '2019' }
  // a página da animação de 1992: casa "Jasmine", "Jafar", "Gênio"… só pelo personagem
  const animacao = avaliarPagina({ titulo: 'Aladdin', ano: '1992', casados: 5, porNome: 0 }, aladdin2019)
  assert.equal(animacao.contradiz, true)
  assert.equal(animacao.confiavel, false)
  // a página certa (com ano no título)
  const certa = avaliarPagina({ titulo: 'Aladdin (2019)', casados: 5, porNome: 4 }, aladdin2019)
  assert.equal(certa.certeza, true)
  assert.ok(certa.pontos > animacao.pontos)
  // página sem ano nenhum, só o título e personagens: não basta
  assert.equal(avaliarPagina({ titulo: 'Aladdin', casados: 5, porNome: 0 }, aladdin2019).confiavel, false)
  assert.equal(avaliarPagina({ titulo: 'Aladdin', casados: 5, porNome: 1 }, aladdin2019).confiavel, true)
  // mesma obra com o ano da wiki diferente (ano da dublagem, relançamento): 2+ atores pelo nome provam
  const mesmaObra = avaliarPagina({ titulo: 'O Mágico de Oz', ano: '1946', casados: 4, porNome: 3 }, { titulos: ['O Mágico de Oz'], ano: '1939' })
  assert.equal(mesmaObra.contradiz, false)
  assert.equal(mesmaObra.confiavel, true)
  // com o ano conferindo, o personagem continua valendo (séries com nomes escritos diferente)
  assert.equal(avaliarPagina({ titulo: 'Dragon Ball Z', ano: '1989', casados: 2, porNome: 0 }, { titulos: ['Dragon Ball Z'], ano: '1989' }).confiavel, true)

  const elenco = [{ id: 1, nome: 'Will Smith', personagem: 'Genie' }, { id: 2, nome: 'Naomi Scott', personagem: 'Jasmine' }]
  assert.deepEqual((({ ator, como }) => ({ ator, como }))(comoCasou({ original: 'Naomi Scott', personagem: 'Princesa' }, elenco)), { ator: elenco[1], como: 'nome' })
  assert.deepEqual((({ ator, como }) => ({ ator, como }))(comoCasou({ original: 'Linda Larkin', personagem: 'Jasmine' }, elenco)), { ator: elenco[1], como: 'personagem' })
  assert.deepEqual((({ ator, como }) => ({ ator, como }))(comoCasou({ original: 'Ninguém', personagem: 'Iago' }, elenco)), { ator: null, como: null })
})

test('nomes prováveis da página e a ordem: "Título (ano)" vem antes da outra versão', async () => {
  const { titulosProvaveis } = await import('@/utils/correspondenciaWiki')
  assert.deepEqual(titulosProvaveis(['Aladdin', 'Aladdin'], 2019, 'filme'), ['Aladdin (2019)', 'Aladdin (filme de 2019)', 'Aladdin (filme)'])
  assert.deepEqual(titulosProvaveis(['Duna', 'Dune'], '2021'), ['Duna (2021)', 'Duna (filme de 2021)', 'Duna (filme)', 'Dune (2021)', 'Dune (filme de 2021)', 'Dune (filme)'])
  assert.deepEqual(titulosProvaveis(['The Office'], null, 'serie'), ['The Office (série)'])
  assert.deepEqual(titulosProvaveis([]), [])
  // a busca trouxe a animação primeiro; a de 2019 passa para a frente
  const ordem = ordenarCandidatas([{ titulo: 'Aladdin' }, { titulo: 'Aladdin e os 40 Ladrões' }, { titulo: 'Aladdin (filme de 2019)' }], ['Aladdin'], 2019)
  assert.deepEqual(ordem.map((c) => c.titulo), ['Aladdin (filme de 2019)', 'Aladdin', 'Aladdin e os 40 Ladrões'])
  // sem o ano da obra, a ordem é a de antes
  assert.deepEqual(ordenarCandidatas([{ titulo: 'Aladdin (filme de 2019)' }, { titulo: 'Aladdin' }], ['Aladdin']).map((c) => c.titulo), ['Aladdin (filme de 2019)', 'Aladdin'])
})

test('nome em outro alfabeto: ordem japonesa, vogal longa e os outros nomes do TMDB', () => {
  assert.equal(nomeForaDoLatim('朝倉あき'), true)
  assert.equal(nomeForaDoLatim('김태리'), true)
  assert.equal(nomeForaDoLatim('Takaya Kamikawa'), false)
  assert.equal(nomeForaDoLatim(''), false)
  assert.deepEqual(nomesLatinos(['あさくら あき', 'Aki Asakura', 'Asakura Aki', 'Aki Asakura', '朝倉亜紀', null]), ['Aki Asakura', 'Asakura Aki'])
  // sobrenome primeiro e vogal longa
  assert.equal(mesmoNomeDeAtor('Asakura Aki', 'Aki Asakura'), true)
  assert.equal(mesmoNomeDeAtor('Kengo Kôra', 'Kengo Koura'), true)
  assert.equal(mesmoNomeDeAtor('Kôra Kengo', 'Kengo Kora'), true)
  assert.equal(mesmoNomeDeAtor('Aki Asakura', 'Aki Tanaka'), false)
  // "(voz)" do TMDB não atrapalha o personagem
  assert.equal(mesmoPersonagem('Sutemaru (voz)', 'Sutemaru'), true)
  const elenco = [
    { id: 1, nome: '朝倉あき', personagem: 'The Princess Kaguya (voz)', outrosNomes: ['Aki Asakura'] },
    { id: 2, nome: '地井武男', personagem: 'Sanuki no Miyatsuko (voz)', outrosNomes: ['Chii Takeo'] },
  ]
  assert.deepEqual((({ ator, como }) => ({ ator, como }))(comoCasou({ original: 'Aki Asakura', personagem: 'Princesa Kaguya' }, elenco)), { ator: elenco[0], como: 'nome' })
  assert.equal(comoCasou({ original: 'Takeo Chii', personagem: 'Okina, o Cortador de Bambu' }, elenco).ator?.id, 2)
})

test('completarNomesDoElenco: só busca quando falta casar, só quem tem nome em outro alfabeto, uma vez', async () => {
  const pedidos = []
  const buscar = async (id) => { pedidos.push(id); return { 11: ['Aki Asakura', 'あさくら あき'], 12: [] }[id] }
  const elenco = [{ id: 11, nome: '朝倉あき' }, { id: 12, nome: '高畑淳子' }, { id: 13, nome: 'Takaya Kamikawa' }]
  // tudo casou pelo nome: nenhuma consulta
  assert.equal(await completarNomesDoElenco([{ original: 'Takaya Kamikawa' }], elenco, buscar), false)
  assert.deepEqual(pedidos, [])
  const linhas = [{ original: 'Aki Asakura', personagem: 'Princesa Kaguya' }, { original: 'Takaya Kamikawa' }]
  assert.equal(await completarNomesDoElenco(linhas, elenco, buscar), true)
  assert.deepEqual(pedidos, [11, 12]) // o de nome latino não é consultado
  assert.deepEqual(elenco[0].outrosNomes, ['Aki Asakura'])
  assert.deepEqual(elenco[1].outrosNomes, [])
  assert.equal(comoCasou(linhas[0], elenco).ator.id, 11)
  // de novo (outra página, a prévia): nada a consultar
  await completarNomesDoElenco([{ original: 'Ninguém' }], elenco, buscar)
  assert.deepEqual(pedidos, [11, 12])
})

test('nomeLatino: só para nome em outro alfabeto, o primeiro latino do TMDB', () => {
  assert.equal(nomeLatino('朝倉あき', ['あさくら あき', 'Aki Asakura', 'Asakura Aki']), 'Aki Asakura')
  assert.equal(nomeLatino('朝倉あき', ['朝倉亜紀']), null)
  assert.equal(nomeLatino('Takaya Kamikawa', ['上川隆也']), null)
  assert.equal(nomeLatino('김태리', null), null)
})

/* ficha colada com o personagem à esquerda, elenco do TMDB com tratamento em inglês (O Caso Chompoo) */
test('personagem: sem o tratamento do TMDB e com uma letra de diferença, só quando é um só', async () => {
  const { atorPeloPersonagem, semTratamento } = await import('@/utils/correspondenciaWiki')
  const elenco = [
    { id: 1, nome: 'Tanawat Tantiwaleeawat', personagem: 'Uncle Phol' },
    { id: 2, nome: 'Karin Sirirungnapat', personagem: 'Nong Chompoo' },
    { id: 3, nome: 'Sirisawat Kaewdam', personagem: 'Aunt Taen' },
    { id: 4, nome: 'Laksanayaporn Sriutta', personagem: 'Aunt Thon' },
    { id: 5, nome: 'Phetkasem Suriyawongwongsa', personagem: 'Anamai' },
    { id: 8, nome: 'Sutree Chanachai', personagem: 'Uncle Mok' },
    { id: 10, nome: 'Werawat Jumroensarn', personagem: 'Monk Boonma' },
    { id: 11, nome: 'Panya Khamchanwong', personagem: 'Forest Officer 1' },
    { id: 14, nome: 'Boonsong Koetdat', personagem: 'Police 1' },
  ]
  const id = (nome) => atorPeloPersonagem(nome, elenco)?.id ?? null
  assert.equal(id('Phol'), 1)
  assert.equal(id('Anamai'), 5)
  assert.equal(id('Taen'), 3)
  assert.equal(id('Mok'), 8)
  assert.equal(id('Thorn'), 4) // "Aunt Thon": uma letra
  assert.equal(id('Chompoo'), 2)
  assert.equal(id('Kittisak'), null) // não está no elenco do TMDB
  assert.equal(id('Mak'), null) // nome curto: uma letra não basta
  assert.equal(id('Policial 1'), null) // só o número não casa

  assert.equal(semTratamento('Uncle Phol'), 'phol')
  assert.equal(semTratamento('Officer'), 'officer')
  assert.equal(semTratamento('Policial 2'), 'policial 2')
  assert.equal(semTratamento('Tia Zélia (voz)'), 'zelia')
})

test('personagem: dois candidatos parecidos não casam (sem chute)', async () => {
  const { atorPeloPersonagem } = await import('@/utils/correspondenciaWiki')
  const elenco = [{ id: 1, personagem: 'Uncle Phol' }, { id: 2, personagem: 'Father Phol' }]
  assert.equal(atorPeloPersonagem('Phol', elenco), null)
  // o igual ganha do parecido
  assert.equal(atorPeloPersonagem('Phol', [...elenco, { id: 3, personagem: 'Phol' }])?.id, 3)
  // "Simba" e "Young Simba": o igual ganha
  assert.equal(atorPeloPersonagem('Simba', [{ id: 4, personagem: 'Young Simba' }, { id: 5, personagem: 'Simba' }])?.id, 5)
})

test('comoCasou: diz o jeito e como está no TMDB; o rótulo da prévia pede conferência no parecido', async () => {
  const { comoCasou, peloPersonagem, rotuloDoCasamento } = await import('@/utils/correspondenciaWiki')
  const elenco = [
    { id: 1, nome: 'Richard S. Castellano', personagem: 'Clemenza' },
    { id: 2, nome: '朝倉あき', outrosNomes: ['Aki Asakura'], personagem: 'Kaguya' },
    { id: 3, nome: 'Tanawat Tantiwaleeawat', personagem: 'Uncle Phol' },
    { id: 4, nome: 'Laksanayaporn Sriutta', personagem: 'Aunt Thon' },
  ]
  const so = ({ como, jeito, noTmdb }) => ({ como, jeito, noTmdb })
  assert.deepEqual(so(comoCasou({ original: 'Richard S. Castellano' }, elenco)), { como: 'nome', jeito: 'igual', noTmdb: null })
  assert.deepEqual(so(comoCasou({ original: 'Richard Castellano' }, elenco)), { como: 'nome', jeito: 'grafia', noTmdb: 'Richard S. Castellano' })
  assert.deepEqual(so(comoCasou({ original: 'Aki Asakura' }, elenco)), { como: 'nome', jeito: 'outro-nome', noTmdb: 'Aki Asakura' })
  assert.deepEqual(so(peloPersonagem('Phol', elenco)), { como: 'personagem', jeito: 'sem-tratamento', noTmdb: 'Uncle Phol' })
  assert.deepEqual(so(peloPersonagem('Thorn', elenco)), { como: 'personagem', jeito: 'parecido', noTmdb: 'Aunt Thon' })
  assert.deepEqual(so(comoCasou({ original: 'Ninguém', personagem: 'Iago' }, elenco)), { como: null, jeito: null, noTmdb: null })

  assert.deepEqual(rotuloDoCasamento({ como: 'personagem', jeito: 'parecido', noTmdb: 'Aunt Thon' }), { texto: 'Personagem parecido, confira: “Aunt Thon” no TMDB', conferir: true })
  assert.deepEqual(rotuloDoCasamento({ como: 'personagem', jeito: 'sem-tratamento', noTmdb: 'Uncle Phol' }), { texto: 'Pelo personagem: “Uncle Phol” no TMDB', conferir: false })
  assert.equal(rotuloDoCasamento({ como: 'nome', jeito: 'igual' }).texto, 'Pelo nome do ator')
  assert.equal(rotuloDoCasamento({}), null)
})

test('importação automática: o personagem "parecido" fica de fora; o resto segue as regras de antes', async () => {
  const { linhasSeguras } = await import('@/utils/correspondenciaWiki')
  const linhas = [
    { id: 1, situacao: 'novo', como: 'nome', jeito: 'igual' },
    { id: 2, situacao: 'novo', como: 'personagem', jeito: 'sem-tratamento' },
    { id: 3, situacao: 'novo', como: 'personagem', jeito: 'parecido' },
    { id: 4, situacao: 'igual', como: 'nome', jeito: 'igual' },
  ]
  assert.deepEqual(linhasSeguras({ linhas }, true).map((l) => l.id), [1, 2])
  assert.deepEqual(linhasSeguras({ linhas }, false).map((l) => l.id), [1])
})

test('linhasSeguras sem o ano: com 3+ atores casados pelo NOME a ficha é da obra, e o "pelo personagem" também entra (18/12/2026)', async () => {
  const { linhasSeguras, PROVA_PELO_NOME } = await import('@/utils/correspondenciaWiki')
  assert.equal(PROVA_PELO_NOME, 3)
  const porNome = (id, situacao = 'novo') => ({ id, situacao, como: 'nome', jeito: 'igual' })
  const peloPersonagem = { id: 9, situacao: 'novo', como: 'personagem', jeito: 'sem-tratamento' }
  const parecido = { id: 10, situacao: 'novo', como: 'personagem', jeito: 'parecido' }
  // Um Time Muito Louco (DubLanet, sem ano no tópico): 8 do elenco pelo nome — Omar Epps entra pelo personagem
  const provada = [porNome(1), porNome(2, 'igual'), porNome(3, 'igual'), peloPersonagem, parecido]
  assert.deepEqual(linhasSeguras({ linhas: provada }, false).map((l) => l.id), [1, 9])
  // só 2 pelo nome: pode ser o remake de mesmo nome — o personagem continua de fora
  assert.deepEqual(linhasSeguras({ linhas: [porNome(1), porNome(2), peloPersonagem] }, false).map((l) => l.id), [1, 2])
})

test('casarLinha: na ficha a ordem ator/personagem pode vir trocada; na wiki não troca', async () => {
  const { casarLinha, rotuloDoCasamento } = await import('@/utils/correspondenciaWiki')
  const elenco = [{ id: 20, nome: 'Novo Ator', personagem: 'Kittisak' }, { id: 1, nome: 'Tanawat Tantiwaleeawat', personagem: 'Uncle Phol' }]
  // "Kittisak (Novo Ator)": o parêntese é o ator
  const trocada = casarLinha({ original: 'Kittisak', personagem: 'Novo Ator' }, elenco, { ficha: true })
  assert.deepEqual([trocada.ator?.id, trocada.como], [20, 'nome'])
  // "Uncle Phol – Tanawat…": idem com o traço
  assert.equal(casarLinha({ original: 'Uncle Phol', personagem: 'Tanawat Tantiwaleeawat' }, elenco, { ficha: true }).ator?.id, 1)
  // a tabela da wiki tem colunas certas: não troca
  assert.equal(casarLinha({ original: 'Kittisak', personagem: 'Novo Ator' }, [{ id: 20, nome: 'Novo Ator', personagem: 'Outro' }], { ficha: false }).ator, null)
  assert.equal(rotuloDoCasamento({ como: 'escolha', jeito: 'manual' }).texto, 'Escolhido por você')
  assert.equal(rotuloDoCasamento({ como: 'escolha', jeito: 'lembrada' }).texto, 'Escolhido por você numa importação anterior')
})

test('personagem: "Mãe do X", "Pai da X", "X\'s Mom", "Friend of X" não são o X (Vidas Passadas, pelo corpus)', () => {
  assert.equal(mesmoPersonagem('Mãe do Hae Sung', 'Hae Sung'), false)
  assert.equal(mesmoPersonagem('Pai da Nora Moon', 'Nora Moon'), false)
  assert.equal(mesmoPersonagem("Hae Sung's Mom", 'Hae Sung'), false)
  assert.equal(mesmoPersonagem('Friend of Hae Sung', 'Hae Sung'), false)
  // o mesmo personagem com algo a mais continua casando
  assert.equal(mesmoPersonagem('Young Hae Sung', 'Hae Sung'), true)
  assert.equal(mesmoPersonagem('Anakin Skywalker / Darth Vader', 'Darth Vader'), true)
})

test('linhasForaDoElencoSeguras: o lote só aceita o ator achado fora do elenco com a página provada pelo elenco', async () => {
  const { linhasForaDoElencoSeguras } = await import('@/utils/correspondenciaWiki')
  const doElenco = (n) => ({ como: 'nome', jeito: null, situacao: 'novo', ator: { id: n } })
  const fora = { como: 'nome', jeito: 'fora-do-elenco', situacao: 'novo', ator: { id: 99, foraDoElenco: true } }
  const semAtor = { como: null, situacao: 'sem-ator', ator: null }
  const provada = { linhas: [doElenco(1), doElenco(2), doElenco(3), semAtor] } // 3 pelo nome: PROVA_PELO_NOME
  const comFora = { linhas: [doElenco(1), doElenco(2), doElenco(3), fora] }
  assert.deepEqual(linhasForaDoElencoSeguras(comFora, provada, false), [fora])
  // a página não provada (2 nomes, sem o ano): nada de fora do elenco
  const fraca = { linhas: [doElenco(1), doElenco(2), semAtor] }
  assert.deepEqual(linhasForaDoElencoSeguras(comFora, fraca, false), [])
  // com o ano batendo, basta um ator do elenco
  assert.deepEqual(linhasForaDoElencoSeguras(comFora, { linhas: [doElenco(1), semAtor] }, true), [fora])
  // sem ninguém do elenco, nem com o ano
  assert.deepEqual(linhasForaDoElencoSeguras(comFora, { linhas: [semAtor] }, true), [])
  // homônimo, voz que já existe (soma/igual) e "parecido" ficam de fora
  const outros = { linhas: [{ ...fora, jeito: 'homonimo' }, { ...fora, situacao: 'soma' }, { ...fora, situacao: 'igual' }] }
  assert.deepEqual(linhasForaDoElencoSeguras(outros, provada, false), [])
})

test('linhasForaDoElencoSeguras: a pessoa achada que é DUBLADOR (linha quebrada da ficha) e o personagem quebrado ficam de fora', async () => {
  const { linhasForaDoElencoSeguras } = await import('@/utils/correspondenciaWiki')
  const doElenco = (n) => ({ como: 'nome', jeito: null, situacao: 'novo', ator: { id: n } })
  const provada = { linhas: [doElenco(1), doElenco(2), doElenco(3)] }
  const fora = (id, nome, personagem) => ({ como: 'nome', jeito: 'fora-do-elenco', situacao: 'novo', ator: { id, nome, personagem, foraDoElenco: true } })
  const dubladora = fora(50, 'Sílvia Goiabeira', '1ªvoz)Joe Bucci (David Hart')
  const comoDublador = fora(51, 'Silvia Goiabeira', 'David Hart') // o mesmo nome sem acento
  const quebrado = fora(52, 'Joe Bucci', '1ª voz) David Hart')
  const bom = fora(53, 'Kevin Fry', 'Detetive Particular')
  const dubladores = [{ id: 50, nome: 'Sílvia Goiabeira' }]
  assert.deepEqual(linhasForaDoElencoSeguras({ linhas: [dubladora, comoDublador, quebrado, bom] }, provada, false, { dubladores }), [bom])
})
