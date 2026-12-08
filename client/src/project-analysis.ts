export type OutlineEntry = { file: string; line: number; level: number; title: string }
export type SearchOptions = { query: string; caseSensitive: boolean; wholeWord: boolean; regex: boolean }
export type SearchHit = { file: string; line: number; column: number; match: string; preview: string }

const textExtensions = /\.(tex|bib|sty|cls|txt|md|csv|tikz)$/i
export function isSearchableFile(path: string): boolean { return textExtensions.test(path) }

type OutlinePart = OutlineEntry | string
export type OutlineCache = Map<string, { source: string; parts: OutlinePart[] }>
const headingLevels: Record<string, number> = { section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 5 }

function indexOutlineFile(file: string, source: string): OutlinePart[] {
  const parts: OutlinePart[] = []
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const uncommented = line.replace(/(^|[^\\])%.*/, '$1')
    for (const match of uncommented.matchAll(/\\(section|subsection|subsubsection|paragraph|subparagraph)\*?(?:\[[^\]]*\])?\{([^{}]+)\}/g)) parts.push({ file, line: index + 1, level: headingLevels[match[1]], title: match[2] })
    for (const match of uncommented.matchAll(/\\(?:input|include)\{([^{}]+)\}/g)) parts.push(match[1])
  }
  return parts
}

export function buildOutline(sources: Map<string, string>, mainFile: string, cache?: OutlineCache): OutlineEntry[] {
  const entries: OutlineEntry[] = []
  const visited = new Set<string>()
  if (cache) for (const file of cache.keys()) if (!sources.has(file)) cache.delete(file)
  function visit(file: string) {
    if (visited.has(file)) return
    visited.add(file)
    const source = sources.get(file)
    if (!source) return
    const previous = cache?.get(file)
    const parts = previous?.source === source ? previous.parts : indexOutlineFile(file, source)
    if (parts !== previous?.parts) cache?.set(file, { source, parts })
    for (const part of parts) {
      if (typeof part === 'string') {
        const name = part.endsWith('.tex') ? part : `${part}.tex`
        const base = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : ''
        const candidate = `${base}${name}`
        visit(sources.has(candidate) ? candidate : name)
      } else entries.push(part)
    }
  }
  visit(mainFile)
  return entries
}

export function searchPattern(options: SearchOptions): RegExp {
  const raw = options.query.trim()
  if (!raw || raw.length > 200) throw new Error('搜索内容须为 1 至 200 个字符')
  const expression = options.regex ? raw : raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const source = options.wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${expression})(?![\\p{L}\\p{N}_])` : expression
  return new RegExp(source, `g${options.caseSensitive ? '' : 'i'}u`)
}

export function searchSources(sources: Map<string, string>, options: SearchOptions, limit = 500): SearchHit[] {
  const pattern = searchPattern(options)
  const results: SearchHit[] = []
  for (const [file, source] of sources) {
    if (!isSearchableFile(file)) continue
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      pattern.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = pattern.exec(line))) {
        results.push({ file, line: index + 1, column: match.index + 1, match: match[0], preview: line.trim().slice(0, 180) })
        if (results.length >= limit) return results
        if (!match[0]) pattern.lastIndex++
      }
    }
  }
  return results
}

export function replaceSource(source: string, options: SearchOptions, replacement: string): { content: string; count: number } {
  let count = 0
  const content = source.replace(searchPattern(options), () => { count++; return replacement })
  return { content, count }
}
