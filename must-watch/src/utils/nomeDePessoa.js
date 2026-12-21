/*
 * Isto é nome de gente? A wiki às vezes põe no lugar do dublador um número de episódio ("05",
 * "1.01", "S01E05"), um marcador ("A identificar", "Desconhecido") ou só pontuação, e a
 * importação criava uma "pessoa" com esse nome (tela de Dubladores). Usado ao ler a página
 * (dublagemWiki/marcacao.js e textoSimples.js), ao gravar (utils/gravacoesDublagem.js, a última
 * trava) e no filtro "Suspeitos" da tela de Dubladores (admin), para limpar os que já entraram.
 * Só regra; testes em tests/nome-de-pessoa.test.mjs.
 */
import { semAcentoMinusculo } from '@/utils/texto'
const semAcento = semAcentoMinusculo
const comparavel = (t) => semAcento(t).replace(/[\s.,;:!?'"()[\]{}*/\\–—-]+/g, ' ').trim()

/*
 * Marcação de fórum que vem colada no texto (fichas do DubLanet): "[b]Márcio Aguena[/b]", "[i]…[/i]",
 * "[color=red]…[/color]". Sai antes de ler o nome — sem isso a importação cadastrava "[b]Márcio Aguena".
 */
export const MARCACAO_DE_FORUM = /\[\/?(?:b|i|u|s|center|left|right|color|size|font|url|quote)(?:=[^\]]*)?\]/gi
export const semMarcacaoDeForum = (texto) => String(texto || '').replace(MARCACAO_DE_FORUM, '')
const SOBRA_DE_MARCACAO = /\[\/?[a-z]{1,6}\]|\s\[\s*$|\[\s*$|\b(colspan|rowspan|style)\b|\{\{|\}\}/i

// crédito técnico no lugar do personagem ou do ator ("Placas: Marco Moreira" = quem leu as placas): não é papel
const CREDITO_TECNICO = new Set(['placa', 'placas', 'letreiro', 'letreiros', 'inserto', 'insertos', 'insert', 'inserts', 'cartela', 'cartelas'])
export const ehCreditoTecnico = (texto) => CREDITO_TECNICO.has(comparavel(texto))
// "Não creditado" no lugar do personagem: o papel não tem nome (a linha fica, sem o nome do personagem)
export const ehNaoCreditado = (texto) => /^(nao|sem) creditad[oa]s?$|^uncredited$/.test(comparavel(texto))

// marcadores de "não sabemos quem é" (comparados sem acento, sem pontuação nas pontas)
const MARCADORES = new Set([
  'a identificar', 'por identificar', 'a ser identificado', 'a ser identificada', 'ainda nao identificado',
  'ainda nao identificada', 'por definir', 'a confirmar', 'por confirmar', 'nao confirmado', 'nao confirmada',
  'nao encontrado', 'nao encontrada', 'nao identificado', 'nao identificada', 'nao identificados', 'sem identificacao',
  'desconhecido', 'desconhecida', 'desconhecidos', 'a definir', 'indefinido', 'nao informado',
  'nao creditado', 'nao creditada', 'sem credito', 'nenhum', 'ninguem', 'n a', 'na', 'nd', 'tba', 'tbd',
  'unknown', 'varios', 'diversos', 'elenco', 'elenco adicional', 'vozes adicionais', 'outros',
  'sem dublagem', 'nao dublado', 'nao dublada', 'mesmo ator', 'o proprio', 'a propria', 'original',
  // créditos coletivos ou sobras de cabeçalho (cadastrados assim até 11/2026)
  'varios dubladores', 'varias dubladoras', 'varios dubladoras', 'diversos dubladores', 'dublagem', 'dubladores',
  'locucoes', 'locucoes e letreiros', 'creditos', 'creditos amazon', 'ausentes na',
])

/*
 * Para o filtro "Suspeitos" do admin (views/DubladoresView.vue): o que naoEhNomeDePessoa barra e mais o que
 * PARECE nome errado mas pode ser de verdade — aqui não barra a importação, só aponta para o admin olhar:
 *   duas pessoas ("Fulano / Beltrano", "Adna CruzVanessa Alves" — célula sem a quebra de linha,
 *   "Natali Pazete e Marcela Duarte"), pontuação no fim ("Jaime Queiroz?"), nome comprido demais.
 */
const PREFIXOS_COM_MAIUSCULA = /^(mc|mac|de|le|la|di|da|du|van|von|o)$/i
// "Ã©", "Ã§", "â€™", "�": o texto lido na codificação errada (latin1 lido como utf-8 e vice-versa)
const QUEBRADO = /Ã[\u0080-\u00BF]|Ã[©§£¡³ºª­]|â€|\uFFFD/

/*
 * Por que o nome parece errado (o filtro "Suspeitos" mostra; null = parece nome). 21/12/2026: número, parêntese,
 * caractere quebrado e pontuação nas pontas também (o admin ainda achava "Fulano 2", "Fulano,", "Fulano (ep. 1-2)").
 */
export function motivoDoNomeSuspeito(nome) {
  const t = String(nome || '').trim()
  if (naoEhNomeDePessoa(t)) return 'não é nome de pessoa'
  if (QUEBRADO.test(t)) return 'caractere quebrado'
  if (/[()[\]{}]/.test(t)) return 'parêntese no nome'
  if (/\s[-–—]\s/.test(t)) return 'papel junto do nome'
  if (/^[\s,;:.\-–—*/|]+|[,;:\-–—*/|]\s*$/.test(t)) return 'pontuação nas pontas'
  if (/\d/.test(t.replace(/\bn[ºo°]\s*\d+/gi, ''))) return 'número no nome'
  if (/[#@$%&+=<>_~^`\\]/.test(t)) return 'caractere estranho'
  return nomeSuspeitoPorFormato(t) ? 'parece mais de uma pessoa ou não termina certo' : null
}
export const nomeSuspeito = (nome) => motivoDoNomeSuspeito(nome) !== null

/*
 * O nome limpo antes de virar dublador (o ponto único: utils/motorDeImportacao.js → dubladorNoTmdb): sem o papel colado
 * ("Nome - Papel"), sem o parêntese
 * (a nota fica à parte), sem aspas e asterisco, sem pontuação nas pontas ("Fulano," "- Fulano;"), um espaço só, e o
 * "JosÃ© MarÃ§al" consertado (o utf-8 lido como latin1). "Jr." fica.
 */
export function limparNomeDePessoa(nome) {
  let t = String(nome || '')
  if (/Ã[\u0080-\u00BF©§£¡³ºª­]|â€/.test(t)) {
    try {
      const bytes = Uint8Array.from([...t].map((c) => c.charCodeAt(0)))
      if ([...t].every((c) => c.charCodeAt(0) < 256)) t = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch { /* não era isso: fica como veio */ }
  }
  return t
    .split(/\s[-–—]\s/)[0] // "Nome - Papel" (listas de vozes adicionais): o papel não é parte do nome
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s*[([][^)\]]*$/, '') // o parêntese que abriu e não fechou ("Dado Monteiro (1ª voz")
    .replace(/["“”*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s,;:.\-–—/|]+/, '')
    .replace(/[\s,;:\-–—/|?!]+$/, '')
    .replace(/(?<!\b(?:jr|sr|jr|filho))\.$/i, '') // o ponto final sobrando ("Henrique Carlassara."), não o "Jr."
    .trim()
}

function nomeSuspeitoPorFormato(t) {
  if (t.includes('/')) return true
  // "CruzVanessa": minúscula colada numa maiúscula, com 3+ letras dos dois lados (não "McCord", "DeLisle")
  for (const m of t.matchAll(/(\p{L}+)(\p{Lu}\p{Ll}{2,})/gu)) {
    const antes = m[1].replace(/^\p{Lu}/u, '')
    if (/\p{Ll}{2,}$/u.test(m[1]) && !PREFIXOS_COM_MAIUSCULA.test(m[1]) && antes.length >= 3) return true
  }
  const [esq, dir] = t.split(/\s+e\s+/)
  if (dir && esq.split(/\s+/).length >= 2 && dir.split(/\s+/).length >= 2 && /^\p{Lu}/u.test(dir)) return true
  if (/[,;:?!]$/.test(t) || /\p{L}{3,}\.$/u.test(t) && !/\b(jr|sr)\.$/i.test(t)) return true
  return t.split(/\s+/).length >= 6
}

export function naoEhNomeDePessoa(nome) {
  // sobra de marcação ("[b]Fulano", "Fulano[/b]", "Fulano [", "colspan=2 |"): a última trava antes de gravar
  if (SOBRA_DE_MARCACAO.test(String(nome || ''))) return true
  const cru = String(nome || '').trim()
  // link de categoria ou de outra língua ("Categoria:Filmes de 2011", "es:13 fantasmas")
  if (/^(categoria|category|[a-z]{2}(-[a-z]{2,4})?):/i.test(cru)) return true
  // pedaço de "(1ª voz)", "(1ª - 5ª)", "1ª-2ª": ordinal de versão/temporada, ou o parêntese aberto
  if (/\d+\s*[ªº]/.test(cru) || (cru.match(/\(/g) || []).length !== (cru.match(/\)/g) || []).length) return true
  const texto = comparavel(nome)
  if (!texto) return true
  if (CREDITO_TECNICO.has(texto)) return true
  // menos de duas letras (de qualquer alfabeto: "朝倉あき" é nome): "05", "1.01", "2ª", "?"
  if ((texto.match(/\p{L}/gu) || []).length < 2) return true
  // número de episódio ou temporada: "s01e05", "ep 5", "episodio 12", "1x05", "temporada 2"
  if (/^(s\d+\s*e\d+|ep\s*\d+|epis[oó]dio\s*\d+|\d+\s*x\s*\d+|temporada\s*\d+|\d+\s*temporada|parte\s*\d+)$/.test(texto)) return true
  return MARCADORES.has(texto)
}
