import type * as Monaco from 'monaco-editor'
import { isDarkTheme, type ThemeId } from './appearance'

export const latexLanguageId = 'texloom-latex'

const palettes: Record<ThemeId, { command: string; environment: string; heading: string; format: string; reference: string; key: string; comment: string; math: string; number: string; text: string; background?: string; line?: string }> = {
  academic: { command: '1556A1', environment: '713BA6', heading: '0E6791', format: '167783', reference: '934281', key: 'A94B60', comment: '6B896D', math: '8056B1', number: '986119', text: '23354A' },
  ocean: { command: '087F8C', environment: '5F5AA0', heading: '11718A', format: '137D79', reference: '876097', key: 'A44F68', comment: '5D8578', math: '6C62A9', number: '986119', text: '233A45' },
  violet: { command: '6753A3', environment: '8A4E9B', heading: '5E5AA0', format: '336C91', reference: '9A4D84', key: 'A24C6A', comment: '6E8870', math: '775AB2', number: '91621C', text: '302F49' },
  forest: { command: '29755A', environment: '67599A', heading: '33745E', format: '167885', reference: '92577C', key: '9B5860', comment: '648064', math: '7560A7', number: '91621C', text: '293C36' },
  night: { command: 'A3D6EC', environment: 'CCB8F3', heading: 'F5D5A0', format: '9BD9CA', reference: 'EAB1CA', key: 'F5BDAA', comment: 'A5B3AD', math: 'ECC285', number: 'ECC285', text: 'EEE9F0', background: '14151F', line: '211F2D' },
  miku: { command: '78E7E4', environment: 'B1C7FF', heading: '83F4D8', format: 'B6E2A9', reference: 'F6AACD', key: 'F5C6D8', comment: '91ACA9', math: 'B4CBFF', number: 'F2CB9B', text: 'DBEFED', background: '0B171B', line: '10252A' },
  rem: { command: '285394', environment: '624487', heading: '223D73', format: '1C656F', reference: '84405F', key: '88495E', comment: '536A7F', math: '465396', number: '865522', text: '1B2D46', background: 'F8FBFF', line: 'EAF1FA' },
  eriri: { command: '82551D', environment: '644873', heading: '6B4218', format: '38634D', reference: '304F80', key: '77465C', comment: '685C4F', math: '3B5486', number: '8A491E', text: '382D27', background: 'FFFBF0', line: 'F7EDDB' },
  mai: { command: 'D0C2FF', environment: 'B2CCD9', heading: 'E3D6FF', format: 'AAD8C9', reference: 'E9B7D3', key: 'F3C5DB', comment: 'AEA3BB', math: 'BCD3EF', number: 'EBC698', text: 'F1EBFA', background: '181625', line: '272038' },
  sailor: { command: '305B7B', environment: '565981', heading: '315571', format: '386765', reference: '87534E', key: '325978', comment: '5A6670', math: '395B7C', number: '7D5837', text: '2E4255', background: 'FBF6EA', line: 'F3E9CF' },
  vermilion: { command: '8A302B', environment: '754462', heading: '792821', format: '396752', reference: '804464', key: '904338', comment: '6E6355', math: '885044', number: '88521B', text: '342620', background: 'FFFBF4', line: 'F7ECE2' },
  cobalt: { command: '2148A0', environment: '654794', heading: '173779', format: '216A79', reference: '884473', key: '9B4559', comment: '536783', math: '4A569F', number: '86531E', text: '1B2E53', background: 'FBFDFF', line: 'EEF3FC' },
  eye: { command: '286D53', environment: '765393', heading: '216F74', format: '277B68', reference: '925176', key: '9A5A5B', comment: '65806D', math: '745AA4', number: '89651F', text: '263F33', background: 'E3F3E5', line: 'D6EBDA' },
}

