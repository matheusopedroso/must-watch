import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ABAS_BARRA,
  APARENCIA_PADRAO,
  DESTAQUES,
  MINIMO_DE_ABAS,
  abasEscolhidas,
  alternarAbaBarra,
  aplicarDestaque,
  moverAbaBarra,
  rotaDeAbertura,
} from '../src/utils/aparencia.js'

test('sem nada escolhido, vale o padrão do app', () => {
  assert.deepEqual(abasEscolhidas(undefined).map((a) => a.id), APARENCIA_PADRAO.abas)
  assert.equal(rotaDeAbertura(undefined), '/')
})

test('abas: ignora id inventado e repetição, e respeita a ordem', () => {
  const abas = abasEscolhidas({ abas: ['dubladores', 'inimigo', 'inicio', 'dubladores'], abasVistas: ABAS_BARRA.map((a) => a.id) })
  assert.deepEqual(abas.map((a) => a.id), ['dubladores', 'inicio'])
})

test('abas: lista curta demais cai no padrão (a barra nunca fica vazia)', () => {
  assert.deepEqual(abasEscolhidas({ abas: [] }).map((a) => a.id), APARENCIA_PADRAO.abas)
  assert.deepEqual(abasEscolhidas({ abas: ['inicio'] }).map((a) => a.id), APARENCIA_PADRAO.abas)
})

test('tirar aba: para no mínimo', () => {
  let ap = { ...APARENCIA_PADRAO }
  ap = alternarAbaBarra(ap, 'descobrir', false)
  ap = alternarAbaBarra(ap, 'o-que-ver', false)
  ap = alternarAbaBarra(ap, 'dubladores', false)
  assert.deepEqual(ap.abas, ['inicio', 'busca'])

  const travado = alternarAbaBarra(ap, 'busca', false)
  assert.deepEqual(travado.abas, ['inicio', 'busca'], `não desce abaixo de ${MINIMO_DE_ABAS}`)
})

test('tirar a aba de abertura move a abertura para a primeira que sobrou', () => {
  const ap = alternarAbaBarra({ ...APARENCIA_PADRAO, abertura: 'dubladores' }, 'dubladores', false)
  assert.equal(ap.abertura, 'inicio')
  assert.equal(rotaDeAbertura(ap), '/')
})

test('devolver uma aba a põe na ordem padrão, não no fim', () => {
  const sem = alternarAbaBarra({ ...APARENCIA_PADRAO }, 'busca', false)
  assert.deepEqual(sem.abas, ['inicio', 'descobrir', 'o-que-ver', 'dubladores'])
  const devolvida = alternarAbaBarra(sem, 'busca', true)
  assert.deepEqual(devolvida.abas, ['inicio', 'busca', 'descobrir', 'o-que-ver', 'dubladores'])
})

test('ligar uma aba que já está lá não muda nada', () => {
  const ap = { ...APARENCIA_PADRAO }
  assert.equal(alternarAbaBarra(ap, 'inicio', true), ap)
})

test('mover aba: sobe, desce e não sai da lista', () => {
  const ap = { ...APARENCIA_PADRAO }
  assert.deepEqual(moverAbaBarra(ap, 'busca', -1).abas, ['busca', 'inicio', 'descobrir', 'o-que-ver', 'dubladores'])
  assert.deepEqual(moverAbaBarra(ap, 'busca', 1).abas, ['inicio', 'descobrir', 'busca', 'o-que-ver', 'dubladores'])
  assert.equal(moverAbaBarra(ap, 'inicio', -1), ap, 'a primeira não sobe')
  assert.equal(moverAbaBarra(ap, 'dubladores', 1), ap, 'a última não desce')
  assert.equal(moverAbaBarra(ap, 'nao-existe', 1), ap)
})

test('abertura: só pode ser uma aba que está na barra', () => {
  assert.equal(rotaDeAbertura({ ...APARENCIA_PADRAO, abertura: 'descobrir' }), '/novidades')
  // escolheu "listas" mas a aba foi tirada depois: cai na primeira da barra
  assert.equal(rotaDeAbertura({ abas: ['busca', 'inicio'], abertura: 'dubladores' }), '/busca')
})

