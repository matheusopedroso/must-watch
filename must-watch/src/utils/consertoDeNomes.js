/*
 * "Consertar nomes" (admin, filtro Suspeitos da tela Dubladores; 21/12/2026): o plano para os dubladores com nome
 * errado, a partir do índice da Busca (já no aparelho: nenhuma leitura). Nada é gravado aqui — a tela mostra o antes
 * e o depois de cada um e o admin aplica, um por vez (components/admin/ConsertarNomes.vue).
 *   apagar   — não é pessoa ("1ª-2ª", "Categoria:Filmes", "2015-presente"): sai das obras; o ator fica "sem dublador
 *              identificado" (services/firebase/dublagens/exclusoes.js → excluirDubladorFirebase)
 *   juntar   — o nome limpo é de alguém que já existe ("Leandro Vila," → Leandro Vila): as obras passam para ele
 *   renomear — o nome limpo ainda não existe ("Henrique Carlassara." → Henrique Carlassara): a pessoa do app passa a
 *              ter o nome certo (as obras vão para o cadastro com o nome limpo)
 *   conferir — à mão: duas pessoas num nome, número que pode ser de verdade ("MPB-4"), nome de uma palavra só
 * Testes: tests/conserto-de-nomes.test.mjs
 */
import { limparNomeDePessoa, motivoDoNomeSuspeito, naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { idLocalDe } from '@/utils/pessoaLocal'
import { paraComparar } from '@/utils/texto'

export const ACOES_DO_CONSERTO = ['apagar', 'juntar', 'renomear', 'conferir']

// sobra de cabeçalho com ano ("2015-presente", "1983-Presente", "Anos 80"): não é pessoa
const SO_TEMPO = /^(\d{4}\s*[-–]\s*(presente|atual|\d{4})|anos\s+\d{2,4})$/i
const idTmdb = (id) => (/^\d+$/.test(String(id)) ? Number(id) : null)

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
    const limpoServe = limpo && !naoEhNomeDePessoa(limpo) && !motivoDoNomeSuspeito(limpo) && limpo.split(/\s+/).length >= 2
    if (naoEhNomeDePessoa(p.nome) && !limpoServe) item.acao = 'apagar'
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
