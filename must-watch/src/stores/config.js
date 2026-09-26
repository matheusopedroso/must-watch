/* Configurações do app: agenda da semana e filtros da Sessão do dia */
import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'

/* Gêneros de FILME do TMDB (séries usam uma lista um pouco diferente — fica para depois) */
export const CATALOGO_GENEROS = [
  { id: 28, nome: 'Ação' },
  { id: 12, nome: 'Aventura' },
  { id: 16, nome: 'Animação' },
  { id: 35, nome: 'Comédia' },
  { id: 80, nome: 'Crime' },
  { id: 99, nome: 'Documentário' },
  { id: 18, nome: 'Drama' },
  { id: 10751, nome: 'Família' },
  { id: 14, nome: 'Fantasia' },
  { id: 36, nome: 'História' },
  { id: 27, nome: 'Terror' },
  { id: 10402, nome: 'Música' },
  { id: 9648, nome: 'Mistério' },
  { id: 10749, nome: 'Romance' },
  { id: 878, nome: 'Ficção científica' },
  { id: 53, nome: 'Suspense' },
  { id: 10752, nome: 'Guerra' },
  { id: 37, nome: 'Faroeste' },
]

/* Um gênero por dia da semana (índice 0 = domingo, igual a Date.getDay()) */
export const AGENDA_PADRAO = [
  { dia: 'dom', genero: 18, nome: 'Drama' },
  { dia: 'seg', genero: 878, nome: 'Ficção científica' },
  { dia: 'ter', genero: 53, nome: 'Suspense' },
  { dia: 'qua', genero: 35, nome: 'Comédia' },
  { dia: 'qui', genero: 27, nome: 'Terror' },
  { dia: 'sex', genero: 28, nome: 'Ação' },
  { dia: 'sáb', genero: 12, nome: 'Aventura' },
]

export const FILTROS_PADRAO = {
  paginasMax: 20,
  anoMin: 1970,
  duracaoMax: 240,
  streamingAtivo: false,
  streamingSelecionados: [],
}

export const useConfigStore = defineStore('config', () => {
  // useLocalStorage lê e grava sozinho: mudou o valor, já está salvo
  const agenda = useLocalStorage(
    'mustwatch:agenda',
    AGENDA_PADRAO.map((a) => ({ ...a })),
  )
  const filtros = useLocalStorage(
    'mustwatch:filtros',
    { ...FILTROS_PADRAO },
    { mergeDefaults: true },
  )

  function definirGeneroDoDia(indiceDia, generoId) {
    const genero = CATALOGO_GENEROS.find((g) => g.id === generoId)
    if (!genero) return
    agenda.value[indiceDia] = { ...agenda.value[indiceDia], genero: genero.id, nome: genero.nome }
  }
  function restaurarAgenda() {
    agenda.value = AGENDA_PADRAO.map((a) => ({ ...a }))
  }

  return { agenda, filtros, definirGeneroDoDia, restaurarAgenda }
})
