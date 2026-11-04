import { test } from 'node:test'
import assert from 'node:assert/strict'
import { secoesOrdenadas, secoesVisiveis, moverSecao, alternarSecao, ehPadrao } from '@/utils/secoesInicio'

const PADRAO = ['hoje', 'continuar', 'estreias', 'saindo', 'sugestoes', 'porque', 'colecoes', 'dublagem', 'emAlta', 'pluto', 'gratis', 'classicos']

test('sem nada salvo: a ordem padrão, tudo ligado', () => {
  assert.deepEqual(secoesVisiveis(), PADRAO)
  assert.equal(ehPadrao({ ordem: [], ocultas: [] }), true)
})

test('ordem salva vale; id desconhecido some; seção nova entra na posição padrão', () => {
  // salvo antes de existir "hoje", "saindo", "dublagem" e "gratis", com "pluto" no começo
  const home = { ordem: ['pluto', 'continuar', 'estreias', 'sugestoes', 'velha', 'porque'], ocultas: [] }
  // "hoje" é a primeira do padrão: não tem ninguém antes dela para se encaixar depois, então abre a lista
  assert.deepEqual(secoesVisiveis(home), ['hoje', 'pluto', 'continuar', 'estreias', 'saindo', 'sugestoes', 'porque', 'colecoes', 'dublagem', 'emAlta', 'gratis', 'classicos'])
})

test('desligar esconde; a fixa (sugestões) não desliga', () => {
  let home = alternarSecao({ ordem: [], ocultas: [] }, 'pluto', false)
  home = alternarSecao(home, 'sugestoes', false)
  assert.deepEqual(secoesVisiveis(home), PADRAO.filter((id) => id !== 'pluto'))
  assert.equal(secoesOrdenadas(home).find((s) => s.id === 'sugestoes').ligada, true)
  assert.deepEqual(secoesVisiveis(alternarSecao(home, 'pluto', true)), PADRAO)
})

test('mover de um lugar para outro, não passa das pontas e volta ao padrão sem guardar ordem', () => {
  const desceu = moverSecao({ ordem: [], ocultas: [] }, 1, 2)
  assert.deepEqual(desceu.ordem.slice(0, 3), ['hoje', 'estreias', 'continuar'])
  assert.deepEqual(moverSecao(desceu, 2, 1).ordem, [])
  const arrastada = moverSecao({ ordem: [], ocultas: [] }, 0, 3) // a primeira, arrastada 3 lugares
  assert.deepEqual(arrastada.ordem.slice(0, 4), ['continuar', 'estreias', 'saindo', 'hoje'])
  const topo = { ordem: [], ocultas: [] }
  assert.equal(moverSecao(topo, 0, -1), topo, 'a primeira não sobe mais')
})

/* ── listas como seção da Início ──────────────────────────────────────── */
const {
  HOME_PADRAO, MAX_LISTAS_NA_INICIO, SECOES_INICIO, ehSecaoDeLista, idDaLista, promoverLista, secaoDaLista,
} = await import('@/utils/secoesInicio')

const LISTAS = [
  { id: 'l1', nome: 'Pra ver com a namorada', itens: [{ chave: 'filme:1' }, { chave: 'filme:2' }] },
  { id: 'l2', nome: 'Clássicos', itens: [] },
]

test('lista promovida vira seção no fim da Início', () => {
  const home = promoverLista(HOME_PADRAO, 'l1', true)
  assert.deepEqual(home.listas, ['l1'])
  const secoes = secoesOrdenadas(home, LISTAS)
  assert.equal(secoes.at(-1).id, 'lista:l1')
  assert.equal(secoes.at(-1).rotulo, 'Pra ver com a namorada')
  assert.equal(secoes.at(-1).ligada, true)
  assert.match(secoes.at(-1).descricao, /2 títulos/)
})

test('lista vazia também entra, e diz que está vazia', () => {
  const secoes = secoesOrdenadas(promoverLista(HOME_PADRAO, 'l2', true), LISTAS)
  assert.match(secoes.at(-1).descricao, /vazia/)
})