test('cores: todas existem e dão contraste de sobra com o texto escuro em cima', () => {
  const canal = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
  const luz = ([r, g, b]) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
  const doHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

  for (const cor of DESTAQUES) {
    const fundo = luz(cor.rgb.split(',').map((n) => Number(n.trim())))
    const texto = luz(doHex(cor.sobre))
    const contraste = (Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05)
    assert.ok(contraste >= 4.5, `${cor.id}: contraste ${contraste.toFixed(2)} (mínimo 4.5)`)
    // o .btn.primary do design system nasce com texto preto: tem de servir também
    const comPreto = (fundo + 0.05) / 0.05
    assert.ok(comPreto >= 4.5, `${cor.id}: preto em cima dá ${comPreto.toFixed(2)}`)
  }
})

test('aplicar destaque escreve as variáveis; id inventado cai no primeiro', () => {
  const escritas = {}
  const raizFalsa = { style: { setProperty: (k, v) => { escritas[k] = v } } }

  aplicarDestaque('azul', raizFalsa)
  const azul = DESTAQUES.find((d) => d.id === 'azul')
  assert.equal(escritas['--gold-h'], String(azul.h))
  assert.equal(escritas['--gold-rgb'], azul.rgb)
  assert.equal(escritas['--sobre-destaque'], azul.sobre)

  aplicarDestaque('cor-que-nao-existe', raizFalsa)
  assert.equal(escritas['--gold-rgb'], DESTAQUES[0].rgb)

  assert.doesNotThrow(() => aplicarDestaque('azul', null), 'sem DOM não quebra')
})

test('as abas do util batem com as rotas de verdade do app', () => {
  assert.deepEqual(ABAS_BARRA.map((a) => a.para), ['/', '/busca', '/novidades', '/o-que-ver', '/dubladores'])
})

/* ── o que aparece no cartão e o tamanho da grade ──────────────────── */
const {
  CARTAO_CAMPOS, CARTAO_MOSTRA_PADRAO, DENSIDADES, densidadeAplicada, infoDoTitulo, mostraNoCartao,
  sizesDaGrade,
} = await import('../src/utils/aparencia.js')

test('por padrão o cartão mostra tudo', () => {
  for (const c of CARTAO_CAMPOS) assert.equal(mostraNoCartao({}, c.id), true, c.id)
  assert.deepEqual(CARTAO_MOSTRA_PADRAO, Object.fromEntries(CARTAO_CAMPOS.map((c) => [c.id, true])))
})

test('desligar um campo não mexe nos outros', () => {
  const ap = { cartaoMostra: { nota: false } }
  assert.equal(mostraNoCartao(ap, 'nota'), false)
  assert.equal(mostraNoCartao(ap, 'ano'), true)
  assert.equal(mostraNoCartao(ap, 'acoes'), true)
})

test('campo desconhecido fica ligado (nada some por engano)', () => {
  assert.equal(mostraNoCartao({ cartaoMostra: { nota: 'sim' } }, 'nota'), true, 'valor estranho = ligado')
  assert.equal(mostraNoCartao({}, 'campo-que-nao-existe'), true)
  assert.equal(mostraNoCartao(null, 'nota'), true)
})

test('o título não é um campo que dá para desligar', () => {
  assert.equal(CARTAO_CAMPOS.some((c) => c.id === 'titulo'), false)
})

test('a linha de info monta só com o que está ligado', () => {
  const filme = { ano: '2014', tipo: 'filme' }
  assert.equal(infoDoTitulo(filme, {}), '2014 · Filme')
  assert.equal(infoDoTitulo(filme, { cartaoMostra: { ano: false } }), 'Filme')
  assert.equal(infoDoTitulo(filme, { cartaoMostra: { tipo: false } }), '2014')
  assert.equal(infoDoTitulo(filme, { cartaoMostra: { ano: false, tipo: false } }), '')
  assert.equal(infoDoTitulo({ tipo: 'serie' }, {}), 'Série', 'sem ano, só o tipo')
})

