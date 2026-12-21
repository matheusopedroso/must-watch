/*
 * Quem é pessoa (21/12/2026). A importação lia como dublador o que era papel ("Taxista", "Morador 1",
 * "Filho do Padeiro"), crédito técnico ("Locução", "Placas"), personagem ("Agumon") ou título de episódio
 * ("O Gênio da Bola"). Medição no índice de 21/12: quem tem cadastro no TMDB é praticamente sempre pessoa
 * (3 casos em 2.405); o lixo está nos cadastros só do app, com 0–1 obra.
 *
 *   classeDoNome(nome, { conhecida, personagens }) → { classe, motivo, partes? }
 *     conhecida:   achou no TMDB ou já é dublador do app com 2+ obras (vence a palavra de papel: "Almirante", "Pelé")
 *     personagens: Set dos personagens da obra, sem acento e minúsculos (elenco do TMDB e da ficha)
 *   classe: 'pessoa' | 'papel' | 'lixo' | 'dividir' (partes) | 'duvida' (uma palavra, sem TMDB nem cadastro)
 *
 * Quem usa: utils/motorDeImportacao.js (papel e lixo ficam de fora da prévia, com o motivo; dá para devolver),
 * utils/consertoDeNomes.js (o Consertar nomes). Testes em tests/classificar-nome.test.mjs.
 */
