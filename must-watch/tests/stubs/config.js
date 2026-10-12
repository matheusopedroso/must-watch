/* Stub de stores/config.js para os testes: só o perfil (o nome que vai na cópia pública das listas) */
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useConfigStore = defineStore('config', () => ({ perfil: ref({ nome: '', sobrenome: '' }) }))
