export const fonts = {
  display: 'SpaceGrotesk',
  ui: 'HankenGrotesk',
} as const;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const textStyles = {
  displayXL: {
    fontFamily: fonts.display,
    fontWeight: fontWeights.bold,
    fontSize: 42,
    lineHeight: 44,
    letterSpacing: -0.84,
  },
  displayL: {
    fontFamily: fonts.display,
    fontWeight: fontWeights.semibold,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  title: {
    fontFamily: fonts.ui,
    fontWeight: fontWeights.semibold,
    fontSize: 22,
    lineHeight: 28,
  },
  bodyL: {
    fontFamily: fonts.ui,
    fontWeight: fontWeights.regular,
    fontSize: 17,
    lineHeight: 24,
  },
  body: {
    fontFamily: fonts.ui,
    fontWeight: fontWeights.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  caption: {
    fontFamily: fonts.ui,
    fontWeight: fontWeights.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    fontFamily: fonts.ui,
    fontWeight: fontWeights.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.66,
  },
} as const;
