import type { ReactNode } from 'react';

import ObsidianIcon from '../../assets/obsidian.svg';
import howToMarkdown from '../../obsidian/HOW_TO_OBSIDIAN_LINK.md?raw';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

type ObsidianHowToDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Simple markdown-ish renderer for the how-to guide (headings, lists, code, hr).
 * Avoids adding a heavy markdown dependency for one help dialog.
 */
function HowToBody({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, '\n').split('\n');
  const elements: ReactNode[] = [];
  let i = 0;
  let key = 0;

  const flushParagraph = (lines: string[]) => {
    const text = lines.join(' ').trim();
    if (!text) return;
    elements.push(
      <p key={key++} className="text-foreground/90 text-sm leading-relaxed">
        {text}
      </p>,
    );
  };

  while (i < blocks.length) {
    const line = blocks[i];

    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      i += 1;
      const code: string[] = [];
      while (i < blocks.length && !blocks[i].startsWith('```')) {
        code.push(blocks[i]);
        i += 1;
      }
      i += 1; // closing fence
      elements.push(
        <pre
          key={key++}
          className="bg-muted overflow-x-auto rounded-lg p-3 text-xs leading-relaxed"
        >
          <code>{code.join('\n')}</code>
          {lang ? (
            <span className="text-muted-foreground sr-only">{lang}</span>
          ) : null}
        </pre>,
      );
      continue;
    }

    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={key++} className="text-foreground mt-2 text-lg font-semibold">
          {line.slice(2)}
        </h2>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3
          key={key++}
          className="text-foreground mt-4 text-base font-semibold"
        >
          {line.slice(3)}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('### ')) {
      elements.push(
        <h4
          key={key++}
          className="text-foreground mt-3 text-sm font-semibold"
        >
          {line.slice(4)}
        </h4>,
      );
      i += 1;
      continue;
    }
    if (line.trim() === '---') {
      elements.push(
        <hr key={key++} className="border-border my-3" />,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('| ') && line.includes('|')) {
      const rows: string[][] = [];
      while (i < blocks.length && blocks[i].startsWith('|')) {
        const row = blocks[i]
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
        // skip markdown separator row
        if (!row.every((c) => /^[-:]+$/.test(c))) {
          rows.push(row);
        }
        i += 1;
      }
      if (rows.length) {
        elements.push(
          <div key={key++} className="overflow-x-auto">
            <table className="border-border w-full border-collapse text-left text-xs">
              <tbody>
                {rows.map((row, ri) => (
                  <tr key={ri} className="border-border border-b">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`px-2 py-1.5 align-top ${
                          ri === 0 ? 'font-semibold' : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
      }
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ') || /^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (
        i < blocks.length &&
        (blocks[i].startsWith('- ') ||
          blocks[i].startsWith('* ') ||
          /^\d+\.\s/.test(blocks[i]) ||
          blocks[i].startsWith('  '))
      ) {
        items.push(blocks[i].replace(/^(\d+\.\s|- |\* )/, '').trim());
        i += 1;
      }
      elements.push(
        <ul
          key={key++}
          className="text-foreground/90 list-disc space-y-1 pl-5 text-sm"
        >
          {items.map((item, ii) => (
            <li key={ii}>{item}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    const para: string[] = [];
    while (i < blocks.length && blocks[i].trim() !== '' && !blocks[i].startsWith('#') && !blocks[i].startsWith('```') && !blocks[i].startsWith('|') && !blocks[i].startsWith('- ') && !blocks[i].startsWith('* ') && !/^\d+\.\s/.test(blocks[i]) && blocks[i].trim() !== '---') {
      para.push(blocks[i]);
      i += 1;
    }
    flushParagraph(para);
  }

  return <div className="flex flex-col gap-2">{elements}</div>;
}

export default function ObsidianHowToDialog({
  open,
  onOpenChange,
}: ObsidianHowToDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(85vh,40rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-border shrink-0 border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <img src={ObsidianIcon} alt="" className="h-6 w-6" />
            How to link the chat to Obsidian
          </DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <HowToBody source={howToMarkdown} />
        </div>
        <DialogFooter className="border-border shrink-0 border-t px-6 py-3">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
