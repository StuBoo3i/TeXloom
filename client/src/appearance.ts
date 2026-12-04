export type ThemeId = 'academic' | 'ocean' | 'violet' | 'forest' | 'night' | 'eye' | 'vermilion' | 'cobalt' | 'miku' | 'rem' | 'eriri' | 'mai' | 'sailor'
export type FontId = 'system' | 'sans' | 'serif' | 'mono'
export type Appearance = { theme: ThemeId; font: FontId; size: number }

export const characterThemes = [
  { id: 'miku', name: '初音未来', caption: '青音工作室', artwork: '/miku-studio.jpg', portrait: '/miku-sidebar.jpg', dark: true },
  { id: 'rem', name: '雷姆', caption: '霜蓝书房', artwork: '/rem-library.jpg', portrait: '/rem-library.jpg', dark: false },
  { id: 'eriri', name: '英梨梨', caption: '蜜金画室', artwork: '/eriri-atelier.jpg', portrait: '/eriri-atelier.jpg', dark: false },
  { id: 'mai', name: '樱岛麻衣', caption: '暮紫放映室', artwork: '/mai-cinema.jpg', portrait: '/mai-cinema.jpg', dark: true },
  { id: 'sailor', name: '月野兔', caption: '月海观星台', artwork: '/sailor-moon-observatory.jpg', portrait: '/sailor-moon-observatory.jpg', dark: false },
] as const

export function characterThemeFor(id: ThemeId) {
  return characterThemes.find(theme => theme.id === id)
}

export function isDarkTheme(id: ThemeId) {
  return id === 'night' || characterThemeFor(id)?.dark === true
}

export const signatureThemes: { id: ThemeId; name: string; swatch: string; caption: string }[] = [
  { id: 'vermilion', name: '朱砂卷宗', swatch: 'linear-gradient(135deg, #fff7e9 55%, #9e342d 56%)', caption: '暖纸 · 朱砂' },
  { id: 'cobalt', name: '钴蓝图谱', swatch: 'linear-gradient(135deg, #eaf1ff 55%, #2148a0 56%)', caption: '冷白 · 钴蓝' },
  { id: 'night', name: '午夜墨金', swatch: 'linear-gradient(135deg, #181923 55%, #e5b975 56%)', caption: '墨黑 · 暖金' },
]

export const themes: { id: ThemeId; name: string; swatch: string }[] = [
  { id: 'academic', name: '学术蓝', swatch: '#286799' },
  { id: 'ocean', name: '海洋青', swatch: '#168b95' },
  { id: 'violet', name: '书卷紫', swatch: '#7364ab' },
  { id: 'forest', name: '森林绿', swatch: '#43836b' },
  { id: 'eye', name: '豆沙绿护眼', swatch: '#c7edcc' },
]

export const fontFamilies: Record<FontId, string> = {
  system: "'DM Sans', 'Microsoft YaHei UI', 'Noto Sans SC', system-ui, sans-serif",
  sans: "Arial, 'Microsoft YaHei', 'Noto Sans SC', sans-serif",
  serif: "Georgia, 'Noto Serif CJK SC', 'SimSun', serif",
  mono: "'Cascadia Code', Consolas, 'Microsoft YaHei', monospace",
}

const defaults: Appearance = { theme: 'academic', font: 'system', size: 14 }
const signatureIds = new Set<ThemeId>([...signatureThemes.map(theme => theme.id), ...characterThemes.map(theme => theme.id)])
const validThemes = new Set([...signatureIds, ...themes.map(theme => theme.id)])

export function normalizeAppearance(input: Partial<Appearance> | null | undefined): Appearance {
  return {
    theme: input?.theme && validThemes.has(input.theme) ? input.theme : defaults.theme,
    font: input?.font && input.font in fontFamilies ? input.font : defaults.font,
    size: Number.isInteger(input?.size) && (input?.size ?? 0) >= 12 && (input?.size ?? 0) <= 18 ? input!.size! : defaults.size,
  }
}

export function readAppearance(): Appearance {
  try { return normalizeAppearance(JSON.parse(localStorage.getItem('openleaf:appearance') || 'null') as Partial<Appearance>) }
  catch { return defaults }
}

export function applyAppearance(value: Appearance): void {
  const appearance = normalizeAppearance(value)
  const root = document.documentElement
  root.dataset.theme = appearance.theme
  const signature = signatureIds.has(appearance.theme)
  const dark = isDarkTheme(appearance.theme)
  root.toggleAttribute('data-signature-theme', signature)
  root.toggleAttribute('data-light-signature-theme', signature && !dark)
  root.toggleAttribute('data-dark-theme', dark)
  root.toggleAttribute('data-character-theme', !!characterThemeFor(appearance.theme))
  root.style.setProperty('--ui-font-family', fontFamilies[appearance.font])
  root.style.setProperty('--ui-font-scale', String(appearance.size / 14))
}

export function saveAppearance(value: Appearance): void {
  const appearance = normalizeAppearance(value)
  localStorage.setItem('openleaf:appearance', JSON.stringify(appearance))
  applyAppearance(appearance)
}
