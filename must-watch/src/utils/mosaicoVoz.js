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
import { ordenarPorPopularidade } from '@/utils/popularidade'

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
 * [{ id, chave, titulo, personagem, imagem, tipo, chaves }]. Primeiro os dos títulos mais populares
 * no Brasil, por faixa (ranking: utils/popularidade.js → FAIXAS; vale a obra mais popular do
 * personagem); dentro da faixa, os com rosto do personagem primeiro e, dentro de cada tipo, os mais
 * reconhecidos (utils/personagem.js → ordenarPorDestaque). Sem ranking, só essa segunda ordem.
 */
const chaveDoPersonagem = (p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export function pecasDoMosaico(obras = [], ranking = null) {
  const melhores = new Map() // personagem → a peça com a melhor imagem
  const chavesDoPersonagem = new Map() // personagem → as obras dele
  for (const o of obras || []) {
    const personagem = personagemDeDestaque(o?.personagem)
    if (!o?.chave || !personagem) continue
    const [tipo, imagem] = o.personagemImagem ? ['personagem', o.personagemImagem]
      : o.atorFoto ? ['ator', o.atorFoto]
        : o.poster ? ['poster', o.poster] : [null, null]
    if (!imagem) continue
    const id = chaveDoPersonagem(personagem)
    // todas as obras do personagem contam para a popularidade (o Hagrid vale pelo filme mais visto)
    const chaves = (chavesDoPersonagem.get(id) || chavesDoPersonagem.set(id, new Set()).get(id)).add(String(o.chave))
    const atual = melhores.get(id)
    if (atual && ORDEM_DO_TIPO[atual.tipo] <= ORDEM_DO_TIPO[tipo]) continue
    melhores.set(id, { id, chave: String(o.chave), titulo: String(o.titulo || ''), personagem, imagem, tipo, chaves })
  }
  const imagens = new Set()
  const lista = [...melhores.values()].filter((p) => !imagens.has(p.imagem) && imagens.add(p.imagem))
  const porTipo = (t) => ordenarPorDestaque(lista.filter((p) => p.tipo === t))
  const porTipoEDestaque = Object.keys(ORDEM_DO_TIPO).flatMap(porTipo)
  return ordenarPorPopularidade(porTipoEDestaque, ranking, (p) => [...p.chaves], { porFaixa: true }).map((p) => ({ ...p, chaves: [...p.chaves] }))
}

/*
 * Os personagens em destaque do dublador (escolhidos à mão na página dele: dubladores/{id}.personagensDestaque,
 * com as chaves de utils/personagensDaObra.js) vêm primeiro, na ordem escolhida — e por isso entram na
 * escolha inicial do mosaico. O resto segue como estava; trocar e reordenar no gerador continua livre.
 * As chaves dos dois lados se escrevem diferente ("buzz-lightyear" × "buzz lightyear"): compara só letras e números.
 */
export function pecasComDestaques(pecas = [], destaques = []) {
  const so = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const ordem = new Map((destaques || []).map((c, i) => [so(c), i]))
  if (!ordem.size) return pecas
  const fixas = pecas.filter((p) => ordem.has(so(p.id))).sort((a, b) => ordem.get(so(a.id)) - ordem.get(so(b.id)))
  return [...fixas, ...pecas.filter((p) => !ordem.has(so(p.id)))]
}

/*
 * Quantas colunas e de que tamanho, para `n` quadros. A grade cheia (as `colunas` do formato) é para
 * muitos quadros; com poucos (o personagem de 4 dubladores, a voz de 6 personagens), os quadros
 * crescem: das colunas mínimas (o bloco da foto + 1) até as do formato, fica a de quadro MAIOR
 * que não deixe casa vazia além de uma linha incompleta, cabendo na largura e na altura.
 * → { colunas, celula }
 */
function arranjoPara(f, n) {
  const larguraUtil = f.largura - MARGEM_MOSAICO * 2
  const alturaUtil = f.altura - MARGEM_MOSAICO - RODAPE_MOSAICO
  const bloco = BLOCO_DA_FOTO.colunas * BLOCO_DA_FOTO.linhas
  const padrao = { colunas: f.colunas, celula: Math.floor((larguraUtil - ESPACO_MOSAICO * (f.colunas - 1)) / f.colunas) }
  if (!Number.isFinite(n)) return padrao
  let melhor = null
  for (let colunas = BLOCO_DA_FOTO.colunas + 1; colunas <= f.colunas; colunas++) {
    const linhas = Math.max(BLOCO_DA_FOTO.linhas, Math.ceil((n + bloco) / colunas))
    const vazias = linhas * colunas - bloco - n
    if (vazias >= colunas) continue // sobra mais que uma linha incompleta
    const celula = Math.floor(Math.min(
      (larguraUtil - ESPACO_MOSAICO * (colunas - 1)) / colunas,
      (alturaUtil - ESPACO_MOSAICO * (linhas - 1)) / linhas,
    ))
    if (!melhor || celula > melhor.celula) melhor = { colunas, celula }
  }
  // nenhum arranjo sem buraco (n pequeno demais para as colunas mínimas): o de colunas mínimas
  if (!melhor) {
    const colunas = BLOCO_DA_FOTO.colunas + 1
    const celula = Math.floor(Math.min((larguraUtil - ESPACO_MOSAICO * (colunas - 1)) / colunas, (alturaUtil - ESPACO_MOSAICO * (BLOCO_DA_FOTO.linhas - 1)) / BLOCO_DA_FOTO.linhas))
    melhor = { colunas, celula }
  }
  return melhor.celula > padrao.celula ? melhor : padrao
}

/*
 * Poucos quadros (até MAX_COMPACTO): o destaque à esquerda, em retrato (3:4), da altura das
 * linhas; à direita, os quadros em até 2 colunas (1 coluna com 1 ou 2, cada um numa linha):
 *   8 → DESTAQUE ▢▢ ×4 linhas · 4 → DESTAQUE ▢▢ ×2 · 2 → DESTAQUE ▢ ×2 (quadros grandes)
 * O quadro fica do maior tamanho que cabe na largura e na altura; tudo centrado acima do rodapé.
 */
export const MAX_COMPACTO = 8
const PROPORCAO_DA_FOTO = BLOCO_DA_FOTO.colunas / BLOCO_DA_FOTO.linhas // 3:4, retrato
function gradeCompacta(f, total, capacidade) {
  const g = ESPACO_MOSAICO
  const larguraUtil = f.largura - MARGEM_MOSAICO * 2
  const alturaUtil = f.altura - MARGEM_MOSAICO - RODAPE_MOSAICO
  const colunas = total <= 2 ? 1 : 2
  const linhas = Math.ceil(total / colunas)
  // largura: o destaque (3/4 da altura das linhas) + o espaço + as colunas de quadros
  const pelaLargura = (larguraUtil - PROPORCAO_DA_FOTO * (linhas - 1) * g - g - (colunas - 1) * g) / (PROPORCAO_DA_FOTO * linhas + colunas)
  const pelaAltura = (alturaUtil - (linhas - 1) * g) / linhas
  const celula = Math.floor(Math.min(pelaLargura, pelaAltura))
  const altura = linhas * celula + (linhas - 1) * g
  const largura = Math.round(altura * PROPORCAO_DA_FOTO)
  const larguraTotal = largura + g + colunas * celula + (colunas - 1) * g
  const x0 = MARGEM_MOSAICO + Math.floor((larguraUtil - larguraTotal) / 2)
  const y0 = MARGEM_MOSAICO + Math.max(0, Math.floor((alturaUtil - altura) / 2))
  const xq = x0 + largura + g
  const quadros = []
  for (let i = 0; i < total; i++) {
    const l = Math.floor(i / colunas)
    const c = i % colunas
    // a última linha com um só (número ímpar): centrado na largura das 2 colunas
    const sozinho = colunas === 2 && l === linhas - 1 && total % 2 === 1
    quadros.push({ x: Math.round(xq + (sozinho ? (celula + g) / 2 : c * (celula + g))), y: y0 + l * (celula + g) })
  }
  return { celula, colunas: colunas + BLOCO_DA_FOTO.colunas, linhas, capacidade, foto: { x: x0, y: y0, largura, altura }, quadros }
}

/*
 * Onde cada quadro vai. O canto de cima à esquerda (BLOCO_DA_FOTO: 3 × 4, retrato) é da foto e do
 * nome; o resto, linha a linha, dos quadros. As colunas e o tamanho do quadro se adaptam à
 * quantidade (arranjoPara); a grade fica centrada no espaço acima do rodapé, e a última linha
 * incompleta (abaixo do bloco) também. `capacidade` é sempre a da grade cheia do formato.
 * → { celula, colunas, linhas, capacidade, foto: { x, y, largura, altura }, quadros: [{ x, y }] }
 */
export function gradeDoMosaico(formato = 'quadrado', n = Infinity) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const alturaUtil = f.altura - MARGEM_MOSAICO - RODAPE_MOSAICO
  const bloco = BLOCO_DA_FOTO.colunas * BLOCO_DA_FOTO.linhas
  // a capacidade: a grade cheia, com as colunas do formato
  const celulaCheia = Math.floor((f.largura - MARGEM_MOSAICO * 2 - ESPACO_MOSAICO * (f.colunas - 1)) / f.colunas)
  const maxLinhas = Math.max(BLOCO_DA_FOTO.linhas, Math.floor((alturaUtil + ESPACO_MOSAICO) / (celulaCheia + ESPACO_MOSAICO)))
  const capacidade = maxLinhas * f.colunas - bloco
  const total = Math.max(0, Math.min(Number.isFinite(n) ? Number(n) || 0 : capacidade, capacidade))
  if (total > 0 && total <= MAX_COMPACTO) return gradeCompacta(f, total, capacidade)

  const { colunas, celula } = arranjoPara(f, Number.isFinite(n) ? total : Infinity)
  const passo = celula + ESPACO_MOSAICO
  const linhas = Math.max(BLOCO_DA_FOTO.linhas, Math.ceil((total + bloco) / colunas))
  const alturaGrade = linhas * passo - ESPACO_MOSAICO
  const y0 = MARGEM_MOSAICO + Math.max(0, Math.floor((alturaUtil - alturaGrade) / 2))
  const x0 = MARGEM_MOSAICO + Math.floor((f.largura - MARGEM_MOSAICO * 2 - (colunas * passo - ESPACO_MOSAICO)) / 2)

  const quadros = []
  for (let l = 0; l < linhas && quadros.length < total; l++) {
    const livres = []
    for (let c = 0; c < colunas; c++) if (!(l < BLOCO_DA_FOTO.linhas && c < BLOCO_DA_FOTO.colunas)) livres.push(c)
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

// sem a extensão: o baixar (useArquivoImagem) põe a do tipo da imagem
export const nomeDoArquivoDoMosaico = (nome = '', formato = 'quadrado') =>
  `mosaico-${String(nome || 'voz').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${formato}`

/*
 * A legenda do post (TikTok, Instagram, X…): a voz, alguns personagens com a obra, a pergunta
 * que puxa comentário, a chamada do app e as hashtags (as fixas da dublagem, a da voz e as das
 * obras mais conhecidas do mosaico). pecas: as que estão no mosaico, na ordem dele.
 * Fica abaixo de 2.200 caracteres (o limite do Instagram).
 */
export const MAX_LEGENDA = 2200
/*
 * A primeira linha da legenda vira o título do post no TikTok (até 90: utils/agendaPosts.js →
 * textosDoTikTok). Começar pelo personagem famoso rende mais que pelo nome da voz (nov/2026: o
 * Daniel LaRusso puxou 513 views, os "Quem já deu voz a…" ficaram em ~170). nomesQueCabem junta
 * "A, B e C" com até `quantos` nomes, sem passar de `max` caracteres.
 */
export const MAX_TITULO = 90
export function nomesQueCabem(nomes = [], max = MAX_TITULO, quantos = 3) {
  const unicos = [...new Set(nomes.map((n) => String(n || '').replace(/\s*\((voz|voice)\)\s*$/i, '').trim()).filter(Boolean))].slice(0, quantos)
  let melhor = ''
  for (let i = 1; i <= unicos.length; i++) {
    const parte = unicos.slice(0, i)
    const texto = parte.length > 1 ? `${parte.slice(0, -1).join(', ')} e ${parte.at(-1)}` : parte[0]
    if (texto.length > max) break
    melhor = texto
  }
  return melhor
}

const TAGS_FIXAS = ['#dublagem', '#dublagembrasileira', '#dubladores', '#vozesdadublagem', '#dublador']
export function legendaDoMosaico({ nome = '', pecas = [] } = {}) {
  const voz = String(nome || '').trim() || 'esta voz'
  const exemplos = pecas.slice(0, 6).map((p) => (p.titulo ? `${p.personagem} (${p.titulo})` : p.personagem))
  // o título: os personagens mais conhecidos na frente ("A, B e C têm a mesma voz no Brasil")
  const FIM = ' têm a mesma voz no Brasil 🎙️'
  const famosos = nomesQueCabem(pecas.map((p) => p.personagem), MAX_TITULO - FIM.length)
  const partes = famosos.includes(' e ') ? [`${famosos}${FIM}`, `As vozes de ${voz}`] : [`🎙️ As vozes de ${voz}`]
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
