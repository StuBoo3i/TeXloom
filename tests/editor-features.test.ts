import test from 'node:test'
import assert from 'node:assert/strict'
import { headingLine, imageLatex, linkLatex, listLatex, tableLatex } from '../client/src/latex-edit'
import { highlightLatex, highlightPreamble } from '../client/src/highlight'
import { parseVisualLatex } from '../client/src/visual-latex'
import { buildOutline, replaceSource, searchSources } from '../client/src/project-analysis'

test('LaTeX 插入模板生成可用命令', () => {
  assert.equal(headingLine('\\section{旧标题}', 2), '\\subsection{旧标题}')
  assert.match(listLatex('甲\n乙', false), /\\item 甲\n  \\item 乙/)
  assert.match(tableLatex(2, 2, 'A|B\n1|2', '表', 'tab:a'), /A & B \\\\ \\hline/)
  assert.match(imageLatex('images/figure.png', '图', 'fig:a', 80), /\\includegraphics\[width=0\.80\\linewidth\]\{images\/figure\.png\}/)
  assert.equal(linkLatex('https://example.org', '示例'), '\\href{https://example.org}{示例}')
})

test('可断行高亮保留换行和选区，Visual 正常显示粗体与公式', () => {
  const body = 'yellow!25 中文 \\textbf{加粗} 和 $x^2$\r\n同一段。\r\n\r\n第二段。'
  const markup = highlightLatex('yellow!25', body)
  assert.equal(markup.text, '\\TexloomHighlight{yellow!25}{yellow!25 中文 \\textbf{加粗} 和 $x^2$\r\n同一段。}\r\n\r\n\\TexloomHighlight{yellow!25}{第二段。}')
  assert.equal(markup.text.slice(markup.start, markup.start + 9), 'yellow!25')
  assert.equal(markup.text.slice(markup.end), '}')
  const doc = parseVisualLatex('\\begin{document}\r\n' + markup.text + '\r\n\\end{document}')
  const highlights = doc.blocks.flatMap(block => block.children?.filter(node => node.kind === 'highlight') ?? [])
  assert.deepEqual(highlights.map(node => node?.kind), ['highlight', 'highlight'])
  assert.deepEqual(highlights[0]?.children?.map(node => node.kind), ['text', 'bold', 'text', 'math', 'text'])
})

test('高亮定义插入主文件一次，保留源文件换行并复用 xcolor', () => {
  const main = '\\documentclass{article}\r\n% \\begin{document}\r\n\\usepackage{amsmath, xcolor}\r\n\\begin{document}\r\nA\r\n\\end{document}'
  const edit = highlightPreamble(main)!
  assert.equal(edit.offset, main.lastIndexOf('\\begin{document}'))
  assert.ok(!edit.text.includes('\\usepackage{xcolor}'))
  assert.ok(!/(?<!\r)\n/.test(edit.text))
  assert.equal(highlightPreamble(main.slice(0, edit.offset) + edit.text + main.slice(edit.offset)), undefined)
  assert.match(highlightPreamble('\\begin{document}')!.text, /^\\usepackage\{xcolor\}/)
  assert.equal(highlightPreamble('% \\begin{document}'), null)
})

test('多文件大纲按照 input 顺序生成', () => {
  const files = new Map([
    ['main.tex', '\\section{引言}\n\\input{chapters/method}\n'],
    ['chapters/method.tex', '\\subsection{方法}\n正文\n'],
  ])
  assert.deepEqual(buildOutline(files, 'main.tex').map(item => [item.title, item.file, item.line]), [
    ['引言', 'main.tex', 1], ['方法', 'chapters/method.tex', 1],
  ])
})

test('搜索选项和替换保持整词语义', () => {
  const files = new Map([['main.tex', 'Alpha alpha alphabet\n']])
  const options = { query: 'alpha', caseSensitive: false, wholeWord: true, regex: false }
  assert.equal(searchSources(files, options).length, 2)
  assert.equal(replaceSource(files.get('main.tex')!, options, 'X').content, 'X X alphabet\n')
  assert.equal(searchSources(files, { ...options, caseSensitive: true }).length, 1)
  assert.equal(searchSources(files, { query: 'A.*a', caseSensitive: true, wholeWord: false, regex: true }).length, 1)
})
