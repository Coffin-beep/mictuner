export type AppTheme = 'studio' | 'midnight' | 'warm' | 'light' | 'amethyst' | 'rose'

export const APP_THEMES: { id: AppTheme; name: string; description: string }[] = [
  { id: 'studio', name: 'Студия', description: 'Морской графит и мята' },
  { id: 'midnight', name: 'Полночь', description: 'Холодный синий свет' },
  { id: 'warm', name: 'Янтарь', description: 'Тёплое дерево и медь' },
  { id: 'light', name: 'Светлая', description: 'Мягкий дневной фон' },
  { id: 'amethyst', name: 'Аметист', description: 'Сумеречный фиолетовый' },
  { id: 'rose', name: 'Роза', description: 'Глубокий гранат и коралл' },
]

export function readAppTheme(): AppTheme {
  try {
    const saved = localStorage.getItem('mictuner.theme')
    if (APP_THEMES.some((theme) => theme.id === saved)) return saved as AppTheme
  } catch {
    // The app can still choose a theme for the current session without storage.
  }
  return 'studio'
}
