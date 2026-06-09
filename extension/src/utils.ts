export interface Payload {
  image?: string;
  text?: string;
  timestamp: number;
}

export interface TargetSelector {
  urlPattern: string;
  selector: string;
}

export interface Settings {
  serverUrl: string;
  apiKey: string;
  targetSelectors: TargetSelector[];
}

export const DEFAULT_SETTINGS: Settings = {
  serverUrl: 'http://localhost:5858',
  apiKey: '',
  targetSelectors: [
    { urlPattern: 'https://github.com/m4i/tele-prompt/blob/main/sample.md', selector: 'article.markdown-body > div' },
  ],
};

export const getSettings = async (): Promise<Settings> => {
  try {
    const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    return {
      serverUrl: stored.serverUrl || DEFAULT_SETTINGS.serverUrl,
      apiKey: stored.apiKey || DEFAULT_SETTINGS.apiKey,
      targetSelectors: Array.isArray(stored.targetSelectors)
        ? stored.targetSelectors
        : DEFAULT_SETTINGS.targetSelectors,
    };
  } catch (error) {
    return DEFAULT_SETTINGS;
  }
};

export const saveSettings = async (settings: Partial<Settings>) => {
  return chrome.storage.sync.set(settings);
};

export const urlMatchesPattern = (href: string, pattern: string): boolean => {
  try {
    const regexp = wildcardToRegExp(pattern);
    return regexp.test(href);
  } catch (error) {
    return href.includes(pattern);
  }
};

export const findMatchingSelector = (href: string, selectors: TargetSelector[]): string | null => {
  const match = selectors.find((entry) => urlMatchesPattern(href, entry.urlPattern));
  return match ? match.selector : null;
};

const wildcardToRegExp = (pattern: string): RegExp => {
  // Escape regex special chars except * which will act as wildcard.
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const withWildcards = escaped.replace(/\*/g, '.*');
  return new RegExp(withWildcards);
};

export const buildAuthHeaders = (apiKey: string): Record<string, string> => ({
  'Content-Type': 'application/json',
  'X-Api-Key': apiKey || '',
});

export const nowTimestamp = () => Date.now();