const characterEditorColors: Partial<Record<ThemeId, Record<string, string>>> = {
  sailor: {
    'editorLineNumber.foreground': '#5A6670',
    'editorLineNumber.activeForeground': '#304E66',
    'editorCursor.foreground': '#466A83',
    'editor.selectionBackground': '#D6EAF3',
    'editor.inactiveSelectionBackground': '#E2EDF0',
    'editorWidget.background': '#F3E9CF',
    'editorWidget.border': '#DCCDB0',
    'editorSuggestWidget.selectedBackground': '#D6EAF3',
    'editorSuggestWidget.highlightForeground': '#304E66',
  },
  rem: {
    'editorLineNumber.foreground': '#526781',
    'editorLineNumber.activeForeground': '#254984',
    'editorCursor.foreground': '#315EAB',
    'editor.selectionBackground': '#D6E6FF',
    'editorWidget.background': '#F8FBFF',
    'editorWidget.border': '#B5C8DF',
    'editorSuggestWidget.selectedBackground': '#E3EDFA',
    'editorSuggestWidget.highlightForeground': '#254984',
  },
  eriri: {
    'editorLineNumber.foreground': '#6E5B4B',
    'editorLineNumber.activeForeground': '#704518',
    'editorCursor.foreground': '#82551D',
    'editor.selectionBackground': '#F8E1A7',
    'editorWidget.background': '#FFFBF0',
    'editorWidget.border': '#D8BF96',
    'editorSuggestWidget.selectedBackground': '#F2E4C6',
    'editorSuggestWidget.highlightForeground': '#704518',
  },
  mai: {
    'editorLineNumber.foreground': '#B1A7C4',
    'editorLineNumber.activeForeground': '#E3D6FF',
    'editorCursor.foreground': '#CCBCFA',
    'editor.selectionBackground': '#493A66',
    'editor.inactiveSelectionBackground': '#352B4A',
    'editorWidget.background': '#1E1C2D',
    'editorWidget.border': '#534668',
    'editorSuggestWidget.selectedBackground': '#352B4A',
    'editorSuggestWidget.highlightForeground': '#E3D6FF',
    'editorGutter.background': '#181625',
    'diffEditor.insertedLineBackground': '#73B5AB33',
    'diffEditor.removedLineBackground': '#D982B73B',
  },
}

export function latexThemeName(theme: ThemeId): string { return `texloom-${theme}` }

