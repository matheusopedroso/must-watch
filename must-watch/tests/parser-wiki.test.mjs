/*
 * Testes do parser da Dublagem Wiki e da limpeza de nomes de estúdio.
 * Cada caso veio de uma página real que já quebrou a importação.
 * Rodar: npm test
 *
 * Para cobrir um caso novo: salve o wikitexto da página em tests/fixtures/wiki/
 * (Editar → código-fonte na wiki) e escreva o que o parser deveria devolver.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem, lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { limparMarcacao } from '@/services/dublagemWiki/marcacao'
import { createRequire } from 'node:module'
import { limparNomeEstudio, slugEstudio } from '@/utils/nomeEstudio'

const require = createRequire(import.meta.url)

const pagina = (nome) => readFileSync(new URL(`./fixtures/wiki/${nome}.txt`, import.meta.url), 'utf8')

// "Nome@Estúdio" de cada dublador de um personagem, para comparar de uma vez
const vozes = (resultado, personagem) => {
  const linha = resultado.linhas.find((l) => l.personagem === personagem)
  assert.ok(linha, `personagem "${personagem}" não encontrado`)
  return linha.dubladores.map((d) => `${d.nome}@${d.estudio}`)
}

test('O Estranho Mundo de Jack: campos do infobox colados na mesma linha', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  // antes: "Megassom|direção_de_dublagem_1=Orlando Viggiani|...Orlando ViggianiNelson Machado"
  assert.deepEqual(r.estudios, ['Megassom', 'Double Sound', 'Delart'])
  assert.deepEqual(lerInfoboxObra(pagina('o-estranho-mundo-de-jack')), {
    tituloOriginal: 'The Nightmare Before Christmas',
    ano: '1993',
  })
})

test('O Estranho Mundo de Jack: ficha com uma versão por dublagem (campos na mesma linha)', () => {
  const { versoes } = lerFichaDublagem(pagina('o-estranho-mundo-de-jack'))
  // direção musical, locutor, placas e "lugar de dublagem" não entram; o ano vem de data_de_gravação
  assert.deepEqual(versoes.map(({ numero, estudio, ano, direcao, traducao }) => ({ numero, estudio, ano, direcao, traducao })), [
    { numero: 1, estudio: 'Megassom', ano: '1995', direcao: 'Orlando Viggiani', traducao: undefined },
    { numero: 2, estudio: 'Double Sound', ano: '1998', direcao: 'Marlene Costa', traducao: 'Pavlos Euthymiou' },
    { numero: 3, estudio: 'Delart', ano: '2011', direcao: 'Guilherme Briggs', traducao: 'Pavlos Euthymiou' },
  ])
})

test('O Estranho Mundo de Jack: estúdio de cada dublador pela coluna da tabela', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  assert.deepEqual(vozes(r, 'Behemoth'), ['Mário Vilela@Megassom', 'Luiz Brandão@Double Sound', 'Clécio Souto@Delart'])
  assert.deepEqual(vozes(r, 'Dr. Finklestein').slice(0, 1), ['Eleu Salvador@Megassom'])
})

test('infobox: casos estranhos viram só nomes de estúdio válidos', () => {
  const r = interpretarWikitexto(pagina('infobox-casos-estranhos'))
  // fora: "?-SP" (desconhecido), "RJ" (só o local), "a" (curto demais)
  assert.deepEqual(r.estudios, ['VTI', 'S&C', 'Sigma', 'Master Sound', 'Álamo', 'Delart'])
})

test('limparNomeEstudio: corrige o que já foi salvo sujo no banco', () => {
  const casos = [
    ['Megassom|direção_de_dublagem_1=Orlando Viggiani|adaptação_musical_1=Orlando ViggianiNelson Machado', 'Megassom'],
    ['[[Delart|Delart Rio]]', 'Delart'],
    ['[Master Sound', 'Master Sound'],
    ['VTI }}', 'VTI'],
    ['Álamo - SP', 'Álamo'],
    ['S&C', 'S&C'],
    // trecho de temporada colado no nome (vinha de fichas de série): vira o estúdio de verdade
    ['Tecniart 4ª Temporada', 'Tecniart'],
    ['AK Produções 1ª-4ª', 'AK Produções'],
    ['Vox Mundi 4ª em diante', 'Vox Mundi'],
    ['Rio Art 7ª', 'Rio Art'],
    ['Dubbing Company (1ª-4ª)', 'Dubbing Company'],
    ['Herbert Richers (4ª Temporada)', 'Herbert Richers'],
    ['Studio 8', 'Studio 8'],
    ['Dubbing Company (1-4)', 'Dubbing Company'],
    ['Dubbing Company 1-4', 'Dubbing Company'],
    ['Dubbing Company (T1 a 4)', 'Dubbing Company'],
    ['?-SP', null],
    ['RJ', null],
    ['São Paulo', null],
    ['a', null],
    ['', null],
  ]
  const servidor = require('../functions/vinculos.js')
  for (const [entrada, esperado] of casos) {
    assert.equal(limparNomeEstudio(entrada), esperado, `limparNomeEstudio(${JSON.stringify(entrada)})`)
    assert.equal(servidor.limparNomeEstudio(entrada), esperado, `servidor: ${JSON.stringify(entrada)}`)
  }
  // o link do nome sujo leva à página do estúdio de verdade
  assert.equal(slugEstudio('Tecniart 4ª Temporada'), 'tecniart')
})

// "Nome [observação]" de cada dublador de um personagem
const comNota = (resultado, personagem) => {
  const linha = resultado.linhas.find((l) => l.personagem === personagem)
  assert.ok(linha, `personagem "${personagem}" não encontrado`)
  return linha.dubladores.map((d) => (d.observacao ? `${d.nome} [${d.observacao}]` : d.nome))
}

test('O Senhor dos Anéis: dublador só da versão estendida vem com a observação', () => {
  const r = interpretarWikitexto(pagina('o-senhor-dos-aneis-o-retorno-do-rei'))
  assert.deepEqual(r.estudios, ['Marshmallow', 'Álamo'])
  assert.deepEqual(comNota(r, 'Frodo Bolseiro'), ['Vagner Fagundes'])
  assert.deepEqual(comNota(r, 'Legolas'), ['Alexandre Marconato', 'Sérgio Moreno [Versão Estendida]'])
  assert.deepEqual(comNota(r, 'Denethor'), ['Renato Master', 'Renato Márcio [Versão Estendida]'])
  assert.deepEqual(comNota(r, 'Saruman'), ['Jonas Mello [Versão Estendida]'])
  // "?" (dublador desconhecido) não vira pessoa
  assert.equal(r.linhas.find((l) => l.personagem === 'Boca de Sauron'), undefined)
})

test('O Estranho Mundo de Jack: "(canções)" vira observação do dublador', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  assert.deepEqual(comNota(r, 'Sally'), ['Marli Bortoletto', 'Sylvia Salustti', 'Elisa Villon [canções]', 'Nanná Tribuzy [canções]'])
})

// "Nome [T1,2] {observação}" de cada dublador, para comparar o formato Dublanet de uma vez
const detalhado = (resultado, personagem) => {
  const linha = resultado.linhas.find((l) => l.personagem === personagem)
  assert.ok(linha, `personagem "${personagem}" não encontrado`)
  return linha.dubladores.map((d) => `${d.nome}${d.temporadas.length ? ` [T${d.temporadas.join(',')}]` : ''}${d.observacao ? ` {${d.observacao}}` : ''}`)
}

test('Heroes (formato Migração Dublanet, texto corrido)', () => {
  const r = interpretarWikitexto(pagina('heroes-dublanet'))
  assert.deepEqual(r.estudios, ['Audio Corp'])
  assert.equal(r.ficha.direcao, 'Angela Bonatti')
  assert.equal(r.ficha.traducao, 'George Ribeiro')
  // elenco principal: sem temporada = todas; "(1)" e "(2-4)" = temporadas
  assert.deepEqual(detalhado(r, 'Hiro Nakamura'), ['Gustavo Nader'])
  assert.deepEqual(detalhado(r, 'D.L. Hawkins'), ['Eduardo Dascar [T1]'])
  assert.deepEqual(detalhado(r, 'Gabriel Grey / Sylar'), ['Gutemberg Barros [T2,3,4]'])
  // estúdio único vale para todo mundo
  assert.ok(r.linhas.every((l) => l.dubladores.every((d) => d.estudio === 'Audio Corp')))
  // seção "Participações 1ª Temporada" e duas vozes
  assert.deepEqual(detalhado(r, 'Hank'), ['Oscar Henriques [T1] {1ª voz}', 'Ádel Mercadante [T1] {2ª voz}'])
  // "?" (desconhecido) fica de fora
  assert.deepEqual(detalhado(r, 'Hana Gitelman'), ['Angela Bonatti [T1] {2ª voz}'])
  // episódios viram temporada + observação
  assert.deepEqual(detalhado(r, 'Diretor da escola'), ['Isaac Schneider [T1] {episódios 1.01 e 1.02}'])
  assert.deepEqual(detalhado(r, 'Líder de campanha'), ['Ricardo Telles [T1] {episódios 1.04, 1.05}', 'Leonel Abrantes [T1] {episódio 1.18}'])
  // mesmo ator em duas temporadas: junta as temporadas
  assert.deepEqual(detalhado(r, 'Lyle Bennet'), ['Charles Emmanuel [T1,2]'])
  // "Outras Vozes" viram vozes adicionais (sem o "entre outros")
  assert.ok(r.adicionais.includes('Carlos Gesteira') && r.adicionais.includes('Philippe Maia'))
  assert.ok(!r.adicionais.some((n) => /entre outros/i.test(n)))
})

test('Jurassic Park 3: <hr> separa dubladores da mesma célula', () => {
  // antes: "Márcio SeixasÉlcio Romar" (o <hr> sumia e colava os nomes)
  assert.equal(limparMarcacao('[[Márcio Seixas]]<hr>[[Élcio Romar]] <small>(Globo)</small>'), 'Márcio Seixas\nÉlcio Romar (Globo)')
})

test('Correções de nomes: grafias erradas e apelidos viram o nome certo', async () => {
  const { corrigirNome } = await import('@/utils/corrigirNome')
  assert.equal(corrigirNome('Leonardo "Léo" Rabelo'), 'Léo Rabelo')
  assert.equal(corrigirNome('SYLVIA SALUSTI'), 'Sylvia Salustti') // sem diferença de maiúsculas
  assert.equal(corrigirNome('Tai Keplmair'), 'Tatiane Keplmair')
  assert.equal(corrigirNome('Tatiane Kelpmair'), 'Tatiane Keplmair')
  assert.equal(corrigirNome('Fulano de Tal'), 'Fulano de Tal') // sem correção: fica como veio
})

test('O Estranho Mundo de Jack: cada dublador na(s) versão(ões) da coluna — o colspan dá as duas', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  const versoes = (personagem) => r.linhas.find((l) => l.personagem === personagem).dubladores.map((d) => `${d.nome}:${d.versoes.join('+')}`)
  assert.deepEqual(versoes('Jack Esqueleto'), ['Nelson Machado:v1', 'Marcelo Coutinho:v2+v3'])
  assert.deepEqual(versoes('Sally'), ['Marli Bortoletto:v1', 'Sylvia Salustti:v2+v3', 'Elisa Villon:v1', 'Nanná Tribuzy:v2']) // as duas últimas: canções
  assert.deepEqual(versoes('Dr. Finklestein'), ['Eleu Salvador:v1', 'Waldir Fiori:v2+v3'])
  assert.deepEqual(versoes('Behemoth'), ['Mário Vilela:v1', 'Luiz Brandão:v2', 'Clécio Souto:v3'])
})

test('obra com uma dublagem só: ninguém ganha versão (não precisa)', () => {
  const r = interpretarWikitexto(`{{Infobox de produção
|estúdio_de_dublagem=[[Delart]]
|ano=2001}}
==Elenco==
{| class="wikitable"
!Personagens
!Atores Originais
!Dubladores
|-
|Fulano
|[[Ator Um]]
|[[Dublador Um]] <small>(Redublagem)</small>
|}`)
  assert.deepEqual(r.linhas.map((l) => l.dubladores.map((d) => `${d.nome}@${d.estudio}:${d.versoes.join('+')}:${d.observacao}`)), [['Dublador Um@Delart::Redublagem']])
})

test('O Senhor dos Anéis: dois estúdios num campo sem número, cada um com o seu trecho, viram duas versões', () => {
  const { versoes } = lerFichaDublagem(pagina('o-senhor-dos-aneis-o-retorno-do-rei'))
  assert.deepEqual(versoes.map(({ numero, estudio, midia, direcao }) => ({ numero, estudio, midia, direcao })), [
    { numero: 1, estudio: 'Marshmallow', midia: 'Versão de Cinema', direcao: 'Neuza Azevedo' },
    { numero: 2, estudio: 'Álamo', midia: 'cenas da Versão Estendida', direcao: undefined },
  ])
  // "(Versão Estendida)" leva à versão do Álamo; quem não tem anotação é da de cinema
  const r = interpretarWikitexto(pagina('o-senhor-dos-aneis-o-retorno-do-rei'))
  const quem = (p) => r.linhas.find((l) => l.personagem === p).dubladores.map((d) => `${d.nome}@${d.estudio}:${d.versoes.join('+')}`)
  assert.deepEqual(quem('Legolas'), ['Alexandre Marconato@Marshmallow:v1', 'Sérgio Moreno@Álamo:v2'])
  assert.deepEqual(quem('Saruman'), ['Jonas Mello@Álamo:v2'])
  assert.deepEqual(quem('Frodo Bolseiro'), ['Vagner Fagundes@Marshmallow:v1'])
})

test('estúdios por temporada num campo sem número: continua uma dublagem só', () => {
  const { versoes } = lerFichaDublagem('{{Infobox\n|estúdio_de_dublagem=[[MGE Studios]] <small>(1ª-5ª Temporada)</small><br>[[Delart]] <small>(6ª Temporada)</small>\n}}')
  assert.equal(versoes.length, 1)
})

test('coluna única com as duas dublagens na anotação: versão, estúdio e a anotação que sobra', () => {
  const texto = pagina('coluna-unica-com-anotacoes')
  const { versoes } = lerFichaDublagem(texto)
  // mídia por número ("mídia_2") fica na versão dela
  assert.deepEqual(versoes.map(({ estudio, ano, midia }) => ({ estudio, ano, midia })), [
    { estudio: 'Herbert Richers', ano: '1980', midia: 'TV' },
    { estudio: 'Delart', ano: '2008', midia: 'DVD / Blu-ray' },
  ])
  const r = interpretarWikitexto(texto)
  const quem = (p) => r.linhas.find((l) => l.personagem === p).dubladores.map((d) => `${d.nome}@${d.estudio}:${d.versoes.join('+')}${d.observacao ? ` [${d.observacao}]` : ''}`)
  // "(Redublagem)" com duas versões = a 2ª; sem anotação = a 1ª (convenção da wiki)
  assert.deepEqual(quem('Vito Corleone'), ['Dublador Um@Herbert Richers:v1', 'Dublador Dois@Delart:v2'])
  // estúdio (e ano) na anotação: sai da observação, que só repetiria a versão
  assert.deepEqual(quem('Michael Corleone'), ['Dublador Três@Herbert Richers:v1', 'Dublador Quatro@Delart:v2'])
  assert.deepEqual(quem('Sonny Corleone'), ['Dublador Cinco@Herbert Richers:v1'])
  // "1ª dublagem" vira a versão; "versão de TV" é informação: fica
  assert.deepEqual(quem('Tom Hagen'), ['Dublador Seis@Herbert Richers:v1 [versão de TV]'])
  // todos os nomes da célula do ator ficam guardados (o 2º ajuda a achar no elenco)
  assert.deepEqual(r.linhas.find((l) => l.personagem === 'Clemenza').originais, ['Richard S. Castellano', 'Ator Substituto'])
})

test('separarNomes: a barra separa os atores com ou sem espaço (Star Wars: Ewoks)', async () => {
  const { separarNomes } = await import('@/services/dublagemWiki/marcacao')
  assert.deepEqual(separarNomes('Jim Henshaw/ Denny Delk'), ['Jim Henshaw', 'Denny Delk'])
  assert.deepEqual(separarNomes('Cree Summer /Jeanne Reynolds'), ['Cree Summer', 'Jeanne Reynolds'])
  assert.deepEqual(separarNomes('George Buza/Richard Donat'), ['George Buza', 'Richard Donat'])
  assert.deepEqual(separarNomes('Eric Peterson'), ['Eric Peterson'])
  assert.deepEqual(separarNomes('Fulano (1ª/2ª temporada) / Beltrano'), ['Fulano', 'Beltrano'])
})

test('comoCasou: a célula com dois atores casa com o do elenco', async () => {
  const { comoCasou } = await import('@/utils/correspondenciaWiki')
  const { separarNomes } = await import('@/services/dublagemWiki/marcacao')
  const originais = separarNomes('Jim Henshaw/ Denny Delk')
  const r = comoCasou({ original: originais[0], originais, personagem: 'Wicket W. Warrick' }, [{ id: 1, nome: 'Denny Delk', personagem: 'Wicket' }])
  assert.equal(r.ator?.id, 1)
  assert.equal(r.como, 'nome')
})

test('ficha em texto: "Ator1/ Ator2 (Personagem): Dublador" vira os dois atores do mesmo personagem', async () => {
  const { interpretarTextoSimples } = await import('@/services/dublagemWiki/textoSimples')
  const { linhas } = interpretarTextoSimples([
    'Jim Henshaw/ Denny Delk (Wicket W. Warwick): Oberdan Júnior',
    'Cree Summer/ Jeanne Reynolds (Princesa Kneesa): Marisa Leal',
    'Eric Peterson (Teebo): Edna Mayo',
  ].join('\n'))
  assert.deepEqual(linhas.map((l) => [l.original, l.originais, l.personagem, l.dubladores[0].nome]), [
    ['Jim Henshaw', ['Jim Henshaw', 'Denny Delk'], 'Wicket W. Warwick', 'Oberdan Júnior'],
    ['Cree Summer', ['Cree Summer', 'Jeanne Reynolds'], 'Princesa Kneesa', 'Marisa Leal'],
    ['Eric Peterson', ['Eric Peterson'], 'Teebo', 'Edna Mayo'],
  ])
})

test('elenco dividido em seções "Elenco (estúdio)", tabela com imagens e rowspan, apelido do estúdio e outro personagem do mesmo seiyū', () => {
  const wiki = `{{Infobox de produção redublagem
|estúdio_de_dublagem_1=[[DPN Santos]]
|estúdio_de_dublagem_2=[[Iyuno Brazil]]
|produção=[[Fernanda Trevisan]]<br><small>([[Iyuno Brazil|UniDub]])</small>
}}
== Elenco (DPN Santos) ==
A tabela da 1ª dublagem está no anexo.

==Elenco (UniDub - Série Integral)==
{| class="wikitable-large"
|-
! width="50" |Imagens
!Personagens
!Seiyūs
! Dubladores
! width="50" |Episódios
|-
! colspan="5" |Bando do Chapéu de Palha
|-
|[[Arquivo:Luffy 1.png|80px]]
| rowspan="3" |[[Monkey D. Luffy]]
| rowspan="3" |[[Mayumi Tanaka]]
| rowspan="2" |[[Carol Valença]]
| rowspan="2" |1-
|-
|[[Arquivo:Luffy 2.png|80px]]
|-
|[[Arquivo:Luffy criança.png|80px]]
|[[Ma Zink]]<br><small>(criança)</small>
|4-
|-
|[[Arquivo:Oars.png|80px]]
|Oars
|[[Mayumi Tanaka]]
|[[Carol Valença]]
|300-
|-
|[[Arquivo:Saldeath.png|80px]]
|Saldeath
|[[Mayumi Tanaka]]
|[[Ricardo Teles]]
|431-
|-
|[[Arquivo:X.png|80px]]
|Fulano
|[[Kazuya Nakai]]
|''Por Confirmar''
|500-
|}

====Vozes Adicionais====
*[[Aang Willians]]
*[[Adna Cruz]]

===Músicas===
`
  const r = interpretarWikitexto(wiki)
  assert.equal(r.linhas.length, 1, 'quem só tem "Por Confirmar" fica de fora')
  const [luffy] = r.linhas
  assert.equal(luffy.personagem, 'Monkey D. Luffy')
  assert.equal(luffy.original, 'Mayumi Tanaka')
  assert.deepEqual(luffy.dubladores.map((d) => [d.nome, d.estudio, d.versoes.join(), d.observacao || '', d.papel || '']), [
    ['Carol Valença', 'Iyuno Brazil', 'v2', '', ''],           // a mesma voz no Oars não ganha papel
    ['Ma Zink', 'Iyuno Brazil', 'v2', 'criança', ''],
    ['Ricardo Teles', 'Iyuno Brazil', 'v2', '', 'Saldeath'],  // outro personagem do mesmo seiyū
  ])
  assert.deepEqual(r.adicionais, ['Aang Willians', 'Adna Cruz'])
})

test('nomesDoEstudio: separa estúdios juntos pela barra (fora de parênteses)', async () => {
  const { nomesDoEstudio } = await import('../src/utils/nomeEstudio.js')
  assert.deepEqual(nomesDoEstudio('Delart/Wan Marc'), ['Delart', 'Wan Marc'])
  assert.deepEqual(nomesDoEstudio('Herbert Richers / Delart / Herbert Richers'), ['Herbert Richers', 'Delart'])
  assert.deepEqual(nomesDoEstudio('Delart/RJ'), ['Delart'])
  assert.deepEqual(nomesDoEstudio('Delart (RJ/SP)'), ['Delart (RJ/SP)'])
  assert.deepEqual(nomesDoEstudio('?'), [])
})

test('"Por identificar" na célula do dublador: a linha vai para porIdentificar, sem virar dublador', () => {
  const wiki = `== Elenco ==
{| class="wikitable"
! Personagem !! Original !! Dublador
|-
| Rick || Ator Um || Marcus Eni
|-
| Josie || Atriz Dois || Por identificar
|-
| Rex || Ator Três || ''A identificar''
|-
| Mel || Atriz Quatro || -
|}`
  const r = interpretarWikitexto(wiki)
  assert.deepEqual(r.linhas.map((l) => l.original), ['Ator Um'])
  assert.deepEqual(r.porIdentificar.map((l) => l.original), ['Atriz Dois', 'Ator Três'])
})
