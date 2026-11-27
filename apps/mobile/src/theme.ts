/** Design tokens taken from the approved LifePocket screens. */
export const colors = {
  ground: '#F4F6F5',
  surface: '#FFFFFF',
  ink: '#10201C',
  muted: '#5A6B66',
  line: '#E3E8E6',
  inputLine: '#C5CFCB',
  primary: '#0B6E5B',
  primaryDark: '#0B4F43',
  primaryTint: '#E6F1EE',
  onPrimarySoft: '#E4F2EE',
  onPrimaryMuted: '#BFE3D9',
  primaryLine: '#2C6B5F',
  tintInk: '#1E3A33',
  warn: '#B4580A',
  warnInk: '#8A3D05',
  white: '#FFFFFF',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;

export const radius = { sm: 10, md: 12, lg: 16, xl: 20 } as const;
