import { StyleSheet } from 'react-native';

/**
 * Colours for the two appearances. Dark is the default; "Day" is the light one.
 *
 * Tokens are named for what they do, not what they look like, so a screen can
 * ask for "ink on the ground" and get a readable pair in either appearance.
 * Every text/background pairing used in the app was chosen to keep at least
 * 4.5:1 contrast in both.
 */
const palettes = {
  dark: {
    ground: '#0E1513',
    surface: '#17211E',
    ink: '#E8F0ED',
    muted: '#9DB0AA',
    line: '#26332F',
    inputLine: '#3D4E49',
    /** Filled controls with white text on top. */
    primary: '#0F7F69',
    /** Green used as text, icons, borders and bars on the ground or a surface. */
    link: '#4FD1B0',
    primaryTint: '#16302A',
    tintInk: '#C5E6DD',
    /** Headline text and icons sitting on `primaryTint` or a surface. */
    onTint: '#BFE3D9',
    warn: '#E08A3C',
    warnInk: '#F2A65A',
  },
  light: {
    ground: '#F4F6F5',
    surface: '#FFFFFF',
    ink: '#10201C',
    muted: '#5A6B66',
    line: '#E3E8E6',
    inputLine: '#C5CFCB',
    primary: '#0B6E5B',
    link: '#0B6E5B',
    primaryTint: '#E6F1EE',
    tintInk: '#1E3A33',
    onTint: '#0B4F43',
    warn: '#B4580A',
    warnInk: '#8A3D05',
  },
} as const;

/** The same in both appearances: the brand green and what sits on top of it. */
const fixed = {
  /** Brand surface: the Safe to Spend card, splash and lock screen. */
  primaryDark: '#0B4F43',
  onPrimarySoft: '#E4F2EE',
  onPrimaryMuted: '#BFE3D9',
  primaryLine: '#2C6B5F',
  white: '#FFFFFF',
} as const;

export type ThemeName = keyof typeof palettes;
export const DEFAULT_THEME: ThemeName = 'dark';

let active: ThemeName = DEFAULT_THEME;

export function activeTheme(): ThemeName {
  return active;
}

/**
 * Switch appearance. The caller must also remount the screens (the root layout
 * does this with a React key), because colours are read while rendering.
 */
export function setActiveTheme(name: ThemeName): void {
  active = name;
}

type Colors = { [K in keyof (typeof palettes)['dark']]: string } & typeof fixed;

/**
 * Read colours through this object: each property looks up the active
 * appearance at the moment it is read.
 */
export const colors = {} as Colors;
for (const key of Object.keys(palettes.dark) as (keyof (typeof palettes)['dark'])[]) {
  Object.defineProperty(colors, key, { enumerable: true, get: () => palettes[active][key] });
}
Object.assign(colors, fixed);

/** Whatever shape StyleSheet.create accepts in this React Native version. */
type StyleMap = Parameters<typeof StyleSheet.create>[0];

/**
 * Like StyleSheet.create, but the styles are built once per appearance, the
 * first time they are used in it. Write the styles in a function so the
 * colours inside are read at that moment rather than when the file loads.
 */
export function themedStyles<T extends StyleMap>(
  // The intersection gives the object literal its style types, the same way
  // StyleSheet.create does, so 'center' stays 'center' rather than widening to string.
  build: () => T & StyleMap,
): Readonly<T> {
  const cache = new Map<ThemeName, Readonly<T>>();
  const current = (): Readonly<T> => {
    let sheet = cache.get(active);
    if (sheet === undefined) {
      sheet = StyleSheet.create<T>(build());
      cache.set(active, sheet);
    }
    return sheet;
  };
  const proxy = {} as T;
  for (const key of Object.keys(build()) as (keyof T)[]) {
    Object.defineProperty(proxy, key, { enumerable: true, get: () => current()[key] });
  }
  return proxy;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;

export const radius = { sm: 10, md: 12, lg: 16, xl: 20 } as const;
