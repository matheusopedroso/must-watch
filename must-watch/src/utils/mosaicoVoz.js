/*
 * O mosaico de uma voz (Admin → Divulgação → Mosaico): a foto do dublador num quadro grande
 * (retrato: 3 de largura × 4 de altura) com o nome por cima, num canto, e a grade com os rostos dos personagens que ele dublou ocupando o resto —
 * o formato dos posts "as vozes de …". O desenho fica em services/mosaicoVoz.js; aqui, só o que
 * entra e onde cada quadro vai (testável sem canvas). Testes em tests/mosaico-voz.test.mjs.
 *
 * Cada quadro usa a melhor imagem que o app tem do personagem, nesta ordem:
 *   personagem  o rosto da ficha da wiki (personagemImagem — o desenho, o boneco, a criatura)
 *   ator        a foto do ator original (live action: é o rosto do personagem)
 *   poster      o pôster da obra (último caso: animação sem a imagem da wiki)
 */
import { ordenarPorDestaque, personagemDeDestaque } from '@/utils/personagem'
import { soLetrasENumeros } from '@/utils/texto'

export const FORMATOS_MOSAICO = {
  quadrado: { rotulo: 'Quadrado (1:1)', largura: 1080, altura: 1080, colunas: 7 },
  feed: { rotulo: 'Feed (4:5)', largura: 1080, altura: 1350, colunas: 7 },
  story: { rotulo: 'Story (9:16)', largura: 1080, altura: 1920, colunas: 5 },
}
export const MARGEM_MOSAICO = 48
export const ESPACO_MOSAICO = 12
export const RODAPE_MOSAICO = 104 // o endereço e o logo, embaixo
// a foto e o nome ocupam, em retrato, 3 quadros de largura × 4 de altura no canto de cima
export const BLOCO_DA_FOTO = { colunas: 3, linhas: 4 }

const ORDEM_DO_TIPO = { personagem: 0, ator: 1, poster: 2 }

/*
 * As obras da voz → os quadros possíveis: UM por personagem (o Hagrid dos oito filmes é um quadro
 * só), com a melhor imagem que ele tem em qualquer das obras, e sem repetir imagem:
 * [{ id, chave, titulo, personagem, imagem, tipo }]. Os com rosto do personagem vêm primeiro;
 * dentro de cada tipo, os mais reconhecidos (utils/personagem.js → ordenarPorDestaque).
 */
const chaveDoPersonagem = (p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export function pecasDoMosaico(obras = []) {
  const melhores = new Map() // personagem → a peça com a melhor imagem
  for (const o of obras || []) {
    const personagem = personagemDeDestaque(o?.personagem)
    if (!o?.chave || !personagem) continue
    const [tipo, imagem] = o.personagemImagem ? ['personagem', o.personagemImagem]
      : o.atorFoto ? ['ator', o.atorFoto]
        : o.poster ? ['poster', o.poster] : [null, null]
    if (!imagem) continue
    const id = chaveDoPersonagem(personagem)
    const atual = melhores.get(id)
    if (atual && ORDEM_DO_TIPO[atual.tipo] <= ORDEM_DO_TIPO[tipo]) continue
    melhores.set(id, { id, chave: String(o.chave), titulo: String(o.titulo || ''), personagem, imagem, tipo })
  }
  const imagens = new Set()
  const lista = [...melhores.values()].filter((p) => !imagens.has(p.imagem) && imagens.add(p.imagem))
  const porTipo = (t) => ordenarPorDestaque(lista.filter((p) => p.tipo === t))
  return Object.keys(ORDEM_DO_TIPO).flatMap(porTipo)
}

/*
 * Onde cada quadro vai. A grade tem `colunas` fixas por formato; o canto de cima à esquerda
 * (BLOCO_DA_FOTO: 3 × 4, retrato) é da foto e do nome; o resto, linha a linha, dos quadros.
 * Com poucos quadros a grade encolhe (menos linhas) e fica centrada na altura que sobra acima
 * do rodapé; a última linha incompleta fica centrada.
 * → { celula, colunas, linhas, capacidade, foto: { x, y, largura, altura }, quadros: [{ x, y }] }
 */
export function gradeDoMosaico(formato = 'quadrado', n = Infinity) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const colunas = f.colunas
  const celula = Math.floor((f.largura - MARGEM_MOSAICO * 2 - ESPACO_MOSAICO * (colunas - 1)) / colunas)
  const passo = celula + ESPACO_MOSAICO
  const alturaUtil = f.altura - MARGEM_MOSAICO - RODAPE_MOSAICO
  const maxLinhas = Math.max(BLOCO_DA_FOTO.linhas, Math.floor((alturaUtil + ESPACO_MOSAICO) / passo))
  const bloco = BLOCO_DA_FOTO.colunas * BLOCO_DA_FOTO.linhas
  const capacidade = maxLinhas * colunas - bloco
  const total = Math.max(0, Math.min(Number(n) || 0, capacidade))
  const linhas = Math.max(BLOCO_DA_FOTO.linhas, Math.ceil((total + bloco) / colunas))
  const alturaGrade = linhas * passo - ESPACO_MOSAICO
  const y0 = MARGEM_MOSAICO + Math.max(0, Math.floor((alturaUtil - alturaGrade) / 2))
  const x0 = MARGEM_MOSAICO + Math.floor((f.largura - MARGEM_MOSAICO * 2 - (colunas * passo - ESPACO_MOSAICO)) / 2)

  // as casas livres, linha a linha (as do bloco da foto ficam de fora)
  const casas = []
  for (let l = 0; l < linhas; l++) {
    const daLinha = []
    for (let c = 0; c < colunas; c++) {
      if (l < BLOCO_DA_FOTO.linhas && c < BLOCO_DA_FOTO.colunas) continue
      daLinha.push(c)
    }
    casas.push(daLinha)
  }
  const quadros = []
  for (let l = 0; l < linhas && quadros.length < total; l++) {
    const livres = casas[l]
    const usar = Math.min(livres.length, total - quadros.length)
    // a última linha incompleta (abaixo do bloco) fica centrada
    const desvio = l >= BLOCO_DA_FOTO.linhas && usar < livres.length ? ((livres.length - usar) * passo) / 2 : 0
    for (let i = 0; i < usar; i++) quadros.push({ x: Math.round(x0 + livres[i] * passo + desvio), y: y0 + l * passo })
  }
  return {
    celula,
    colunas,
    linhas,
    capacidade,
    foto: { x: x0, y: y0, largura: BLOCO_DA_FOTO.colunas * passo - ESPACO_MOSAICO, altura: BLOCO_DA_FOTO.linhas * passo - ESPACO_MOSAICO },
    quadros,
  }
}

