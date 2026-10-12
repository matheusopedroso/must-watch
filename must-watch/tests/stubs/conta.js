/* Stub de stores/conta.js para os testes: só o plano (um teste pode trocar: useContaStore().plano = 'gratis') */
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useContaStore = defineStore('conta', () => ({ plano: ref('pro') }))
