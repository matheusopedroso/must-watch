/*
 * "Consertar nomes" (admin, filtro Suspeitos da tela Dubladores; 21/12/2026): o plano para os dubladores com nome
 * errado, a partir do índice da Busca (já no aparelho: nenhuma leitura). Nada é gravado aqui — a tela mostra o antes
 * e o depois de cada um e o admin aplica, um por vez (components/admin/ConsertarNomes.vue).
 *   apagar   — não é pessoa ("1ª-2ª", "Categoria:Filmes", "2015-presente"): sai das obras; o ator fica "sem dublador
 *              identificado" (services/firebase/dublagens/exclusoes.js → excluirDubladorFirebase)
 *   juntar   — o nome limpo é de alguém que já existe ("Leandro Vila," → Leandro Vila): as obras passam para ele
 *   renomear — o nome limpo ainda não existe ("Henrique Carlassara." → Henrique Carlassara): a pessoa do app passa a
 *              ter o nome certo (as obras vão para o cadastro com o nome limpo)
 *   dividir  — duas pessoas num nome ("Arthur Salerno/Hector Gomes", "Adna CruzVanessa Alves"): as obras ficam com AS
 *              DUAS (a ficha creditava as duas no papel; quem é quem, a ficha não diz), cada uma a existente ou uma nova
 *   conferir — à mão: número que pode ser de verdade ("MPB-4"), nome de uma palavra só, "Fulano ou Beltrano"
 * Testes: tests/conserto-de-nomes.test.mjs
 */
import { limparNomeDePessoa, motivoDoNomeSuspeito, naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { idLocalDe } from '@/utils/pessoaLocal'
import { paraComparar } from '@/utils/texto'

export const ACOES_DO_CONSERTO = ['apagar', 'juntar', 'renomear', 'dividir', 'conferir']

// sobra de cabeçalho com ano ("2015-presente", "1983-Presente", "Anos 80"): não é pessoa
const SO_TEMPO = /^(\d{4}\s*[-–]\s*(presente|atual|\d{4})|anos\s+\d{2,4})$/i
const idTmdb = (id) => (/^\d+$/.test(String(id)) ? Number(id) : null)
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

export function planoDeConserto(pessoas = []) {
  const porNome = new Map()
  for (const p of pessoas) {
    if (motivoDoNomeSuspeito(p.nome)) continue
    const chave = paraComparar(p.nome)
    // com dois cadastros do mesmo nome, o de mais títulos
    if (!porNome.has(chave) || (porNome.get(chave).obras || 0) < (p.obras || 0)) porNome.set(chave, p)
  }
  const plano = []
  for (const p of pessoas) {
    const motivo = motivoDoNomeSuspeito(p.nome)
    if (!motivo) continue
    const limpo = limparNomeDePessoa(p.nome)
    const item = { id: String(p.id), nome: p.nome, obras: Number(p.obras) || 0, motivo, limpo, acao: 'conferir', destino: null }
    const limpoServe = nomeInteiro(limpo)
    const partes = partesDoNome(p.nome)
    if (partes.length) {
      item.acao = 'dividir'
      item.destinos = partes.map((nome) => {
        const existente = porNome.get(paraComparar(nome))
        return existente
          ? { id: idTmdb(existente.id), local: idTmdb(existente.id) ? null : String(existente.id), nome: existente.nome }
          : { id: null, local: idLocalDe(nome), nome }
      })
    } else if (naoEhNomeDePessoa(p.nome) && !limpoServe) item.acao = 'apagar'
    else if (SO_TEMPO.test(String(p.nome).trim())) item.acao = 'apagar'
    else if (limpoServe && limpo !== p.nome) {
      const existente = porNome.get(paraComparar(limpo))
      if (existente && String(existente.id) !== String(p.id)) {
        item.acao = 'juntar'
        item.destino = { id: idTmdb(existente.id), local: idTmdb(existente.id) ? null : String(existente.id), nome: existente.nome }
      } else if (!idTmdb(p.id)) {
        item.acao = 'renomear'
        item.destino = { id: null, local: idLocalDe(limpo), nome: limpo }
      }
    }
    plano.push(item)
  }
  const ordem = (a) => ACOES_DO_CONSERTO.indexOf(a.acao)
  return plano.sort((a, b) => ordem(a) - ordem(b) || b.obras - a.obras || a.nome.localeCompare(b.nome))
}