export function registerLatexLanguage(monaco: typeof Monaco): void {
  monaco.languages.register({ id: latexLanguageId, extensions: ['.tex', '.sty', '.cls'], aliases: ['LaTeX', 'TeX'] })
  monaco.languages.setMonarchTokensProvider(latexLanguageId, {
    defaultToken: '',
    tokenizer: {
      root: [
        [/%.*$/, 'comment'],
        [/(\\(?:begin|end))(\{)([^}]*)(\})/, ['keyword.environment', 'delimiter.brace', 'type.environment', 'delimiter.brace']],
        [/(\\(?:cite|citep|citet|ref|eqref|autoref|pageref|label|bibliography|bibliographystyle))(\{)([^}]*)(\})/, ['keyword.reference', 'delimiter.brace', 'string.key', 'delimiter.brace']],
        [/\\(?:section|subsection|subsubsection|paragraph|subparagraph|chapter|part|title|author|date)\*?(?![a-zA-Z@])/, 'keyword.heading'],
        [/\\(?:textbf|textit|emph|underline|texttt|mathbf|mathit|mathrm|operatorname)\b/, 'keyword.format'],
        [/\$\$/, { token: 'delimiter.math', next: '@displayDollar' }],
        [/\$/, { token: 'delimiter.math', next: '@inlineDollar' }],
        [/\\\[/, { token: 'delimiter.math', next: '@displayBracket' }],
        [/\\\(/, { token: 'delimiter.math', next: '@inlineBracket' }],
        [/\\[a-zA-Z@]+\*?/, 'keyword.command'],
        [/\\./, 'keyword.command'],
        [/[{}\[\]]/, 'delimiter.brace'],
      ],
      math: [
        [/%.*$/, 'comment'],
        [/\\[a-zA-Z@]+/, 'keyword.command'],
        [/\\./, 'keyword.command'],
        [/\d+(?:\.\d+)?/, 'number'],
        [/[{}_^=+\-*/<>|]/, 'operator.math'],
        [/[^\\$%{}_^=+\-*/<>|\d]+/, 'text.math'],
      ],
      inlineDollar: [[/\$/, { token: 'delimiter.math', next: '@pop' }], { include: '@math' }],
      displayDollar: [[/\$\$/, { token: 'delimiter.math', next: '@pop' }], { include: '@math' }],
      inlineBracket: [[/\\\)/, { token: 'delimiter.math', next: '@pop' }], { include: '@math' }],
      displayBracket: [[/\\\]/, { token: 'delimiter.math', next: '@pop' }], { include: '@math' }],
    },
  })
  monaco.languages.setLanguageConfiguration(latexLanguageId, {
    comments: { lineComment: '%' },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }],
    surroundingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }],
  })
  for (const [theme, palette] of Object.entries(palettes) as [ThemeId, typeof palettes[ThemeId]][]) {
    monaco.editor.defineTheme(latexThemeName(theme), {
      base: isDarkTheme(theme) ? 'vs-dark' : 'vs', inherit: true,
      rules: [
        { token: '', foreground: palette.text },
        { token: 'comment', foreground: palette.comment, fontStyle: 'italic' },
        { token: 'keyword.command', foreground: palette.command },
        { token: 'keyword.environment', foreground: palette.environment, fontStyle: 'bold' },
        { token: 'type.environment', foreground: palette.environment },
        { token: 'keyword.heading', foreground: palette.heading, fontStyle: 'bold' },
        { token: 'keyword.format', foreground: palette.format },
        { token: 'keyword.reference', foreground: palette.reference },
        { token: 'string.key', foreground: palette.key },
        { token: 'delimiter.brace', foreground: palette.command },
        { token: 'delimiter.math', foreground: palette.math, fontStyle: 'bold' },
        { token: 'operator.math', foreground: palette.math },
        { token: 'number', foreground: palette.number },
        { token: 'text.math', foreground: palette.text },
      ],
      colors: {
        ...(palette.background ? { 'editor.background': `#${palette.background}` } : {}),
        ...(palette.line ? { 'editor.lineHighlightBackground': `#${palette.line}` } : {}),
        ...characterEditorColors[theme],
        ...(theme === 'eye' ? { 'editorLineNumber.foreground': '#658373', 'editor.selectionBackground': '#B8DFC0' } : {}),
        ...(theme === 'vermilion' ? {
          'editorLineNumber.foreground': '#786258',
          'editorLineNumber.activeForeground': '#792821',
          'editorCursor.foreground': '#9E342D',
          'editor.selectionBackground': '#F0D8CF',
          'editorWidget.background': '#FFF8EF',
          'editorWidget.border': '#D6B7A4',
          'editorSuggestWidget.selectedBackground': '#F4DFD6',
          'editorSuggestWidget.highlightForeground': '#792821',
        } : {}),
        ...(theme === 'cobalt' ? {
          'editorLineNumber.foreground': '#536783',
          'editorLineNumber.activeForeground': '#173779',
          'editorCursor.foreground': '#2148A0',
          'editor.selectionBackground': '#D7E5FF',
          'editorWidget.background': '#F9FBFF',
          'editorWidget.border': '#B2C4E3',
          'editorSuggestWidget.selectedBackground': '#E0EAFF',
          'editorSuggestWidget.highlightForeground': '#173779',
        } : {}),
        ...(theme === 'night' ? {
          'editorLineNumber.foreground': '#9C94A8',
          'editorLineNumber.activeForeground': '#F5D5A0',
          'editorCursor.foreground': '#E5B975',
          'editor.selectionBackground': '#55415E',
          'editor.inactiveSelectionBackground': '#392D44',
          'editorWidget.background': '#1E1E2B',
          'editorWidget.border': '#595269',
          'editorSuggestWidget.selectedBackground': '#3C2E2A',
          'editorSuggestWidget.highlightForeground': '#F5D5A0',
          'editorGutter.background': '#14151F',
          'diffEditor.insertedLineBackground': '#487E6B3A',
          'diffEditor.insertedTextBackground': '#6EC3A84C',
          'diffEditor.removedLineBackground': '#AC626B33',
          'diffEditor.removedTextBackground': '#D1838C50',
        } : {}),
        ...(theme === 'miku' ? {
          'editorLineNumber.foreground': '#829B9F',
          'editorLineNumber.activeForeground': '#83F4D8',
          'editorCursor.foreground': '#72EADB',
          'editor.selectionBackground': '#24494C',
          'editor.inactiveSelectionBackground': '#1B353A',
          'editorWidget.background': '#112227',
          'editorWidget.border': '#355960',
          'editorSuggestWidget.selectedBackground': '#18363B',
          'editorSuggestWidget.highlightForeground': '#83F4D8',
          'editorGutter.background': '#0B171B',
          'diffEditor.insertedLineBackground': '#46A68F32',
          'diffEditor.removedLineBackground': '#E375A238',
        } : {}),
      },
    })
  }
}
