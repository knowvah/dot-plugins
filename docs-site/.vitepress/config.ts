// SPDX-License-Identifier: EPL-2.0
/** The configuration of the site. README.md in this folder says how the site is put together. */
import { LOCALES } from './i18n.ts';
import { siteConfig } from './site-config.ts';
import { installedTheme, lookOf } from './theme-source.ts';

const look = lookOf(installedTheme());
for (const warning of look.warnings) console.warn(warning);

export default siteConfig(LOCALES, look);
