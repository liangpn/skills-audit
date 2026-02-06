export function defaultBaseUrlForType(providerType: string): string {
  switch (providerType.trim().toLowerCase()) {
    case "anthropic":
      return "https://api.anthropic.com";
    case "gemini":
      return "https://generativelanguage.googleapis.com";
    default:
      return "https://api.openai.com/v1";
  }
}

