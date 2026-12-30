import test from 'node:test'
import assert from 'node:assert/strict'
import { lerNomesAnterioresWiki } from '@/services/dublagemWiki/nomesAnteriores.js'
import { lerPerfilEstudioWiki } from '@/services/dublagemWiki/perfis.js'

// trechos reais da Dublagem Wiki (30/12/2026)
const HR = '<hr style="border: none; border-top: 1px solid #b5c9d8; margin: 5px 0;">'
const DELART = `{{Infobox de estúdio
|imagem=Delart.png
|nome=Delart Estúdios<br>Cinematográficos<br><small>Delart Estudios Cinematograficos LTDA</small>
|fundação=1959 <small>(Rivaton)</small>${HR}7 de junho de 1971 <small>(Tecnisom)</small>${HR}1º de outubro de 1984 <small>(Delart)</small>
|status=Ativo
}}'''Delart''' (também conhecida previamente como '''Rivaton''', '''De La Riva Studios''' e '''Tecnisom''') é um estúdio de dublagem brasileiro, com sede no Rio de Janeiro.
<tabber>`
const IYUNO = `{{Infobox de estúdio
|nome=Iyuno Brasil<br><small>Iyuno Brasil LTDA</small><br><small>(2025-Presente)</small>${HR}UniDub, an Iyuno Company<br><small>(2024)</small>${HR}UniDub<br><small>UniDub Produções Artísticas LTDA</small><br><small>(2011-2024; secundário: 2024-Presente)</small>
|fundação=2011
}}'''Iyuno Brasil''' (anteriormente conhecida como '''UniDub''') é um estúdio de dublagem brasileiro.`
const DUBBING = `{{Infobox de estúdio
|fundação= 2010 <small>(como Mr. Dub)</small>${HR}22 de julho de 2014<br><small>(como Dubbing Company)</small>
}}'''Dubbing Company''' é um estúdio.`
const SEM = `{{Infobox de estúdio
|fundação=23 de maio de 1986<br>1988 <small>(dublagem)</small>
}}'''Álamo''' é um estúdio.`

test('wiki: os nomes anteriores com o período tirado da fundação ("1959 (Rivaton)… 1971 (Tecnisom)")', () => {
  assert.deepEqual(lerNomesAnterioresWiki(DELART, ['Delart']), ['Rivaton (1959–1971)', 'Tecnisom (1971–1984)', 'De La Riva Studios'])
  assert.deepEqual(lerNomesAnterioresWiki(DUBBING, ['Dubbing Company']), ['Mr. Dub (2010–2014)'])
})

test('wiki: o campo nome com período em cada linha, o atual ("até o presente") fica de fora', () => {
  assert.deepEqual(lerNomesAnterioresWiki(IYUNO, ['Iyuno Brasil']), ['UniDub, an Iyuno Company (2024)', 'UniDub (2011–2024)'])
})

test('wiki: sem nome anterior, nada; nota em minúsculas "(dublagem)" não é nome', () => {
  assert.deepEqual(lerNomesAnterioresWiki(SEM, ['Álamo']), [])
  assert.deepEqual(lerNomesAnterioresWiki('', []), [])
})

test('perfil do estúdio pela wiki traz os nomes anteriores', () => {
  assert.deepEqual(lerPerfilEstudioWiki(DELART, { titulo: 'Delart' }).nomesAnteriores, ['Rivaton (1959–1971)', 'Tecnisom (1971–1984)', 'De La Riva Studios'])
})
