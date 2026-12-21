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
const nomeInteiro = (n) => n && !naoEhNomeDePessoa(n) && !motivoDoNomeSuspeito(n) && n.split(/\s+/).length >= 2

// "A/B", "A e B", "AB" colado: mora em utils/classificarNome.js (a importação usa também)
export { partesDoNome } from '@/utils/classificarNome'
import { classeDoNome, partesDoNome } from '@/utils/classificarNome'

export function planoDeConserto(pessoas = []) {
  const porNome = new Map()
  for (const p of pessoas) {
    if (motivoDoNomeSuspeito(p.nome)) continue
    const chave = paraComparar(p.nome)
    // com dois cadastros do mesmo nome, o de mais títulos
    if (!porNome.has(chave) || (porNome.get(chave).obras || 0) < (p.obras || 0)) porNome.set(chave, p)
  }
  /*
   * Além do nome quebrado, num cadastro só do app (quem tem TMDB é pessoa; utils/classificarNome.js) → apagar:
   * papel ou crédito técnico ("Taxista", "Locução") com qualquer número de obras; título ("O Gênio da Bola") com 0–1.
   */
  const motivoDe = (p) => {
    const suspeito = motivoDoNomeSuspeito(p.nome)
    if (suspeito) return suspeito
    if (idTmdb(p.id)) return null
    const classe = classeDoNome(p.nome)
    // o nome INTEIRO é papel ("Locução", "Taxista"): lixo com qualquer número de obras; título, só com 0–1
    if (classe.classe === 'papel') return classe.motivo
    return classe.classe === 'lixo' && !naoEhNomeDePessoa(p.nome) && Number(p.obras) <= 1 ? classe.motivo : null
  }
  const plano = []
  for (const p of pessoas) {
    const motivo = motivoDe(p)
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
    else if (!motivoDoNomeSuspeito(p.nome)) item.acao = 'apagar' // papel ou título (motivoDe acima)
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