/* os escolhidos de início: os primeiros que cabem no formato (os com rosto do personagem primeiro) */
export const escolhaInicialDoMosaico = (pecas = [], formato = 'quadrado') =>
  pecas.slice(0, gradeDoMosaico(formato).capacidade).map((p) => p.id)

export const nomeDoArquivoDoMosaico = (nome = '', formato = 'quadrado') =>
  `mosaico-${String(nome || 'voz').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${formato}.png`

/*
 * A legenda do post (TikTok, Instagram, X…): a voz, alguns personagens com a obra, a pergunta
 * que puxa comentário, a chamada do app e as hashtags (as fixas da dublagem, a da voz e as das
 * obras mais conhecidas do mosaico). pecas: as que estão no mosaico, na ordem dele.
 * Fica abaixo de 2.200 caracteres (o limite do Instagram).
 */
export const MAX_LEGENDA = 2200
const TAGS_FIXAS = ['#dublagem', '#dublagembrasileira', '#dubladores', '#vozesdadublagem', '#dublador']
export function legendaDoMosaico({ nome = '', pecas = [] } = {}) {
  const voz = String(nome || '').trim() || 'esta voz'
  const exemplos = pecas.slice(0, 6).map((p) => (p.titulo ? `${p.personagem} (${p.titulo})` : p.personagem))
  const partes = [`🎙️ As vozes de ${voz}`]
  if (exemplos.length) partes.push(`${exemplos.join(', ')}${pecas.length > exemplos.length ? ` e mais ${pecas.length - exemplos.length} personagens` : ''}: tudo na mesma voz.`)
  partes.push('Quantos desses você reconhece? Conta aqui nos comentários qual é o seu favorito 👇')
  partes.push('No Must Watch você descobre quem dublou cada personagem e recebe aviso quando a sua voz favorita dubla algo novo. Link na bio.')
  // as obras dos personagens mais conhecidos (sem repetir), até 3
  const obras = []
  for (const p of pecas) {
    const tag = soLetrasENumeros(p.titulo)
    if (tag && tag.length <= 30 && !obras.includes(tag)) obras.push(tag)
    if (obras.length === 3) break
  }
  const tagVoz = soLetrasENumeros(voz)
  const tags = [...TAGS_FIXAS, ...(tagVoz ? [`#${tagVoz}`] : []), ...obras.map((t) => `#${t}`), '#mustwatch']
  return `${partes.join('\n\n')}\n\n${tags.join(' ')}`.slice(0, MAX_LEGENDA)
}