test('densidade: o padrão é 4 colunas, e as opções descem e sobem a partir dele', () => {
  assert.equal(densidadeAplicada({}).id, 'padrao')
  assert.equal(densidadeAplicada({ densidade: 'inventada' }).id, 'padrao')
  assert.equal(densidadeAplicada({ densidade: 'compacto' }).colunas, 6)
  assert.equal(densidadeAplicada({ densidade: 'grande' }).colunas, 3)
})

test('densidade: a contagem só cresce com a tela (celular ≤ tablet ≤ computador)', () => {
  for (const d of DENSIDADES) {
    assert.ok(d.colunasMovel <= d.colunasTablet, `${d.id}: ${d.colunasMovel} no celular × ${d.colunasTablet} no tablet`)
    assert.ok(d.colunasTablet <= d.colunas, `${d.id}: ${d.colunasTablet} no tablet × ${d.colunas} no PC`)
    assert.ok(d.colunas < d.colunasLargo, `${d.id}: a tela larga tem uma coluna a mais (${d.colunas} × ${d.colunasLargo})`)
    assert.ok(d.colunasLargo < d.colunasXl, `${d.id}: a tela bem larga tem mais uma (${d.colunasLargo} × ${d.colunasXl})`)
    assert.ok(d.colunasMovel < d.colunas, `${d.id}: o celular tem de ser mais folgado que o PC`)
    assert.ok(d.colunasMovel >= 2, `${d.id}: menos de 2 no celular deixaria o cartão gigante`)
  }
})

test('densidade: nenhum cartão fica pequeno demais para ler o pôster', () => {
  // (largura − beiradas − 16 entre cartões) ÷ colunas; no computador, o pior caso de cada faixa
  // (o começo dela), com a beirada de verdade: 3,4% da tela de cada lado (--margem-lateral)
  const miolo = (tela) => tela - 2 * Math.min(64, Math.max(16, tela * 0.034))
  const porCartao = (tela, n) => (miolo(tela) - 16 * (n - 1)) / n
  for (const d of DENSIDADES) {
    assert.ok(porCartao(900, d.colunas) >= 120, `${d.id}: ${Math.round(porCartao(900, d.colunas))} px num computador de 900`)
    assert.ok(porCartao(1200, d.colunasLargo) >= 140, `${d.id}: ${Math.round(porCartao(1200, d.colunasLargo))} px numa tela de 1200`)
    assert.ok(porCartao(1600, d.colunasXl) >= 150, `${d.id}: ${Math.round(porCartao(1600, d.colunasXl))} px numa tela de 1600`)
    const tablet = (899 - 16 * (d.colunasTablet + 1)) / d.colunasTablet
    assert.ok(tablet >= 150, `${d.id}: ${Math.round(tablet)} px por cartão no tablet`)
    const movel = (360 - 16 * (d.colunasMovel + 1)) / d.colunasMovel
    assert.ok(movel >= 90, `${d.id}: ${Math.round(movel)} px por cartão num celular de 360`)
  }
})

test('sizes: as três faixas batem com os cortes do CSS e com a largura real do cartão', () => {
  assert.equal(sizesDaGrade(densidadeAplicada({})), '(max-width: 560px) 46vw, (max-width: 899px) 31vw, (max-width: 1199px) 24vw, (max-width: 1599px) 19vw, 246px')
  assert.equal(sizesDaGrade(densidadeAplicada({ densidade: 'grande' })), '(max-width: 560px) 46vw, (max-width: 899px) 48vw, (max-width: 1199px) 32vw, (max-width: 1599px) 24vw, 298px')
  assert.equal(sizesDaGrade(densidadeAplicada({ densidade: 'compacto' })), '(max-width: 560px) 30vw, (max-width: 899px) 23vw, (max-width: 1199px) 16vw, (max-width: 1599px) 14vw, 180px')
  assert.equal(sizesDaGrade(undefined), sizesDaGrade(densidadeAplicada({})), 'sem densidade, o padrão')
})

