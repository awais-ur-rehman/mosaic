export const colors = {
  // Light chrome
  paper: '#F4F4F6',
  surface: '#FFFFFF',
  ink: '#18171C',
  muted: '#6E6B76',
  hairline: '#E7E6EA',

  // Accents
  iris: '#6750E8',
  irisTint: '#ECEAFC',
  champagne: '#C8A24C',
  champagneTint: '#F1E7CC',
  champagneDark: '#9A7B2E',

  // Immersive stage
  stage: '#141318',
  stageSurface: '#1F1E25',

  // State
  positive: '#2E9E6B',
  positiveTint: '#E4F4EC',
  critical: '#E0533D',
  criticalTint: '#FBE3DE',

  // Utility
  transparent: 'transparent',
} as const;

export type Color = keyof typeof colors;
