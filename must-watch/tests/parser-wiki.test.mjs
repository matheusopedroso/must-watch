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
import { limparNomeEstudio } from '@/services/firebase/estudios'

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
    ['?-SP', null],
    ['RJ', null],
    ['São Paulo', null],
    ['a', null],
    ['', null],
  ]
  for (const [entrada, esperado] of casos) {
    assert.equal(limparNomeEstudio(entrada), esperado, `limparNomeEstudio(${JSON.stringify(entrada)})`)
  }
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
  const r = interpretarWikitexto(pagina('o-senhor-dos-aneis-o-retorno-do-rei'))
  assert.ok(r.linhas.every((l) => l.dubladores.every((d) => d.versoes.length === 0)))
})
