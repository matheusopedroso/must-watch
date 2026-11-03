/*
 * Os padrões visuais (src/assets/base/_variaveis.scss): o menor texto é --texto-min (12px) e os
 * cantos são os três do app (--raio-sx 8px, --raio 16px, --raio-pilula). A padronização vai tela a
 * tela: cada tela revisada entra em PADRONIZADOS, e daí em diante este teste não deixa voltar.
 *   texto: nenhum font-size abaixo de 12px (no CSS global, em todo lugar menos o admin)
 *   canto: só os tokens, 50% (redondo), inherit e os 2px das bolinhas — sem px soltos (um por canto vale)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// a página do título (out/2026): ela, as abas, os modais e as seções que ela monta
const PADRONIZADOS = [
  'src/views/DetalhesView.vue',
  ...readdirSync('src/components/titulo').filter((n) => n.endsWith('.vue')).map((n) => `src/components/titulo/${n}`),
  'src/components/Abas.vue', 'src/components/AcaoIcone.vue', 'src/components/CartaoPessoa.vue', 'src/components/ColecaoTitulo.vue',
  'src/components/DubladoresDestaque.vue', 'src/components/GaleriaImagens.vue', 'src/components/MaisDoElenco.vue', 'src/components/OndeAssistir.vue',
  'src/components/SeloPlano.vue', 'src/components/TitulosRelacionados.vue', 'src/components/TrailerTitulo.vue', 'src/components/banner/CartaoFicha.vue',
  // a Início (nov/2026): a HomeView e tudo o que ela monta (faixas, banner, carrossel, modais)
  'src/components/AgoraNaPluto.vue', 'src/components/AmbienteCena.vue', 'src/components/BannerEscolhas.vue',
  'src/components/BotaoLista.vue', 'src/components/BotaoQueroVer.vue', 'src/components/BotaoStreamings.vue',
  'src/components/BotaoVisto.vue', 'src/components/CabecalhoSecao.vue', 'src/components/CarrosselEscolhas.vue',
  'src/components/ClassicosDominioPublico.vue', 'src/components/ContinuarAssistindo.vue', 'src/components/EstadoVazio.vue',
  'src/components/FaixaColecoes.vue', 'src/components/FaixaDeLista.vue', 'src/components/FaixaDublagem.vue',
  'src/components/FaixaDupla.vue', 'src/components/FaixaEmAlta.vue', 'src/components/FaixaTitulos.vue',
  'src/components/GradeStreamings.vue', 'src/components/GratisNosStreamings.vue', 'src/components/HexagonoPlano.vue',
  'src/components/IconeApp.vue', 'src/components/IndicadorPuxar.vue', 'src/components/Interruptor.vue',
  'src/components/MarcaDublagem.vue', 'src/components/MenuSecaoInicio.vue', 'src/components/ModalAcoes.vue',
  'src/components/ModalBase.vue', 'src/components/ModalFiltros.vue', 'src/components/ModalQueroVerHoje.vue',
  'src/components/ModalSecoesInicio.vue', 'src/components/ModalStreamings.vue', 'src/components/PorqueVoceViu.vue',
  'src/components/QueroVerHoje.vue', 'src/components/SaindoDoStreaming.vue', 'src/components/SecaoPreguicosa.vue',
  'src/components/SuasEstreias.vue', 'src/components/TerminouFora.vue', 'src/components/colecao/CartaoColecao.vue',
  'src/components/inicio/BotaoSortear.vue', 'src/components/inicio/FiltrosSugestoes.vue',
  'src/components/inicio/SugestoesDaInicio.vue', 'src/views/HomeView.vue',
  // Pessoa e Dubladores (nov/2026): PessoaView, DubladoresView, TrabalhosPessoaView, VozesSeguidasView e o que montam
  'src/components/ArteTopo.vue', 'src/components/AvatarVoz.vue', 'src/components/BarraFiltros.vue',
  'src/components/BarraFlutuante.vue', 'src/components/BotaoAtualizar.vue', 'src/components/BotaoCarregarMais.vue',
  'src/components/BotaoMaisAcoes.vue', 'src/components/BotaoOrdenar.vue', 'src/components/BotaoVoltar.vue',
  'src/components/BuscaLista.vue', 'src/components/CabecalhoPainel.vue', 'src/components/CampoDataOuAno.vue',
  'src/components/CreditoDublagem.vue', 'src/components/FiltroTipo.vue', 'src/components/FotoPessoa.vue',
  'src/components/ListaEditavel.vue', 'src/components/ModalCartaoCompartilhar.vue', 'src/components/ModalComplementoPessoa.vue',
  'src/components/ModalEpisodiosPessoa.vue', 'src/components/ModalSolicitarRemocao.vue',
  'src/components/ModalTransferirDublagens.vue', 'src/components/SeletorSituacao.vue', 'src/components/TagPessoa.vue',
  'src/components/TopoPagina.vue', 'src/components/TrilhoComSetas.vue', 'src/components/pessoa/AbaCreditos.vue',
  'src/components/pessoa/AbaTitulosDublados.vue', 'src/components/pessoa/AbaVozes.vue',
  'src/components/pessoa/BiografiaPessoa.vue', 'src/components/pessoa/BotaoSeguirDublador.vue',
  'src/components/pessoa/ConteudoPessoa.vue', 'src/components/pessoa/EsqueletoPessoa.vue',
  'src/components/pessoa/FaixaObrasPessoa.vue', 'src/components/pessoa/FormPerfilDublagem.vue',
  'src/components/pessoa/ModaisTrabalhos.vue', 'src/components/pessoa/ModalAmostrasVoz.vue',
  'src/components/pessoa/ModalLinhaDoTempo.vue', 'src/components/pessoa/ModalPerfilDublagem.vue',
  'src/components/pessoa/ModalTituloDublado.vue', 'src/components/pessoa/ModalVozObras.vue',
  'src/components/pessoa/RetratoVoz.vue', 'src/components/pessoa/VozPrincipal.vue', 'src/views/DubladoresView.vue',
  'src/views/PessoaView.vue', 'src/views/TrabalhosPessoaView.vue', 'src/views/VozesSeguidasView.vue',
  // Busca (nov/2026): a BuscaView e o que ela monta (resultados, recentes, pessoas e personagens)
  'src/components/CartaoMidia.vue', 'src/components/ChipDublagem.vue', 'src/components/GradeMidias.vue',
  'src/components/NotaEstrela.vue', 'src/components/busca/PersonagensEncontrados.vue',
  'src/components/busca/PessoasEncontradas.vue', 'src/components/busca/RecentesBusca.vue',
  'src/components/busca/RespostaBusca.vue', 'src/views/BuscaView.vue',
  // Ajustes (nov/2026): o perfil, as abas de configuração e o que elas montam
  'src/components/AvisosAjuste.vue', 'src/components/AvisosNoCelular.vue', 'src/components/CapaLista.vue',
  'src/components/CartaoAjuste.vue', 'src/components/ContaGoogle.vue', 'src/components/DubladoresSeguidos.vue',
  'src/components/EscolhaFoco.vue', 'src/components/HeroPagina.vue', 'src/components/ItemAviso.vue',
  'src/components/MeusStreamingsAjuste.vue', 'src/components/MinhasSugestoes.vue', 'src/components/ModalBannerLista.vue',
  'src/components/SecoesInicioAjuste.vue', 'src/components/TraktIntegracao.vue', 'src/components/ajustes/AgendaAjuste.vue',
  'src/components/ajustes/AparenciaAjuste.vue', 'src/components/ajustes/ConectarApps.vue',
  'src/components/ajustes/EscolherTitulo.vue', 'src/components/ajustes/FocoAjuste.vue',
  'src/components/ajustes/LetterboxdImportar.vue', 'src/components/ajustes/MatrizPlanos.vue',
  'src/components/ajustes/ModalAgenda.vue', 'src/components/ajustes/ModalEditarPerfil.vue',
  'src/components/ajustes/NaoMostrarAjuste.vue', 'src/components/ajustes/NetflixImportar.vue',
  'src/components/ajustes/PerfilAjuste.vue', 'src/components/ajustes/PlanosAdmin.vue', 'src/components/ajustes/RegiaoAjuste.vue',
  'src/components/perfil/FaixaPerfil.vue', 'src/components/perfil/HeroPerfil.vue', 'src/components/perfil/IconeSecao.vue',
  'src/components/perfil/LinhaPerfil.vue', 'src/components/perfil/NumerosPerfil.vue', 'src/components/perfil/PainelPerfil.vue',
  'src/views/AjustesView.vue',
]

const CANTO = /^(var\(--raio(-sx|-pilula)?\)|50%|inherit|0|2px)$/
const TEXTO_PEQUENO = /font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/
const estilo = (texto) => (texto.includes('<style') ? texto.slice(texto.indexOf('<style')) : texto)

function arquivos(pasta, fim) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho, fim)
    return nome.endsWith(fim) ? [caminho] : []
  })
}

test('CSS global: nenhum texto abaixo de 12px', () => {
  const fora = arquivos('src/assets', '.scss').filter((p) => TEXTO_PEQUENO.test(readFileSync(p, 'utf8')))
  assert.deepEqual(fora, [])
})

test('telas padronizadas: texto de 12px para cima e só os cantos do app', () => {
  const problemas = []
  for (const p of PADRONIZADOS) {
    const css = estilo(readFileSync(p, 'utf8'))
    for (const m of css.matchAll(new RegExp(TEXTO_PEQUENO, 'g'))) problemas.push(`${p}: ${m[0]}`)
    for (const m of css.matchAll(/border-radius:\s*([^;}]+)/g)) {
      // um valor, ou um por canto ("var(--raio) var(--raio) 0 0": a folha que sobe do rodapé)
      const valor = m[1].trim()
      if (!valor.split(/\s+/).every((v) => CANTO.test(v))) problemas.push(`${p}: border-radius ${valor}`)
    }
  }
  assert.deepEqual(problemas, [])
})
