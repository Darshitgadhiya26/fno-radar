import { defineTheme } from '@astryxdesign/core/theme';
const FONT = { family: 'Hanken Grotesk', fallbacks: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' };
/** White, black and concrete. Green and red mean price only; yellow means "now" only, so neither appears in the theme's accent. */
export const theme = defineTheme({
  name: 'fno-radar',
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: FONT,
    heading: { ...FONT, weights: { 1: 'semibold', 2: 'semibold', 3: 'semibold' } },
  },
  radius: { base: 2, multiplier: 1 },
  tokens: {
    '--color-overlay-hover': ['#0000000f', '#ffffff14'],
    '--color-overlay-pressed': ['#0000001f', '#ffffff26'],
    '--color-warning-muted': ['#ebebe7', '#2c2c2a'],
    '--color-on-warning-muted': ['#000000', '#f5f5f1'],
    '--color-success': ['#00694a', '#1f7a5a'],
    '--color-error': ['#bf1f3d', '#b03349'],
    '--color-accent': ['#000000', '#f5f5f1'],
    '--color-on-accent': ['#ffffff', '#141413'],
    '--color-accent-muted': ['#00000014', '#ffffff1f'],
    '--color-text-accent': ['#000000', '#f5f5f1'],
    '--color-icon-accent': ['#000000', '#f5f5f1'],
    '--color-background-body': ['#ffffff', '#1a1a19'],
    '--color-background-surface': ['#ffffff', '#1a1a19'],
    '--color-background-card': ['#ffffff', '#232322'],
    '--color-background-popover': ['#ffffff', '#2a2a28'],
    '--color-overlay': ['#00000080', '#000000a6'],
    '--color-track': ['#cfcfca', '#4a4a45'],
    '--color-neutral': ['#e4e4df', '#3a3a37'],
    '--color-background-muted': ['#ebebe7', '#2c2c2a'],
    '--color-text-primary': ['#000000', '#f5f5f1'],
    '--color-text-secondary': ['#54544e', '#b6b6ae'],
    '--color-icon-primary': ['#000000', '#f5f5f1'],
    '--color-icon-secondary': ['#54544e', '#b6b6ae'],
    '--color-border': ['#d8d8d4', '#3c3c39'],
    '--color-border-emphasized': ['#8b8b84', '#7c7c75'],
  },
});
