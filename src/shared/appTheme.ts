export const APP_THEME = {
  brandName: 'wildrabbit',
  bluePrimary: '#5A6EAD',
  blueDeep: '#2F3D73',
  blueBright: '#7ABCF0',
  sky: '#AFE2F8',
  skySoft: '#ECF8FF',
  cloud: '#FFFFFF',
  text: '#243766',
  textMuted: '#4E6596',
  border: '#B8CDF0',
  borderStrong: '#8FA9DE',
  accentWarm: '#E87B4E',
  accentBright: '#F9E636',
  success: '#4EAF7A',
  paused: '#9AA7C6'
} as const;

export const APP_GRADIENTS = {
  panelBackground:
    'radial-gradient(circle at 86% -10%, rgba(249, 230, 54, 0.22), transparent 38%), radial-gradient(circle at 10% 0%, rgba(175, 226, 248, 0.65), transparent 42%), linear-gradient(165deg, #eff8ff, #f8fbff 48%, #eef2ff)',
  quickbarBackground: 'linear-gradient(145deg, #5A6EAD, #3F4E8D)',
  quickbarButton:
    'linear-gradient(145deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.16))',
  barBackground: 'linear-gradient(145deg, #ffffff, #eef6ff 70%)',
  progressActive: 'linear-gradient(90deg, #5A6EAD, #7ABCF0)'
} as const;
