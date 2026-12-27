export type PaperSizeKey = 'letter' | 'a4' | 'legal' | 'folio';

export interface PaperSizeOption {
  key: PaperSizeKey;
  label: string;
  widthIn: number;
  heightIn: number;
}

export const PAPER_SIZES: PaperSizeOption[] = [
  { key: 'letter', label: 'Letter (8.5 × 11 in)', widthIn: 8.5, heightIn: 11 },
  { key: 'a4', label: 'A4 (210 × 297 mm)', widthIn: 8.27, heightIn: 11.69 },
  { key: 'legal', label: 'Legal (8.5 × 14 in)', widthIn: 8.5, heightIn: 14 },
  { key: 'folio', label: 'Folio / PH Long (8.5 × 13 in)', widthIn: 8.5, heightIn: 13 },
];

export const RATING_COLORS: Record<number, string> = {
  1: '#D9534F',
  2: '#F08C4B',
  3: '#EAB308',
  4: '#5CB85C',
  5: '#1F7A5C',
};

export const ACCENT_SWATCHES = [
  '#1E3A5F',
  '#800000',
  '#0F766E',
  '#4338CA',
  '#374151',
];

export const DEFAULT_ACCENT_COLOR = '#1E3A5F';

export interface SeedPreset {
  id: string;
  name: string;
  orgTitle: string;
  footerText: string;
  accentColor: string;
  paperSize: PaperSizeKey;
  isDefault: boolean;
}

export const SEED_PRESETS: SeedPreset[] = [
  {
    id: 'preset_general',
    name: 'General Report',
    orgTitle: 'Survey Summary Report',
    footerText: 'Generated offline on mobile',
    accentColor: DEFAULT_ACCENT_COLOR,
    paperSize: 'letter',
    isDefault: true,
  },
  {
    id: 'preset_pup_taguig',
    name: 'PUP Taguig (Folio)',
    orgTitle: 'PUP Taguig Campus',
    footerText: 'Polytechnic University of the Philippines - Taguig Campus',
    accentColor: '#800000',
    paperSize: 'folio',
    isDefault: false,
  },
];