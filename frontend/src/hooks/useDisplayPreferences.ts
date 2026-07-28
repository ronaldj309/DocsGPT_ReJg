import { useCallback, useEffect, useState } from 'react';

export type FontSizeOption = 'sm' | 'md' | 'lg' | 'xl';

export const FONT_SIZE_OPTIONS: {
  value: FontSizeOption;
  label: string;
  px: number;
}[] = [
  { value: 'sm', label: 'S', px: 14 },
  { value: 'md', label: 'M', px: 16 },
  { value: 'lg', label: 'L', px: 18 },
  { value: 'xl', label: 'XL', px: 20 },
];

const FONT_SIZE_KEY = 'docsgpt_rejg_font_size';

function isFontSizeOption(value: string | null): value is FontSizeOption {
  return value === 'sm' || value === 'md' || value === 'lg' || value === 'xl';
}

function getInitialFontSize(): FontSizeOption {
  if (typeof window === 'undefined') return 'md';
  const stored = localStorage.getItem(FONT_SIZE_KEY);
  return isFontSizeOption(stored) ? stored : 'md';
}

function applyFontSizeToDocument(size: FontSizeOption) {
  const option =
    FONT_SIZE_OPTIONS.find((item) => item.value === size) ??
    FONT_SIZE_OPTIONS[1];
  document.documentElement.style.setProperty(
    '--rej-font-size',
    `${option.px}px`,
  );
  document.documentElement.dataset.fontSize = size;
}

/** Apply stored font size as early as possible (call from main.tsx). */
export function initDisplayPreferences() {
  applyFontSizeToDocument(getInitialFontSize());
}

/**
 * Font-size preference for DocsGPT_ReJg.
 * Theme (black on white / white on black) continues to use useDarkTheme.
 */
export function useDisplayPreferences() {
  const [fontSize, setFontSizeState] =
    useState<FontSizeOption>(getInitialFontSize);

  useEffect(() => {
    applyFontSizeToDocument(fontSize);
    localStorage.setItem(FONT_SIZE_KEY, fontSize);
  }, [fontSize]);

  const setFontSize = useCallback((size: FontSizeOption) => {
    setFontSizeState(size);
  }, []);

  const cycleFontSize = useCallback(() => {
    setFontSizeState((current) => {
      const index = FONT_SIZE_OPTIONS.findIndex((o) => o.value === current);
      const next = FONT_SIZE_OPTIONS[(index + 1) % FONT_SIZE_OPTIONS.length];
      return next.value;
    });
  }, []);

  return {
    fontSize,
    setFontSize,
    cycleFontSize,
    fontSizeOptions: FONT_SIZE_OPTIONS,
  };
}
