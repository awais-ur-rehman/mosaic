export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  14: 56,
  18: 72,
  gutter: 20,
} as const;

export const radii = {
  photo: 20,
  card: 24,
  sheet: 28,
  input: 16,
  pill: 999,
  circle: 9999,
} as const;

export const shadow = {
  soft: {
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  medium: {
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 30,
    elevation: 6,
  },
} as const;
