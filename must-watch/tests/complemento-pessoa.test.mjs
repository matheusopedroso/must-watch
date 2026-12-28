/* "Editar pessoa" do admin: formulário, fonte de cada campo, wiki e o que salvar (utils/complementoPessoa.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  camposDaWiki, dadosParaSalvar, dataBr, fonteDoCampo, formDoComplemento, origemDaBiografia, pareceLinkDeImagem,
  resumoDoCampo, urlValida, valorDoTmdb,
} from '@/utils/complementoPessoa'

test('formDoComplemento: o salvo; nome só para quem não tem TMDB; situação antiga do perfil', () => {
  assert.deepEqual(formDoComplemento({ foto: '/f', starTalent: true }, null), {
    nome: '', apelido: '', foto: '/f', biografia: '', localNascimento: '', nascimento: '', falecimento: '', situacao: '', starTalent: true,
  })
  assert.equal(formDoComplemento(null, null, { semTmdb: true, nomeAtual: 'Fulano' }).nome, 'Fulano')
  assert.equal(formDoComplemento({ nome: 'Salvo' }, null, { semTmdb: true, nomeAtual: 'Fulano' }).nome, 'Salvo')
  assert.equal(formDoComplemento(null, { situacao: 'aposentado' }).situacao, 'aposentado')
  assert.equal(formDoComplemento(null, { falecido: true }).situacao, 'falecido')
  assert.equal(formDoComplemento({ situacao: 'ativo' }, { falecido: true }).situacao, 'ativo')
  // o apelido (28/12/2026): volta para o formulário e é salvo como veio
  assert.equal(formDoComplemento({ apelido: 'Carlinhos Silveira' }, null).apelido, 'Carlinhos Silveira')
  const { complemento } = dadosParaSalvar({ form: { ...formDoComplemento(null, null), apelido: ' Carlinhos Silveira ' }, sobrepor: new Set(), situacao: 'ativo' })
  assert.equal(complemento.apelido.trim(), 'Carlinhos Silveira')
})

test('valorDoTmdb e fonteDoCampo', () => {
  const tmdb = { foto: '/t.jpg', falecimento: '2020-01-01' }
  assert.equal(valorDoTmdb(tmdb, 'foto'), '/t.jpg')
  assert.equal(valorDoTmdb(tmdb, 'situacao'), 'falecido')
  assert.equal(valorDoTmdb({}, 'situacao'), null)
  assert.equal(valorDoTmdb(tmdb, 'foto', true), null)
  assert.equal(fonteDoCampo('/t', '/m', true), 'meu')
  assert.equal(fonteDoCampo('/t', '/m', false), 'tmdb')
  assert.equal(fonteDoCampo('/t', '', true), 'tmdb')
  assert.equal(fonteDoCampo(null, '/m', false), 'meu')
  assert.equal(fonteDoCampo(null, '', false), null)
})

test('links e datas', () => {
  assert.ok(pareceLinkDeImagem(' https://a.com/f.jpg '))
  assert.ok(!pareceLinkDeImagem('a.com/f.jpg'))
  assert.ok(!pareceLinkDeImagem('https://a.com/com espaço.jpg'))
  assert.ok(urlValida(''))
  assert.ok(urlValida('https://apoia.se/x'))
  assert.ok(!urlValida('javascript:alert(1)'))
  assert.ok(!urlValida('apoia.se/x'))
  assert.equal(dataBr('1965-03-12'), '12/03/1965')
  assert.equal(dataBr('1965'), '1965')
  assert.equal(resumoDoCampo('nascimento', '1965-03-12'), '12/03/1965')
  assert.equal(resumoDoCampo('biografia', 'x'.repeat(80)), `${'x'.repeat(70)}…`)
  assert.equal(resumoDoCampo('biografia', null), '')
})

test('origemDaBiografia', () => {
  const original = { texto: 'Antiga', origem: 'wiki' }
  assert.equal(origemDaBiografia({ bio: ' ', original }), null)
  assert.equal(origemDaBiografia({ bio: 'Da wiki', daWiki: 'Da wiki', original }), 'wiki')
  assert.equal(origemDaBiografia({ bio: 'Gerada', gerado: ' Gerada ', original }), 'gerada')
  assert.equal(origemDaBiografia({ bio: 'Antiga ', original }), 'wiki')
  assert.equal(origemDaBiografia({ bio: 'Editei', original }), 'manual')
})

test('camposDaWiki: só o que veio; nome só sem TMDB', () => {
  const perfil = { nome: 'Fulano', foto: '/w.jpg', biografia: 'Bio', nascimento: '1970-01-01', situacao: 'aposentado' }
  const r = camposDaWiki(perfil)
  assert.deepEqual(r.valores, { foto: '/w.jpg', biografia: 'Bio', nascimento: '1970-01-01' })
  assert.deepEqual(r.preenchidos, ['foto', 'biografia', 'nascimento', 'situação'])
  assert.equal(r.situacao, 'aposentado')
  assert.equal(camposDaWiki(perfil, { semTmdb: true }).valores.nome, 'Fulano')
  assert.deepEqual(camposDaWiki({}), { valores: {}, preenchidos: [], situacao: null })
})

test('dadosParaSalvar: "Meu" só com dado, sem "ativo" à toa, nome só sem TMDB, perfil só de dublador', () => {
  const form = { nome: 'X', foto: '', biografia: 'Bio', localNascimento: '', nascimento: '', falecimento: '', situacao: '', starTalent: false }
  const { complemento, perfil } = dadosParaSalvar({
    form, sobrepor: new Set(['biografia', 'foto', 'situacao']), situacao: 'ativo', origemBiografia: 'manual',
  })
  assert.deepEqual(complemento.sobrepor, ['biografia'])
  assert.equal(complemento.situacao, '')
  assert.equal(complemento.nome, '')
  assert.equal(complemento.origemBiografia, 'manual')
  assert.equal(perfil, null)
  // falecido pela data (situação travada na tela) sem escolha no form: grava "falecido"
  const r = dadosParaSalvar({ form, sobrepor: new Set(), situacao: 'falecido', semTmdb: true, ehDublador: true, urlApoio: ' https://a.b ' })
  assert.equal(r.complemento.situacao, 'falecido')
  assert.equal(r.complemento.nome, 'X')
  assert.deepEqual(r.perfil, { situacao: 'falecido', falecido: true, emAtividade: false, urlApoio: 'https://a.b' })
  assert.equal(dadosParaSalvar({ form, sobrepor: new Set(), situacao: 'ativo', ehDublador: true }).perfil.urlApoio, null)
})

test('nome com TMDB: só fica quando é "Meu"; a página usa o corrigido', async () => {
  const { mesclarPessoa } = await import('@/utils/pessoa')
  const form = { ...formDoComplemento(null, null), nome: 'Paula Amorim' }
  assert.equal(dadosParaSalvar({ form, sobrepor: new Set(), situacao: 'ativo' }).complemento.nome, '')
  const { complemento } = dadosParaSalvar({ form, sobrepor: new Set(['nome']), situacao: 'ativo' })
  assert.equal(complemento.nome, 'Paula Amorim')
  assert.deepEqual(complemento.sobrepor, ['nome'])
  assert.equal(mesclarPessoa({ id: 1, nome: 'Paula Amorin' }, { nome: 'Paula Amorim', sobrepor: ['nome'] }).nome, 'Paula Amorim')
  assert.equal(mesclarPessoa({ id: 1, nome: 'Paula Amorin' }, { nome: 'Outro' }).nome, 'Paula Amorin')
})

test('origemDaFotoPessoa: de onde veio a foto atual', async () => {
  const { origemDaFotoPessoa } = await import('@/utils/complementoPessoa')
  const storage = 'https://firebasestorage.googleapis.com/v0/b/x/o/pessoas%2F99.webp?alt=media&v=1'
  assert.equal(origemDaFotoPessoa({ url: storage }), 'Enviada do aparelho')
  assert.equal(origemDaFotoPessoa({ url: storage, origem: 'wiki' }), 'Da Dublagem Wiki')
  assert.equal(origemDaFotoPessoa({ url: storage, usaTmdb: true }), 'Do TMDB')
  assert.equal(origemDaFotoPessoa({ url: 'https://site.com/f.jpg' }), 'Link colado')
  assert.equal(origemDaFotoPessoa({}), 'Sem foto')
})
