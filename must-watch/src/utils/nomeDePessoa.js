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
])

export function naoEhNomeDePessoa(nome) {
  // sobra de marcação ("[b]Fulano", "Fulano[/b]", "Fulano [", "colspan=2 |"): a última trava antes de gravar
  if (SOBRA_DE_MARCACAO.test(String(nome || ''))) return true
  const texto = comparavel(nome)
  if (!texto) return true
  if (CREDITO_TECNICO.has(texto)) return true
  // menos de duas letras (de qualquer alfabeto: "朝倉あき" é nome): "05", "1.01", "2ª", "?"
  if ((texto.match(/\p{L}/gu) || []).length < 2) return true
  // número de episódio ou temporada: "s01e05", "ep 5", "episodio 12", "1x05", "temporada 2"
  if (/^(s\d+\s*e\d+|ep\s*\d+|epis[oó]dio\s*\d+|\d+\s*x\s*\d+|temporada\s*\d+|\d+\s*temporada|parte\s*\d+)$/.test(texto)) return true
  return MARCADORES.has(texto)
}
