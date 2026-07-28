import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import modelService from './api/services/modelService';
import DocsGPT3 from './assets/cute_docsgpt3.svg';
import ObsidianHowToDialog from './components/message-input/ObsidianHowToDialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './components/ui/select';
import {
  selectAvailableModels,
  selectSelectedModel,
  selectToken,
  setAvailableModels,
  setModelsLoading,
  setSelectedModel,
} from './preferences/preferenceSlice';

import type { Model } from './models/types';

function HeroModelSelect() {
  const dispatch = useDispatch();
  const selectedModel = useSelector(selectSelectedModel);
  const availableModels = useSelector(selectAvailableModels);
  const token = useSelector(selectToken);
  // Tracks which token the cached availableModels were loaded for.
  // Without this, the early-return below pins the anonymous/built-in
  // list forever once it's populated — login/logout never refetches
  // and a user's BYOM models stay invisible.
  const lastLoadedTokenRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const loadModels = async () => {
      if (
        (availableModels?.length ?? 0) > 0 &&
        lastLoadedTokenRef.current === token
      ) {
        return;
      }
      dispatch(setModelsLoading(true));
      try {
        const response = await modelService.getModels(token);
        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
        const data = await response.json();
        const models = data.models || [];
        const transformed = modelService.transformModels(models);

        dispatch(setAvailableModels(transformed));
        lastLoadedTokenRef.current = token;
        if (!selectedModel && transformed.length > 0) {
          const defaultModel =
            transformed.find((m: Model) => m.id === data.default_model_id) ||
            transformed[0];
          dispatch(setSelectedModel(defaultModel));
        } else if (selectedModel && transformed.length > 0) {
          const isValid = transformed.find(
            (m: Model) => m.id === selectedModel.id,
          );
          if (!isValid) {
            const defaultModel =
              transformed.find((m: Model) => m.id === data.default_model_id) ||
              transformed[0];
            dispatch(setSelectedModel(defaultModel));
          }
        }
      } catch (error) {
        console.error('Failed to load models:', error);
      } finally {
        dispatch(setModelsLoading(false));
      }
    };

    loadModels();
  }, [availableModels?.length, dispatch, selectedModel, token]);

  const hasModels = availableModels && (availableModels?.length ?? 0) > 0;

  return (
    <Select
      value={selectedModel?.id}
      onValueChange={(value) => {
        const model = availableModels?.find((m: Model) => m.id === value);
        if (model) dispatch(setSelectedModel(model));
      }}
      disabled={!hasModels}
    >
      <SelectTrigger
        className="bg-muted dark:bg-card text-foreground hover:bg-muted dark:hover:bg-card w-full justify-between rounded-4xl border-0 px-6 py-3 text-base shadow-none data-[state=open]:rounded-b-none"
        size="lg"
      >
        <SelectValue placeholder="Select Model" />
      </SelectTrigger>
      <SelectContent className="bg-muted dark:bg-card rounded-t-none rounded-b-4xl border-0 shadow-md data-[side=bottom]:translate-y-0">
        {hasModels ? (
          availableModels?.map((model: Model) => (
            <SelectItem
              key={model.id}
              value={model.id}
              className="px-5 py-3 text-base [&_[data-slot=select-item-indicator]]:right-5"
            >
              {model.display_name}
            </SelectItem>
          ))
        ) : (
          <div className="text-muted-foreground px-5 py-3 text-base">
            No models available
          </div>
        )}
      </SelectContent>
    </Select>
  );
}

/** Branding + model select — kept compact so the input is the focus. */
export default function Hero() {
  return (
    <div className="text-foreground flex w-full flex-col items-center">
      <div className="mb-1 flex items-center">
        <span className="text-3xl font-semibold sm:text-4xl">DocsGPT_ReJg</span>
        <img className="mb-1 inline w-12 sm:w-14" src={DocsGPT3} alt="DocsGPT_ReJg" />
      </div>
      <div className="relative w-64 sm:w-72">
        <HeroModelSelect />
      </div>
    </div>
  );
}

/**
 * Secondary demo prompts — title only; full query appears on hover (flyover).
 * Rendered below the main input so they are not the primary focus.
 */
const FALLBACK_DEMOS: Array<{ header: string; query: string }> = [
  { header: 'Learn about DocsGPT', query: 'What is DocsGPT?' },
  {
    header: 'Summarize documentation',
    query: 'Summarize current context',
  },
  {
    header: 'Write Code',
    query: 'Write code for api request to /api/answer',
  },
  {
    header: 'Learning Assistance',
    query: 'Write potential questions for context',
  },
];

export function HeroSuggestions({
  handleQuestion,
}: {
  handleQuestion: ({
    question,
    isRetry,
  }: {
    question: string;
    isRetry?: boolean;
  }) => void;
}) {
  const { t } = useTranslation();
  const [howToOpen, setHowToOpen] = useState(false);
  const demosRaw = t('demo', { returnObjects: true });
  const demos = (
    Array.isArray(demosRaw) && demosRaw.length > 0
      ? demosRaw
      : FALLBACK_DEMOS
  ) as Array<{ header: string; query: string }>;

  const chipClass =
    'group border-border text-foreground hover:border-primary/40 hover:bg-muted/60 dark:hover:bg-muted/30 bg-card relative rounded-full border px-3.5 py-1.5 text-left text-sm transition-colors dark:bg-transparent';
  const flyoverClass =
    'bg-popover text-popover-foreground border-border pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[min(20rem,80vw)] -translate-x-1/2 rounded-lg border px-3 py-2 text-xs leading-snug opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100';

  return (
    <div className="w-full max-w-full">
      <p className="text-muted-foreground mb-2 text-center text-xs font-medium tracking-wide uppercase">
        Suggestions
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {demos.map((demo, key) =>
          demo.header && demo.query ? (
            <button
              key={key}
              type="button"
              onClick={() => handleQuestion({ question: demo.query })}
              title={demo.query}
              className={chipClass}
            >
              <span className="text-muted-foreground group-hover:text-foreground font-medium">
                {demo.header}
              </span>
              <span role="tooltip" className={flyoverClass}>
                {demo.query}
              </span>
            </button>
          ) : null,
        )}

        {/* DocsGPT_ReJg: help chip — opens how-to (does not send a chat message) */}
        <button
          type="button"
          onClick={() => setHowToOpen(true)}
          title="How to link the chat to Obsidian"
          className={`${chipClass} border-violet-500/40 hover:border-violet-500/70`}
        >
          <span className="font-medium text-violet-700 group-hover:text-violet-600 dark:text-violet-300 dark:group-hover:text-violet-200">
            Obsidian Link
          </span>
          <span role="tooltip" className={flyoverClass}>
            How to link the chat to Obsidian
          </span>
        </button>
      </div>

      <ObsidianHowToDialog open={howToOpen} onOpenChange={setHowToOpen} />
    </div>
  );
}