test('lista apagada some da Início sozinha', () => {
  const home = promoverLista(HOME_PADRAO, 'l1', true)
  const secoes = secoesOrdenadas(home, []) // a pessoa apagou a lista
  assert.equal(secoes.some((s) => ehSecaoDeLista(s.id)), false)
  assert.equal(secoes.length, SECOES_INICIO.length, 'as seções do app continuam todas lá')
})

test('tirar a lista a remove da ordem também', () => {
  let home = promoverLista(HOME_PADRAO, 'l1', true)
  const fim = secoesOrdenadas(home, LISTAS).length - 1
  home = moverSecao(home, fim, fim - 1, LISTAS)
  assert.ok(home.ordem.includes('lista:l1'))
  home = promoverLista(home, 'l1', false)
  assert.deepEqual(home.listas, [])
  assert.equal(home.ordem.includes('lista:l1'), false, 'não fica rastro na ordem')
})

test('promover duas vezes não duplica; tirar o que não está não mexe', () => {
  const home = promoverLista(HOME_PADRAO, 'l1', true)
  assert.equal(promoverLista(home, 'l1', true), home)
  assert.equal(promoverLista(HOME_PADRAO, 'l9', false), HOME_PADRAO)
})

test('tem teto de listas na Início', () => {
  let home = HOME_PADRAO
  const muitas = []
  for (let i = 0; i < MAX_LISTAS_NA_INICIO + 3; i++) {
    muitas.push({ id: `x${i}`, nome: `Lista ${i}`, itens: [] })
    home = promoverLista(home, `x${i}`, true)
  }
  assert.equal(home.listas.length, MAX_LISTAS_NA_INICIO)
  assert.equal(secoesOrdenadas(home, muitas).filter((s) => ehSecaoDeLista(s.id)).length, MAX_LISTAS_NA_INICIO)
})

test('a seção de lista pode ser movida junto das outras', () => {
  let home = promoverLista(HOME_PADRAO, 'l1', true)
  const fim = secoesOrdenadas(home, LISTAS).length - 1
  home = moverSecao(home, fim, fim - 1, LISTAS)
  const ordem = secoesOrdenadas(home, LISTAS).map((s) => s.id)
  assert.equal(ordem.at(-2), 'lista:l1', 'subiu uma posição')
})

test('alternarSecao numa lista é o mesmo que tirar da Início', () => {
  const home = promoverLista(HOME_PADRAO, 'l1', true)
  const semLista = alternarSecao(home, 'lista:l1', false)
  assert.deepEqual(semLista.listas, [])
  assert.deepEqual(semLista.ocultas, [], 'lista não entra em ocultas')
})

test('ids de seção de lista vão e voltam', () => {
  assert.equal(secaoDaLista('abc'), 'lista:abc')
  assert.equal(idDaLista('lista:abc'), 'abc')
  assert.equal(ehSecaoDeLista('lista:abc'), true)
  assert.equal(ehSecaoDeLista('estreias'), false)
  assert.equal(ehSecaoDeLista(null), false)
})

test('com lista promovida, a Início não está mais no padrão', () => {
  assert.equal(ehPadrao(HOME_PADRAO), true)
  assert.equal(ehPadrao(promoverLista(HOME_PADRAO, 'l1', true)), false)
})

test('moverSecao: com as Sugestões fixas no topo (banner), passa por cima delas', () => {
  const ordem = secoesOrdenadas({ ordem: [], ocultas: [] }).map((s) => s.id)
  const antes = ordem[ordem.indexOf('sugestoes') - 1]
  const depois = ordem[ordem.indexOf('sugestoes') + 1]
  // na lista à vista (sem as Sugestões), "antes" está no lugar delas - 1 e desce um
  const i = ordem.indexOf('sugestoes') - 1
  const nova = secoesOrdenadas(moverSecao({ ordem: [], ocultas: [] }, i, i + 1, [], { pular: 'sugestoes' })).map((s) => s.id)
  // quem estava antes das Sugestões troca com quem estava depois delas; elas ficam no lugar
  assert.equal(nova.indexOf(antes), ordem.indexOf(depois))
  assert.equal(nova.indexOf(depois), ordem.indexOf(antes))
  assert.equal(nova.indexOf('sugestoes'), ordem.indexOf('sugestoes'))
})
