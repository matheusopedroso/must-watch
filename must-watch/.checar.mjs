import { parse, compileScript, compileTemplate, compileStyle } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) {
  const { descriptor, errors } = parse(readFileSync(f, 'utf8'), { filename: f })
  if (errors.length) { console.log(f, errors); continue }
  const s = compileScript(descriptor, { id: 'x', inlineTemplate: true })
  for (const st of descriptor.styles) { const r = compileStyle({ source: st.content, id: 'x', scoped: st.scoped, filename: f }); if (r.errors.length) console.log(f, r.errors) }
  console.log('OK', f, s.content.length)
}
