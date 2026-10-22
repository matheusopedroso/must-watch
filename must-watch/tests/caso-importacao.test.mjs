import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { linhaComoTexto, montarCasoImportacao } from '../src/utils/casoImportacao.js'

const linha = (originais, personagem, vozes, situacao = 'sem-ator') => ({
  situacao, linha: { original: originais[0], originais, personagem }, dubladores: vozes.map((nome) => ({ nome })),
})

test('linhaComoTexto: como estava na página', () => {
  assert.equal(linhaComoTexto(linha(['Jim Henshaw', 'Denny Delk'], 'Wicket', ['Oberdan Júnior'])), 'Jim Henshaw / Denny Delk (Wicket): Oberdan Júnior')
  assert.equal(linhaComoTexto(linha(['Eric Peterson'], '', ['Edna Mayo', 'Outra'])), 'Eric Peterson: Edna Mayo, Outra')
})

test('montarCasoImportacao: resumo, as linhas sem ator e o texto da página', () => {
  const { texto, caso } = montarCasoImportacao({
    midia: { chave: 'serie:1', titulo: 'Star Wars: Ewoks' },
    fonte: { titulo: 'Star Wars: Ewoks', url: 'https://dublagem.fandom.com/wiki/Star_Wars:_Ewoks' },
    wikitexto: '{{x}}',
    linhas: [linha(['Jim Henshaw', 'Denny Delk'], 'Wicket', ['Oberdan Júnior']), linha(['Eric Peterson'], 'Teebo', ['Edna Mayo'], 'igual')],
    nota: ' O Wicket não casou. ',
  })
  assert.equal(texto, 'Importação de Star Wars: Ewoks (página "Star Wars: Ewoks"). 1 linha ficou sem ator no elenco do TMDB. O Wicket não casou.')
  assert.deepEqual(caso.semAtor, ['Jim Henshaw / Denny Delk (Wicket): Oberdan Júnior'])
  assert.equal(caso.wikitexto, '{{x}}')
  assert.equal(montarCasoImportacao({ midia: { titulo: 'X' } }).texto, 'Importação de X (ficha colada).')
})

test('regras: relato de importação leva o caso; os outros tipos não', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.match(/match \/relatos\/\{relatoId\} \{([\s\S]*?)\n {4}\}/)?.[1] || ''
  assert.match(bloco, /'importacao'/)
  assert.match(bloco, /hasOnly\(\['tipo', 'status', 'texto', 'contexto', 'autor', 'criadoEm', 'caso'\]\)/)
  assert.match(bloco, /caso\.wikitexto\.size\(\) <= 300000/)
})
