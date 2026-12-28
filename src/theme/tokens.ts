export const palette = {
  canvas: '#F7F5F0',       // Warm alabaster paper
  surface: '#FFFFFF',      // Crisp ivory card
  surfaceMuted: '#EFECE4', // Subtle inset surface
  ink: '#141413',          // Deep charcoal ink
  inkMuted: '#5C5952',     // Secondary copy
  inkSubtle: '#87837A',    // Micro-labels & hints
  border: '#E5E0D5',       // Warm hairline divider
  accent: '#0D5C4D',       // Deep forest emerald
  accentDark: '#094237',
  accentSoft: '#E2F1ED',   // Soft sage tint
  green: '#15803D',        // No-spend day, <50% budget
  greenSoft: '#E6F6EC',
  amber: '#B45309',        // 50%–69.99% caution
  amberSoft: '#FEF3C7',
  red: '#B91C1C',          // >=70% or negative
  redSoft: '#FEE2E2',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const elevation = {
  card: {
    shadowColor: '#141413',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#141413',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
} as const;
