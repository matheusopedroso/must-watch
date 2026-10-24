import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { carregarAvaliacoesPublicas, removerAvaliacaoPublicaFirebase, ocultarAvaliacaoPublicaFirebase, salvarAvaliacaoPublicaFirebase } from '@/services/firebase/avaliacoes'
import { obterUsuarioFirebase, garantirUsuarioFirebase, obterEstadoContaFirebase } from '@/services/firebase/base'
import { notaDublagemValida } from '@/utils/notaDublagem'
import { registrarPendentes } from '@/services/pendentesSincronia'

export const useAvaliacoesStore = defineStore('avaliacoes', () => {
  const dados = useLocalStorage('mustwatch:avaliacoes', {})
  const publicas = useLocalStorage('mustwatch:avaliacoes-publicas-cache', {})
  const publicasAtualizadas = useLocalStorage('mustwatch:avaliacoes-publicas-cache-atualizado', {})
  const TTL_CACHE_PUBLICAS = 10 * 60 * 1000
  /*
   * Avaliação feita (ou apagada) sem internet: fica aqui até subir — quando a conexão volta
   * (services/pendentesSincronia.js) ou ao abrir o app. chave → 'salvar' | 'remover'
   */
  const pendentes = useLocalStorage('mustwatch:avaliacoes-pendentes', {})
  const marcar = (chave, acao) => { pendentes.value = { ...pendentes.value, [chave]: acao } }
  const desmarcar = (chave) => {
    if (!(chave in (pendentes.value || {}))) return
    const copia = { ...pendentes.value }
    delete copia[chave]
    pendentes.value = copia
  }

  /* publica (ou apaga) no banco; erro sobe para quem chamou */
  async function publicar(chave, normalizada) {
    const usuario = await garantirUsuarioFirebase()
    const perfil = await obterEstadoContaFirebase()
    if (!usuario?.uid) return false
    await salvarAvaliacaoPublicaFirebase(usuario.uid, chave, normalizada, {
      nome: perfil?.nome || usuario.displayName || 'Visitante',
      foto: perfil?.foto || usuario.photoURL || '',
    })
    publicasAtualizadas.value = { ...publicasAtualizadas.value, [chave]: 0 }
    return true
  }
  async function despublicar(chave) {
    const usuario = await garantirUsuarioFirebase()
    if (!usuario?.uid) return false
    await removerAvaliacaoPublicaFirebase(usuario.uid, chave)
    publicasAtualizadas.value = { ...publicasAtualizadas.value, [chave]: 0 }
    return true
  }

  /* o que ficou pendente → quantas subiram (só chama o Firebase se houver alguma) */
  async function subirPendentes() {
    let subiram = 0
    for (const [chave, acao] of Object.entries(pendentes.value || {})) {
      try {
        const local = normalizar(dados.value?.[chave])
        const ok = acao === 'remover' ? await despublicar(chave) : local ? await publicar(chave, local) : true
        if (ok) { desmarcar(chave); subiram += 1 }
      } catch { /* continua pendente */ }
    }
    return subiram
  }
  registrarPendentes('avaliacoes', subirPendentes)
  // ao abrir o app (com internet): o que ficou de antes
  if (typeof navigator !== 'undefined' && navigator.onLine !== false && Object.keys(pendentes.value || {}).length) {
    setTimeout(() => subirPendentes(), 4000)
  }

  const normalizar = (valor) => {
    if (!valor || typeof valor !== 'object') return null
    const nota = Number.isInteger(Number(valor.nota)) && Number(valor.nota) >= 0 && Number(valor.nota) <= 10
      ? Number(valor.nota)
      : null
    const tags = Array.isArray(valor.tags)
      ? [...new Set(valor.tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 20)
      : []
    const descricao = typeof valor.descricao === 'string' ? valor.descricao.trim().slice(0, 2000) : ''
    const spoiler = Boolean(valor.spoiler)
    const oculto = Boolean(valor.oculto)
    const atualizadoEm = Number(valor.atualizadoEm) || Date.now()
    return { nota, notaDublagem: notaDublagemValida(valor.notaDublagem), tags, descricao, spoiler, oculto, atualizadoEm }
  }

  const normalizarPublica = (valor) => ({
    id: String(valor?.id || valor?.userId || ''),
    userId: String(valor?.userId || ''),
    nota: Number.isInteger(Number(valor?.nota)) ? Number(valor.nota) : null,
    notaDublagem: notaDublagemValida(valor?.notaDublagem),
    tags: Array.isArray(valor?.tags) ? valor.tags.map((tag) => String(tag)).filter(Boolean).slice(0, 20) : [],
    descricao: typeof valor?.descricao === 'string' ? valor.descricao : '',
    spoiler: Boolean(valor?.spoiler),
    oculto: Boolean(valor?.oculto),
    nome: String(valor?.nome || 'Visitante'),
    foto: String(valor?.foto || ''),
    atualizadoEm: Number(valor?.atualizadoEm) || 0,
    isMine: Boolean(valor?.isMine),
  })

  function obter(chave) {
    if (!chave) return null
    return normalizar(dados.value?.[chave])
  }

  async function salvar(chave, avaliacao) {
    if (!chave) return { publicada: false }
    const normalizada = normalizar({ ...avaliacao, atualizadoEm: Date.now() })
    dados.value = {
      ...dados.value,
      [chave]: normalizada,
    }

    marcar(chave, 'salvar')
    try {
      if (!(await publicar(chave, normalizada))) return { publicada: false }
      desmarcar(chave)
      return { publicada: true }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível publicar a avaliação no Firebase (fica pendente):', erro)
      return { publicada: false, pendente: true }
    }
  }

  async function remover(chave) {
    if (!chave || !dados.value?.[chave]) return { publicada: false }
    const copia = { ...dados.value }
    delete copia[chave]
    dados.value = copia

    marcar(chave, 'remover')
    try {
      if (await despublicar(chave)) {
        desmarcar(chave)
        return { publicada: true }
      }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível remover a avaliação pública (fica pendente):', erro)
    }
    return { publicada: false }
  }

  async function carregarPublicas(chave) {
    if (!chave) return []
    try {
      const usuario = await obterUsuarioFirebase()
      const perfil = await obterEstadoContaFirebase()
      const uid = usuario?.uid || ''
      const admin = Boolean(perfil?.admin)
      const nomePerfil = perfil?.nome || usuario?.displayName || 'Visitante'
      const fotoPerfil = perfil?.foto || usuario?.photoURL || ''
      const cacheValido = Array.isArray(publicas.value?.[chave])
        && Date.now() - Number(publicasAtualizadas.value?.[chave] || 0) < TTL_CACHE_PUBLICAS
      let resultado = cacheValido
        ? publicas.value[chave].map((item) => ({ ...item }))
        : await carregarAvaliacoesPublicas(chave)

      // Avaliações antigas que ainda estavam somente no localStorage são
      // publicadas automaticamente na primeira abertura da aba.
      const local = obter(chave)
      if (uid && local && !resultado.some((item) => item.userId === uid)) {
        await salvarAvaliacaoPublicaFirebase(uid, chave, local, {
          nome: nomePerfil,
          foto: fotoPerfil,
        })
        resultado = [
          ...resultado,
          {
            id: uid,
            userId: uid,
            ...local,
            nome: nomePerfil,
            foto: fotoPerfil,
          },
        ]
      }

      // Corrige automaticamente avaliações antigas que foram publicadas como
      // "Visitante" antes do perfil Google estar disponível.
      if (uid && nomePerfil !== 'Visitante') {
        const minhaAvaliacao = resultado.find((item) => item.userId === uid)
        if (minhaAvaliacao && (!minhaAvaliacao.nome || minhaAvaliacao.nome === 'Visitante' || minhaAvaliacao.foto !== fotoPerfil)) {
          await salvarAvaliacaoPublicaFirebase(uid, chave, {
            nota: minhaAvaliacao.nota,
            notaDublagem: minhaAvaliacao.notaDublagem, // regravar o nome não pode apagar a nota da dublagem
            tags: minhaAvaliacao.tags,
            descricao: minhaAvaliacao.descricao,
            spoiler: minhaAvaliacao.spoiler,
            oculto: minhaAvaliacao.oculto,
            atualizadoEm: minhaAvaliacao.atualizadoEm,
          }, {
            nome: nomePerfil,
            foto: fotoPerfil,
          })
          resultado = resultado.map((item) => item.userId === uid
            ? { ...item, nome: nomePerfil, foto: fotoPerfil }
            : item)
        }
      }

      const normalizadas = resultado
        .map((item) => normalizarPublica({ ...item, isMine: Boolean(uid && item.userId === uid) }))
        .filter((item) => item.nota !== null)
        .filter((item) => admin || !item.oculto)
        .sort((a, b) => Number(b.atualizadoEm || 0) - Number(a.atualizadoEm || 0))

      publicas.value = {
        ...publicas.value,
        [chave]: normalizadas,
      }
      publicasAtualizadas.value = {
        ...publicasAtualizadas.value,
        [chave]: Date.now(),
      }
      return normalizadas
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as avaliações públicas:', erro)
      return Array.isArray(publicas.value?.[chave]) ? publicas.value[chave] : []
    }
  }

  async function moderar(chave, userId, oculto = true) {
    if (!chave || !userId) return false

    try {
      const perfil = await obterEstadoContaFirebase(true)
      if (!perfil?.admin) return false

      const ok = await ocultarAvaliacaoPublicaFirebase(chave, userId, oculto)
      if (!ok) return false

      const atuais = Array.isArray(publicas.value?.[chave]) ? publicas.value[chave] : []
      publicas.value = {
        ...publicas.value,
        [chave]: atuais
          .map((item) => item.userId === String(userId) ? { ...item, oculto: Boolean(oculto) } : item)
          .filter((item) => perfil.admin || !item.oculto),
      }
      return true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível moderar a avaliação:', erro)
      return false
    }
  }

  function publicasPara(chave) {
    return Array.isArray(publicas.value?.[chave]) ? publicas.value[chave].map(normalizarPublica) : []
  }

  const total = computed(() => Object.keys(dados.value || {}).length)

  return {
    dados,
    publicas,
    obter,
    salvar,
    remover,
    carregarPublicas,
    moderar,
    publicasPara,
    total,
  }
})
