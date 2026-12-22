/*
 * O que uma importação ensina para a próxima (ModalImportarDublagem):
 * - "É Gaby Milani?": o nome da ficha ia virar pessoa nova, mas parece alguém do app escrito de outro jeito
 *   (utils/dubladorParecido.js → sugestaoDeMesmaPessoa). Aceitar troca a voz da linha por essa pessoa e, ao
 *   importar, o nome fica aprendido: a próxima importação já vai direto para ela.
 * - Escolher à mão o ator de uma linha que não casou ("quem é Kittisak?"): só o admin grava a escolha na obra
 *   (dublagens/{obra}.escolhas), e a próxima importação da mesma ficha já vem com ela.
 * Falhar aqui não desfaz a importação: só avisa no console.
 */
import { mesmoDublador } from '@/utils/listaImportacao'
import { idDaPendencia } from '@/utils/pendenciasDublagem'

export function useMemoriaDaImportacao() {
  const aprendidos = new Map() // nome da ficha → { id, local, nome }

  function usarSugestao(l, d) {
    const s = d.sugestao
    if (!s) return
    const original = d.corrigidoDe || d.nome
    Object.assign(d, { id: s.id, local: s.local || null, nome: s.nome, foto: s.foto || d.foto || null, corrigidoDe: original, sugestao: null })
    aprendidos.set(original, { id: s.id || null, local: s.local || null, nome: s.nome })
    // já era a voz cadastrada deste ator: não entra de novo (a linha só completa o que faltar)
    if (l.existentes?.some((e) => mesmoDublador(e, d))) l.novos = (l.novos || []).filter((x) => x !== d)
  }

  /* "É pessoa": o nome que a prévia tirou entra e fica aprendido (a próxima importação não tira de novo) */
  function devolverNome(original, pessoa) {
    aprendidos.set(original, { id: pessoa.id || null, local: pessoa.local || null, nome: pessoa.nome })
  }

  async function aprenderNomes() {
    if (!aprendidos.size) return
    try {
      const [{ salvarApelidoDublagem }, { normalizarNome }] = await Promise.all([import('@/repositorios/pessoas'), import('@/services/dublagemWiki/marcacao')])
      await Promise.all([...aprendidos].map(([nome, pessoa]) => salvarApelidoDublagem(normalizarNome(nome), pessoa)))
    } catch (erro) {
      console.warn('[Must Watch] O nome não ficou aprendido para a próxima importação:', erro?.message || erro)
    }
    aprendidos.clear()
  }

  /* as escolhas à mão das linhas importadas (só o admin chama) */
  async function lembrarEscolhas(chave, selecionadas) {
    const mapa = Object.fromEntries(selecionadas
      .filter((l) => l.como === 'escolha' && ['manual', 'local', 'personagem'].includes(l.jeito) && l.ator?.id)
      .map((l) => [idDaPendencia(l.linha), l.ator.soNoApp ? String(l.ator.id) : Number(l.ator.id)])
      .filter(([id]) => id))
    if (!Object.keys(mapa).length) return
    try {
      // o nome do repositório é o mesmo desta função: entra como gravarEscolhas
      const { lembrarEscolhas: gravarEscolhas } = await import('@/repositorios/dublagens/pendencias')
      await gravarEscolhas(chave, mapa)
    } catch (erro) {
      console.warn('[Must Watch] A escolha do ator não ficou guardada para a próxima importação:', erro?.message || erro)
    }
  }

  // modal aberto de novo: nada do que foi aceito antes (e não importado) vale para a obra nova
  const esquecer = () => aprendidos.clear()

  return { usarSugestao, devolverNome, aprenderNomes, lembrarEscolhas, esquecer }
}