test('sizes: nunca declara MENOS do que o cartão mede (imagem borrada)', () => {
  const trechos = (s) => s.split(', ')
  for (const d of DENSIDADES) {
    const [movel, tablet, pc, largo, xl] = trechos(sizesDaGrade(d))
    const vw = (t) => Number(t.match(/([\d.]+)vw/)[1])
    assert.ok((vw(movel) / 100) * 560 >= (560 - 16 * (d.colunasMovel + 1)) / d.colunasMovel, `${d.id} celular`)
    assert.ok((vw(tablet) / 100) * 899 >= (899 - 16 * (d.colunasTablet + 1)) / d.colunasTablet, `${d.id} tablet`)
    assert.ok((vw(pc) / 100) * 1199 >= (1199 - 16 * (d.colunas + 1)) / d.colunas, `${d.id} computador até 1199`)
    assert.ok((vw(largo) / 100) * 1599 >= (1599 - 16 * (d.colunasLargo + 1)) / d.colunasLargo, `${d.id} tela até 1599`)
    // tela bem larga: o miolo da grade para em 1552 px (--largura-conteudo)
    assert.ok(Number(xl.replace('px', '')) >= (1552 - 16 * (d.colunasXl - 1)) / d.colunasXl, `${d.id} tela bem larga`)
  }
})

test('nome do título: logo por padrão; "texto" desliga a logo', async () => {
  const { APARENCIA_PADRAO, NOMES_DO_TITULO, usaLogoNoTitulo } = await import('@/utils/aparencia')
  assert.equal(APARENCIA_PADRAO.nomeTitulo, 'logo')
  assert.deepEqual(NOMES_DO_TITULO.map((n) => n.id), ['logo', 'texto'])
  assert.equal(usaLogoNoTitulo(APARENCIA_PADRAO), true)
  assert.equal(usaLogoNoTitulo({}), true)                 // quem tinha a aparência de antes do campo
  assert.equal(usaLogoNoTitulo(null), true)
  assert.equal(usaLogoNoTitulo({ nomeTitulo: 'texto' }), false)
})

test('formato da tela: o escolhido nela vence o de Aparência; sem escolha, vale o de Aparência', async () => {
  const { comFormatoDaTela, formatoDaTela } = await import('../src/utils/aparencia.js')
  assert.equal(formatoDaTela({ cartao: 'cena' }, 'biblioteca'), 'cena')
  assert.equal(formatoDaTela({}, 'lista'), 'poster')
  const a = comFormatoDaTela({ cartao: 'cena', destaque: 'coral' }, 'biblioteca', 'poster')
  assert.equal(formatoDaTela(a, 'biblioteca'), 'poster')
  assert.equal(formatoDaTela(a, 'lista'), 'cena') // a outra tela segue Aparência
  assert.equal(a.destaque, 'coral')
  assert.equal(comFormatoDaTela(a, 'lista', 'quadrado'), a) // formato que não existe: nada muda
  assert.equal(formatoDaTela({ formatos: { lista: 'x' }, cartao: 'cena' }, 'lista'), 'cena')
})

test('aba nova entra no fim de quem já tinha montado a barra; tirada, não volta', () => {
  // montou a barra antes do "O que ver" existir (sem abasVistas): ganha a aba no fim
  assert.deepEqual(abasEscolhidas({ abas: ['dubladores', 'inicio'] }).map((a) => a.id), ['dubladores', 'inicio', 'o-que-ver'])
  // tirou depois de conhecer: fica fora
  const sem = alternarAbaBarra({ ...APARENCIA_PADRAO }, 'o-que-ver', false)
  assert.ok(!abasEscolhidas(sem).some((a) => a.id === 'o-que-ver'))
})

test('Listas saiu da barra (nov/2026): quem tinha Listas ganha Dubladores na mesma posição, e a abertura também', () => {
  const ap = { abas: ['inicio', 'listas', 'busca'], abasVistas: ['inicio', 'busca', 'descobrir', 'o-que-ver', 'listas'], abertura: 'listas' }
  assert.deepEqual(abasEscolhidas(ap).map((a) => a.id), ['inicio', 'dubladores', 'busca'])
  assert.equal(rotaDeAbertura(ap), '/dubladores')
  // quem tinha tirado Listas da barra não ganha Dubladores de surpresa (já "conhecia" a aba)
  const sem = { abas: ['inicio', 'busca'], abasVistas: ['inicio', 'busca', 'descobrir', 'o-que-ver', 'listas'] }
  assert.deepEqual(abasEscolhidas(sem).map((a) => a.id), ['inicio', 'busca'])
})
