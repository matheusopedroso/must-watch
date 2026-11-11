/*
 * Puxar as amostras de voz da Dublagem Wiki para um dublador: acha a página, baixa os áudios (pelo
 * servidor: a Fandom não deixa o navegador baixar de outro site), corta o começo em mp3 e envia ao
 * Storage. Não grava a lista: quem chama junta com as que já existem e salva (stores/pessoas.js →
 * salvarAmostras), para o modal e o lote avisarem cada um do seu jeito.
 *   components/pessoa/ModalAmostrasVoz.vue  ("Puxar da Dublagem Wiki")
 *   components/admin/AmostrasEmLote.vue      (Admin → Completar dubladores → Vozes da wiki)
 *
 * puxarAmostrasDaWiki({ pessoaId, nome, amostras, pagina, aoAndar })
 *   → { status: 'puxado' | 'ja-tem' | 'sem-pagina' | 'sem-amostra' | 'erro', novas, faltou, mensagem, url }
 */
import { MAX_DURACAO_WIKI, amostrasDaWikiQueFaltam, caminhoDeAudioNovo } from '@/utils/amostrasVoz'


export async function puxarAmostrasDaWiki({ pessoaId, nome, amostras = [], pagina = null, aoAndar = () => {} }) {
  const [{ buscarPerfilDubladorWiki }, { baixarAudioWiki }, audioAmostra, { enviarAudioAmostra }] = await Promise.all([
    import('@/services/dublagemWiki/perfis'), import('@/services/dublagemWiki/api'),
    import('@/services/audioAmostra'), import('@/repositorios/amostrasVoz'),
  ])
  aoAndar('Procurando a página na wiki…')
  // a página já ligada ao perfil profissional; sem ela, pelo nome exato
  const perfil = (pagina ? await buscarPerfilDubladorWiki(nome, { pagina }).catch(() => null) : null)
    || await buscarPerfilDubladorWiki(nome, { exato: true })
  if (!perfil) return { status: 'sem-pagina', novas: [], faltou: 0 }
  const url = perfil.pagina?.url || null
  if (!perfil.amostras?.length) return { status: 'sem-amostra', novas: [], faltou: 0, url }

  // até 2 da wiki por dublador (somando as que já vieram dela), sem passar do limite da lista
  const faltam = amostrasDaWikiQueFaltam(amostras, perfil.amostras)
  if (!faltam.length) return { status: 'ja-tem', novas: [], faltou: 0, url }

  const novas = []
  let mensagem = ''
  for (const [n, x] of faltam.entries()) {
    aoAndar(`Puxando ${n + 1} de ${faltam.length}…`)
    try {
      const buffer = await audioAmostra.lerAudio(await baixarAudioWiki(x.arquivo))
      const fim = Math.min(buffer.duration, MAX_DURACAO_WIKI)
      const mp3 = await audioAmostra.trechoEmMp3(buffer, 0, fim)
      const caminho = caminhoDeAudioNovo(pessoaId)
      const link = await enviarAudioAmostra(caminho, mp3)
      novas.push({ c: caminho, a: link, d: Math.round(fim * 10) / 10, t: x.rotulo, w: x.arquivo })
    } catch (e) {
      mensagem = e?.message || String(e)
      console.warn('[Must Watch] Amostra da wiki não veio:', x.arquivo, mensagem)
    }
  }
  const faltou = faltam.length - novas.length
  return { status: novas.length ? 'puxado' : 'erro', novas, faltou, mensagem, url }
}
