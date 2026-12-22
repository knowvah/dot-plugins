export default {
  title: 'Test site',
  base: '/docs/',
  themeConfig: { search: { provider: 'local' } },
  vue: { template: { compilerOptions: { isCustomElement: (tag) => tag === 'dot-explorer' } } },
};