import { limparNomeDePessoa, motivoDoNomeSuspeito, naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { semAcentoMinusculo } from '@/utils/texto'

export const MOTIVOS_FORA = {
  papel: 'parece papel ou crédito técnico, não pessoa',
  personagem: 'é o nome de um personagem da obra',
  titulo: 'parece título de episódio ou de obra',
  palavra: 'não é nome de pessoa',
}

// crédito técnico: a 1ª palavra basta ("Vozes Adicionais", "Letreiros e Placas")
const TECNICOS = new Set(['locucao', 'locucoes', 'placas', 'placa', 'letreiros', 'letreiro', 'narracao', 'insert', 'inserts',
  'coro', 'coral', 'vozes', 'voz', 'cancoes', 'cancao', 'musicas', 'figurantes', 'figurante', 'multidao', 'elenco', 'creditos'])
// papel: a 1ª palavra, com no máximo número, "(…)" ou "do/da …" depois ("Morador 1", "Filho do Padeiro", "Garçom (ep. 3)")
const PAPEIS = new Set(`narrador narradora taxista morador moradora policial policia garcom garconete guarda soldado vendedor
vendedora reporter apresentador apresentadora locutor locutora medico medica enfermeiro enfermeira padeiro padeira motorista
seguranca crianca menino menina garoto garota homem mulher senhor senhora velho velha idoso idosa aluno aluna professor professora
cliente funcionario funcionaria recepcionista atendente piloto capitao sargento tenente general almirante rei rainha principe
princesa monstro robo alienigena filho filha pai mae irmao irma esposa marido namorada namorado amigo amiga vizinho vizinha chefe
juiz juiza advogado advogada ladrao bandido pirata cantor cantora anunciante entregador entregadora carteiro porteiro porteira
bombeiro jornalista radialista comentarista operador operadora agente detetive doutor doutora cozinheiro cozinheira empregada
mordomo fazendeiro pescador marinheiro cowboy caubói xerife prefeito presidente ministro bebe bebes torcedor torcida publico
convidado convidada passageiro passageira estudante paciente cientista assistente secretaria secretario fantasma zumbi`.split(/\s+/))
// palavras soltas que já entraram como nome ("Ausente", "Confirmar")
const SOLTAS = new Set(['ausente', 'confirmar', 'a confirmar', 'indefinido', 'indefinida', 'desconhecido', 'desconhecida', 'nenhum',
  'nenhuma', 'n/a', 'tbd', 'outros', 'outras', 'diversos', 'diversas', 'sem dublagem', 'original', 'personagens', 'por',
  'inaudivel', 'jr', 'jr.', 'sr', 'sr.', 'dublador', 'dubladora', 'dublagem', 'diretor', 'diretora', 'direcao'])
const RESTO_DE_PAPEL = /^(#?\d+|[ivx]+|\(.*\)|(do|da|de|dos|das|e)\s.+)?$/i

const PREFIXOS = /^(mc|mac|de|le|la|di|da|du|van|von|o)$/i
const nomeInteiro = (n) => n && !naoEhNomeDePessoa(n) && !motivoDoNomeSuspeito(n) && n.split(/\s+/).length >= 2

/*
 * As pessoas de um nome com duas: "A/B", "A e B" (os dois com 2+ palavras: "Cláudio Corrêa e Castro" é um nome só) e
 * "Adna CruzVanessa Alves" (a quebra de linha que sumiu da célula). "A ou B" é dúvida: não divide. [] = não é o caso.
 */
export function partesDoNome(nome) {
  const t = String(nome || '').trim()
  if (/\sou\s/i.test(t)) return []
  let partes = []
  if (t.includes('/')) partes = t.split(/\s*\/\s*/)
  else if (/\s+e\s+/.test(t)) partes = t.split(/\s+e\s+/)
  else {
    const m = [...t.matchAll(/(\p{L}+)(\p{Lu}\p{Ll}{2,})/gu)].find((x) => /\p{Ll}{2,}$/u.test(x[1]) && !PREFIXOS.test(x[1]) && x[1].replace(/^\p{Lu}/u, '').length >= 3)
    if (m) partes = [t.slice(0, m.index + m[1].length), t.slice(m.index + m[1].length)]
  }
  partes = partes.map((p) => limparNomeDePessoa(p))
  return partes.length >= 2 && partes.every(nomeInteiro) ? partes : []
}

/* o nome é um papel? → o motivo, ou null */
function motivoDePapel(nome) {
  const t = semAcentoMinusculo(String(nome || '')).replace(/\s+/g, ' ').trim()
  const [primeira = '', ...resto] = t.split(' ')
  if (TECNICOS.has(primeira)) return MOTIVOS_FORA.papel
  if (PAPEIS.has(primeira) && RESTO_DE_PAPEL.test(resto.join(' '))) return MOTIVOS_FORA.papel
  return null
}

export function classeDoNome(nome, { conhecida = false, personagens = null } = {}) {
  const cru = String(nome || '').trim()
  const normal = semAcentoMinusculo(cru).replace(/\s+/g, ' ')
  const partes = partesDoNome(cru)
  if (partes.length) return { classe: 'dividir', motivo: 'parece mais de uma pessoa', partes }
  // o papel vem antes do suspeito: "Garçom (ep. 3)" é papel, não "parêntese no nome"
  const papel = motivoDePapel(cru)
  if (papel && !conhecida) return { classe: 'papel', motivo: papel }
  if (personagens?.has?.(normal) && !conhecida) return { classe: 'papel', motivo: MOTIVOS_FORA.personagem }
  // lixo de leitura ("Categoria:…", "1ª-2ª", marcação) sai sempre; as suspeitas leves (CamelCase, número:
  // "MariMoon", "MPB-4") não valem contra quem o TMDB ou o app já conhece
  if (naoEhNomeDePessoa(cru)) return { classe: 'lixo', motivo: motivoDoNomeSuspeito(cru) || MOTIVOS_FORA.palavra }
  const suspeito = conhecida ? null : motivoDoNomeSuspeito(cru)
  if (suspeito) return { classe: 'lixo', motivo: suspeito }
  if (SOLTAS.has(normal)) return { classe: 'lixo', motivo: MOTIVOS_FORA.palavra }
  const palavras = normal.split(' ').filter(Boolean)
  // "O Gênio da Bola", "A Namorada do Zezé": artigo + 3 palavras ou mais
  if (/^(o|a|os|as|um|uma)$/.test(palavras[0]) && palavras.length >= 3 && !conhecida) return { classe: 'lixo', motivo: MOTIVOS_FORA.titulo }
  if (palavras.length === 1 && !conhecida) return { classe: 'duvida', motivo: 'uma palavra só, sem cadastro no TMDB' }
  return { classe: 'pessoa', motivo: null }
}

/* os personagens da obra (elenco do TMDB e linhas da ficha), sem acento e minúsculos, para o classeDoNome */
export function personagensDaObra(...listas) {
  const saida = new Set()
  for (const lista of listas) {
    for (const item of lista || []) {
      for (const p of String(item?.personagem || '').split(/\s+\/\s+/)) {
        const n = semAcentoMinusculo(p).replace(/\s+/g, ' ').trim()
        if (n.length >= 3) saida.add(n)
      }
    }
  }
  return saida
}
