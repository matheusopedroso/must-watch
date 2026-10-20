/*
 * Foca o campo da Busca (id="campo-busca", views/BuscaView.vue). A tela pode estar montando quando
 * isto é chamado (o atalho "/" navega e foca na sequência): tenta por alguns quadros.
 * Quem chama: o atalho "/" do teclado (App.vue) e o 2º toque na aba Buscar (TabBar.vue). Abrir a
 * Busca não foca sozinho: no celular, o teclado subia por cima dos atalhos e do "Em alta".
 */
export async function focarCampoBusca({ selecionar = false } = {}) {
  for (let i = 0; i < 10; i++) {
    const campo = typeof document !== 'undefined' ? document.getElementById('campo-busca') : null
    if (campo) {
      campo.focus()
      if (selecionar) campo.select?.()
      return true
    }
    await new Promise((ok) => requestAnimationFrame(ok))
  }
  return false
}
