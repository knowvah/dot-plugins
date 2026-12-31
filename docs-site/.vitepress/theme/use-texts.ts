/** The texts of the site's own components, in the language of the page. */
import { computed, type ComputedRef } from 'vue';
import { useData } from 'vitepress';
import { pickStrings, type ComponentStrings, type SiteThemeConfig } from './strings.ts';

export function useTexts(): ComputedRef<ComponentStrings> {
  const { lang, theme } = useData<SiteThemeConfig>();
  return computed(() => pickStrings(lang.value, theme.value.componentsByLang));
}
