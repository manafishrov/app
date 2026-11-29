import type { ThemeAppearance } from './roles';
import type { ThemeDefinition } from './themes';

/** One opening of the theme editor. `editing` is set when a saved theme is changed in place. */
export type ThemeEditorSession = {
  key: number;
  seed: ThemeDefinition;
  editing: boolean;
  name: string;
  appearance: ThemeAppearance;
};

const [undef] = [] as undefined[];
const [themeEditorSession, setThemeEditorSession] = createSignal<ThemeEditorSession>();
let nextKey = 0;

export const openThemeEditor = (session: Omit<ThemeEditorSession, 'key'>): void => {
  nextKey += 1;
  setThemeEditorSession({ ...session, key: nextKey });
};

export const closeThemeEditor = (): void => {
  setThemeEditorSession(undef);
};

export { themeEditorSession };
