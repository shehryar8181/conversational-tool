import { getPromptDefinition, type PromptKey } from './registry.js';

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;
const UNSAFE_TEMPLATE_RE = /\{\{|\}\}|\$\{|<%|%>|`/;

export class PromptTemplateError extends Error {
  readonly code:
    | 'UNKNOWN_PROMPT'
    | 'UNKNOWN_VARIABLE'
    | 'MISSING_VARIABLE'
    | 'INVALID_VARIABLE'
    | 'INVALID_TEMPLATE'
    | 'CONTENT_TOO_LARGE';

  constructor(
    code: PromptTemplateError['code'],
    message: string,
  ) {
    super(message);
    this.name = 'PromptTemplateError';
    this.code = code;
  }
}

export function extractPlaceholders(template: string): readonly string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER_RE)) {
    found.add(match[1]!);
  }
  return [...found];
}

/**
 * Restricted substitution: only {{name}} placeholders. No expressions, loops, or code.
 */
export function renderPromptTemplate(
  promptKey: PromptKey,
  template: string,
  variables: Readonly<Record<string, string>>,
): string {
  const definition = getPromptDefinition(promptKey);
  if (template.length > definition.maxContentChars) {
    throw new PromptTemplateError(
      'CONTENT_TOO_LARGE',
      `Template exceeds maxContentChars (${definition.maxContentChars}).`,
    );
  }

  const declared = new Map(definition.variables.map((variable) => [variable.name, variable]));
  const placeholders = extractPlaceholders(template);

  for (const name of placeholders) {
    if (!declared.has(name)) {
      throw new PromptTemplateError(
        'UNKNOWN_VARIABLE',
        `Unknown placeholder "{{${name}}}" for prompt "${promptKey}".`,
      );
    }
  }

  for (const variable of definition.variables) {
    if (!variable.required) {
      continue;
    }
    if (!(variable.name in variables)) {
      throw new PromptTemplateError(
        'MISSING_VARIABLE',
        `Required variable "${variable.name}" is missing for prompt "${promptKey}".`,
      );
    }
  }

  for (const [name, value] of Object.entries(variables)) {
    const declaredVariable = declared.get(name);
    if (!declaredVariable) {
      throw new PromptTemplateError(
        'UNKNOWN_VARIABLE',
        `Variable "${name}" is not declared for prompt "${promptKey}".`,
      );
    }
    if (typeof value !== 'string') {
      throw new PromptTemplateError(
        'INVALID_VARIABLE',
        `Variable "${name}" must be a string.`,
      );
    }
    if (value.length > declaredVariable.maxLength) {
      throw new PromptTemplateError(
        'INVALID_VARIABLE',
        `Variable "${name}" exceeds maxLength ${declaredVariable.maxLength}.`,
      );
    }
  }

  return template.replace(PLACEHOLDER_RE, (_match, name: string) => {
    const value = variables[name];
    if (value === undefined) {
      // Optional declared variables omit to empty string.
      return '';
    }
    return value;
  });
}

export function validatePromptTemplateSyntax(
  promptKey: PromptKey,
  template: string,
): void {
  const definition = getPromptDefinition(promptKey);
  if (typeof template !== 'string' || template.trim().length < 16) {
    throw new PromptTemplateError('INVALID_TEMPLATE', 'Prompt content is empty or too short.');
  }
  if (template.length > definition.maxContentChars) {
    throw new PromptTemplateError(
      'CONTENT_TOO_LARGE',
      `Template exceeds maxContentChars (${definition.maxContentChars}).`,
    );
  }
  // Reject nested braces / expression-like template forms beyond simple {{name}}.
  const withoutPlaceholders = template.replace(PLACEHOLDER_RE, '');
  if (withoutPlaceholders.includes('{{') || withoutPlaceholders.includes('}}')) {
    throw new PromptTemplateError(
      'INVALID_TEMPLATE',
      'Malformed placeholder syntax. Use {{name}} only.',
    );
  }
  if (/\$\{/.test(template) || /<%[\s\S]*%>/.test(template)) {
    throw new PromptTemplateError(
      'INVALID_TEMPLATE',
      'Executable template syntax is not allowed.',
    );
  }
  void UNSAFE_TEMPLATE_RE;

  const placeholders = extractPlaceholders(template);
  const declaredNames = new Set(definition.variables.map((variable) => variable.name));
  for (const name of placeholders) {
    if (!declaredNames.has(name)) {
      throw new PromptTemplateError(
        'UNKNOWN_VARIABLE',
        `Unknown placeholder "{{${name}}}" for prompt "${promptKey}".`,
      );
    }
  }
  for (const variable of definition.variables) {
    if (variable.required && !placeholders.includes(variable.name)) {
      throw new PromptTemplateError(
        'MISSING_VARIABLE',
        `Required placeholder "{{${variable.name}}}" is missing from the template.`,
      );
    }
  }

  // Dry-run with empty strings for required vars to ensure render path is valid.
  const sample: Record<string, string> = {};
  for (const variable of definition.variables) {
    sample[variable.name] = 'x';
  }
  renderPromptTemplate(promptKey, template, sample);
}
