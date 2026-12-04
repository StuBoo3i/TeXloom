export const highlightColors = [
  { latex: 'yellow!25', label: '柔和黄', css: '#fff2b8' },
  { latex: 'cyan!20', label: '浅青', css: '#d4f2f4' },
  { latex: 'green!20', label: '浅绿', css: '#dcefd7' },
  { latex: 'red!15', label: '浅粉', css: '#f8dfe1' },
  { latex: 'gray!18', label: '浅灰', css: '#e7e9ec' },
] as const

export function highlightCss(latex?: string): string {
  return highlightColors.find(color => color.latex === latex)?.css ?? highlightColors[0].css
}

const highlightDefinition = String.raw`\makeatletter
\@ifpackageloaded{xeCJK}{%
  \RequirePackage{xeCJKfntef}%
  \DeclareRobustCommand{\TexloomHighlight}[2]{%
    \CJKunderanyline*{0.5ex}{\color{#1}\rule{1.5pt}{2.5ex}}{#2}}%
}{%
  \@ifpackageloaded{ulem}{}{\RequirePackage[normalem]{ulem}}%
  \DeclareRobustCommand{\TexloomHighlight}[2]{%
    \bgroup\markoverwith{\textcolor{#1}{\rule[-0.5ex]{1.5pt}{2.5ex}}}\ULon{#2}}%
}
\makeatother`

export function highlightLatex(color: string, body: string) {
  const prefix = `\\TexloomHighlight{${color}}{`
  // The underline engines take one paragraph at a time. Keep source line wraps within it.
  const paragraphs = body.split(/(\r?\n(?:[ \t]*\r?\n)+)/)
  const newline = body.includes('\r\n') ? '\r\n' : '\n'
  let text = ''
  let start: number | undefined
  let end = 0
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      text += paragraph
      continue
    }
    start ??= text.length + prefix.length
    text += prefix + paragraph
    end = text.length
    if (/(?<!\\)(?:\\\\)*%[^\r\n]*$/.test(paragraph)) text += newline
    text += '}'
  }
  return { text, start: start ?? text.length, end: start === undefined ? text.length : end }
}

export function highlightPreamble(source: string): { offset: number; text: string } | null | undefined {
  const uncommented = source.replace(/(?<!\\)(?:\\\\)*%[^\r\n]*/g, match => ' '.repeat(match.length))
  const documentStart = /\\begin\s*\{\s*document\s*\}/.exec(uncommented)
  if (!documentStart) return null
  const offset = documentStart.index
  const preamble = uncommented.slice(0, offset)
  if (/\\DeclareRobustCommand\s*\{\s*\\TexloomHighlight\s*\}/.test(preamble)) return undefined
  const hasColor = /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bxcolor\b[^{}]*\}/.test(preamble)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const definition = [hasColor ? '' : '\\usepackage{xcolor}\n', highlightDefinition, '\n'].join('').replace(/\n/g, newline)
  return { offset, text: definition }
}
