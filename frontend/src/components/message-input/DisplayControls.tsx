import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import ObsidianIcon from '../../assets/obsidian.svg';
import { useDarkTheme } from '../../hooks';
import {
  FONT_SIZE_OPTIONS,
  useDisplayPreferences,
  type FontSizeOption,
} from '../../hooks/useDisplayPreferences';
import { getObsidianSession } from '../../obsidian/obsidianStorage';
import ObsidianDialog from './ObsidianDialog';

/**
 * Toolbar controls under the chat input:
 * - Font size (S / M / L / XL)
 * - Black-on-white / white-on-black toggle
 * - Obsidian vault + Request folder link
 */
export default function DisplayControls() {
  const { t } = useTranslation();
  const [isDarkTheme, toggleTheme] = useDarkTheme();
  const { fontSize, setFontSize } = useDisplayPreferences();
  const [obsidianOpen, setObsidianOpen] = useState(false);
  const session = getObsidianSession();

  return (
    <>
      <div className="flex items-center gap-1 sm:gap-1.5">
        {/* Font size */}
        <div
          className="border-border bg-background/60 dark:bg-muted/40 flex items-center rounded-full border p-0.5"
          role="group"
          aria-label={t('rej.fontSize', { defaultValue: 'Font size' })}
        >
          {FONT_SIZE_OPTIONS.map((option) => {
            const selected = fontSize === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setFontSize(option.value as FontSizeOption)}
                className={`min-w-7 rounded-full px-1.5 py-0.5 text-xs font-semibold transition-colors sm:min-w-8 sm:px-2 sm:py-1 sm:text-sm ${
                  selected
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
                aria-pressed={selected}
                title={`${t('rej.fontSize', { defaultValue: 'Font size' })}: ${option.label} (${option.px}px)`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Black on white / White on black */}
        <button
          type="button"
          onClick={toggleTheme}
          className="border-border hover:bg-muted dark:hover:bg-muted flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9"
          aria-label={
            isDarkTheme
              ? t('rej.switchToLight', {
                  defaultValue: 'Switch to black on white',
                })
              : t('rej.switchToDark', {
                  defaultValue: 'Switch to white on black',
                })
          }
          title={
            isDarkTheme
              ? t('rej.blackOnWhite', { defaultValue: 'Black on white' })
              : t('rej.whiteOnBlack', { defaultValue: 'White on black' })
          }
        >
          <span
            className="relative flex h-5 w-5 overflow-hidden rounded-full border border-current sm:h-5.5 sm:w-5.5"
            aria-hidden
          >
            <span
              className={`h-full w-1/2 ${
                isDarkTheme ? 'bg-white' : 'bg-black'
              }`}
            />
            <span
              className={`h-full w-1/2 ${
                isDarkTheme ? 'bg-black' : 'bg-white'
              }`}
            />
          </span>
        </button>

        {/* Obsidian link */}
        <button
          type="button"
          onClick={() => setObsidianOpen(true)}
          className={`border-border hover:bg-muted dark:hover:bg-muted flex h-8 items-center gap-1 rounded-full border px-2 transition-colors sm:h-9 sm:px-2.5 ${
            session?.writeOnComplete
              ? 'border-violet-500/60 bg-violet-500/10'
              : ''
          }`}
          aria-label={t('rej.obsidianSetup', {
            defaultValue: 'Set up Obsidian link',
          })}
          title={
            session?.writeOnComplete
              ? `${t('rej.obsidianActive', { defaultValue: 'Obsidian active' })}: ${session.folderName}`
              : t('rej.obsidianSetup', {
                  defaultValue: 'Set up Obsidian link',
                })
          }
        >
          <img
            src={ObsidianIcon}
            alt=""
            className="h-4 w-4 sm:h-4.5 sm:w-4.5"
          />
          <span className="text-muted-foreground hidden text-xs font-medium sm:inline sm:text-sm">
            Obsidian
          </span>
        </button>
      </div>

      <ObsidianDialog open={obsidianOpen} onOpenChange={setObsidianOpen} />
    </>
  );
}
