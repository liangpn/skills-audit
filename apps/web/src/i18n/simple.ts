const en: Record<string, string> = {
  "tabs.providers": "Providers",
  "tabs.prompts": "Prompts",
  "tabs.agents": "Agents",

  remove: "Remove",
  close: "Close",
  cancel: "Cancel",

  "errors.notTauri": "Backend is not available.",

  "workRules.colActions": "Actions",
  "workRules.edit": "Edit",
  "workRules.save": "Save",
  "workRules.create": "Create",
  "workRules.previewEmpty": "(Empty)",
  "workRules.contentEditTab": "Edit",
  "workRules.contentPreviewTab": "Preview",

  "agents.providersTitle": "Providers",
  "agents.providersEmpty": "No providers yet.",
  "agents.newProvider": "New provider",
  "agents.editProvider": "Edit provider",
  "agents.providerName": "Name",
  "agents.providerType": "Type",
  "agents.providerBaseUrl": "Base URL (optional)",
  "agents.providerApiKey": "API key",
  "agents.providerApiKeyHint": "Stored locally. Prefer env var for better safety.",
  "agents.providerApiKeyHintConfigured": "Key is configured. Enter to replace, or clear it.",
  "agents.providerApiKeyClear": "Clear stored API key",
  "agents.providerApiKeyEnv": "API key env var (optional)",
  "agents.envHint": "Example: OPENAI_API_KEY",
  "agents.providerDefaultModel": "Default model (optional)",
  "agents.providerTypeOpenAI": "OpenAI (compatible)",
  "agents.providerTypeAnthropic": "Anthropic",
  "agents.providerTypeGemini": "Gemini",
  "agents.providerKeyConfigured": "key configured",
  "agents.providerNameRequired": "Provider name is required.",
  "agents.providerCreated": "Provider created.",
  "agents.providerSaved": "Provider saved.",
  "agents.providerDeleted": "Provider deleted.",
  "agents.confirmDeleteProvider": "Delete this provider?",
  "agents.showAdvanced": "Show advanced",
  "agents.hideAdvanced": "Hide advanced",

  "prompts.title": "Prompts",
  "prompts.empty": "No prompts yet.",
  "prompts.newPrompt": "New prompt",
  "prompts.editPrompt": "Edit prompt",
  "prompts.name": "Name",
  "prompts.prompt": "Prompt (Markdown)",
  "prompts.noSummary": "(No summary)",
  "prompts.nameRequired": "Prompt name is required.",
  "prompts.promptRequired": "Prompt content is required.",
  "prompts.created": "Prompt created.",
  "prompts.saved": "Prompt saved.",
  "prompts.deleted": "Prompt deleted.",
  "prompts.confirmDelete": "Delete this prompt?",

  "agents.title": "Agents",
  "agents.agentsTitle": "Agents",
  "agents.agentsEmpty": "No agents yet.",
  "agents.newAgent": "New agent",
  "agents.editAgent": "Edit agent",
  "agents.agentName": "Name",
  "agents.agentProvider": "Provider",
  "agents.agentModel": "Model (optional)",
  "agents.agentModelPlaceholder": "e.g. gpt-4o-mini",
  "agents.agentPrompt": "Prompt",
  "agents.noProviders": "No providers. Create one first.",
  "agents.noPrompts": "No prompts. Create one first.",
  "agents.agentNameRequired": "Agent name is required.",
  "agents.agentProviderRequired": "Provider is required.",
  "agents.agentPromptRequired": "Prompt is required.",
  "agents.agentCreated": "Agent created.",
  "agents.agentSaved": "Agent saved.",
  "agents.agentDeleted": "Agent deleted.",
  "agents.confirmDeleteAgent": "Delete this agent?",
};

function interpolate(template: string, vars?: Record<string, unknown>) {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    const val = vars[k];
    return val == null ? "" : String(val);
  });
}

export function t(key: string, vars?: Record<string, unknown>) {
  const template = en[key] ?? key;
  return interpolate(template, vars);
}

