(() => {
  const globalScope = globalThis;
  const loaderKey = '__diiplContentModulePromise__';

  if (globalScope[loaderKey]) {
    return;
  }

  const moduleUrl = chrome.runtime.getURL('assets/content.js');
  globalScope[loaderKey] = import(moduleUrl).catch((error) => {
    console.error('[diipl] failed to load content module:', error);
    globalScope[loaderKey] = undefined;
  });
})();
