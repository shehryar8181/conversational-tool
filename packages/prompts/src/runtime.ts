import { getDefaultPromptContent } from './defaults.js';
import {
  getPromptDefinition,
  isPromptKey,
  listPromptDefinitions,
  type PromptKey,
} from './registry.js';
import { PromptTemplateError, renderPromptTemplate } from './render.js';

export type PromptContentSource = 'default' | 'override';

export interface ActivePromptOverride {
  readonly promptKey: PromptKey;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly content: string;
}

export interface ResolvedPrompt {
  readonly promptKey: PromptKey;
  readonly content: string;
  readonly source: PromptContentSource;
  /** Stable version label for metering: "default" or published version number. */
  readonly versionLabel: string;
  readonly versionId: string | null;
  readonly versionNumber: number | null;
}

/**
 * Process-local active override cache. Hydrated by the API from DB; defaults always work offline.
 */
export class PromptRuntime {
  private overrides = new Map<string, ActivePromptOverride>();

  hydrate(entries: readonly ActivePromptOverride[]): void {
    const next = new Map<string, ActivePromptOverride>();
    for (const entry of entries) {
      if (!isPromptKey(entry.promptKey)) {
        continue;
      }
      next.set(entry.promptKey, entry);
    }
    this.overrides = next;
  }

  clear(): void {
    this.overrides = new Map();
  }

  setOverride(entry: ActivePromptOverride): void {
    this.overrides.set(entry.promptKey, entry);
  }

  removeOverride(promptKey: PromptKey): void {
    this.overrides.delete(promptKey);
  }

  getOverride(promptKey: PromptKey): ActivePromptOverride | null {
    return this.overrides.get(promptKey) ?? null;
  }

  resolve(
    promptKey: string,
    variables: Readonly<Record<string, string>> = {},
  ): ResolvedPrompt {
    if (!isPromptKey(promptKey)) {
      throw new PromptTemplateError('UNKNOWN_PROMPT', `Unknown prompt key "${promptKey}".`);
    }
    void getPromptDefinition(promptKey);
    const override = this.overrides.get(promptKey);
    const template = override?.content ?? getDefaultPromptContent(promptKey);
    const content = renderPromptTemplate(promptKey, template, variables);
    if (override) {
      return {
        promptKey,
        content,
        source: 'override',
        versionLabel: String(override.versionNumber),
        versionId: override.versionId,
        versionNumber: override.versionNumber,
      };
    }
    return {
      promptKey,
      content,
      source: 'default',
      versionLabel: 'default',
      versionId: null,
      versionNumber: null,
    };
  }

  /** Template body currently active (before variable render) for admin display. */
  getActiveTemplate(promptKey: PromptKey): {
    readonly content: string;
    readonly source: PromptContentSource;
    readonly versionId: string | null;
    readonly versionNumber: number | null;
  } {
    const override = this.overrides.get(promptKey);
    if (override) {
      return {
        content: override.content,
        source: 'override',
        versionId: override.versionId,
        versionNumber: override.versionNumber,
      };
    }
    return {
      content: getDefaultPromptContent(promptKey),
      source: 'default',
      versionId: null,
      versionNumber: null,
    };
  }

  listCatalog(): ReadonlyArray<{
    readonly key: PromptKey;
    readonly name: string;
    readonly description: string;
    readonly category: string;
    readonly source: PromptContentSource;
    readonly versionLabel: string;
    readonly versionId: string | null;
    readonly versionNumber: number | null;
    readonly variables: ReturnType<typeof getPromptDefinition>['variables'];
  }> {
    return listPromptDefinitions().map((definition) => {
      const active = this.getActiveTemplate(definition.key);
      return {
        key: definition.key,
        name: definition.name,
        description: definition.description,
        category: definition.category,
        source: active.source,
        versionLabel: active.versionNumber === null ? 'default' : String(active.versionNumber),
        versionId: active.versionId,
        versionNumber: active.versionNumber,
        variables: definition.variables,
      };
    });
  }
}

/** Shared runtime used by AI builders and API hydration. */
export const promptRuntime = new PromptRuntime();
