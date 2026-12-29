import { messages } from '../locales';

const textState = new WeakMap();
const attributeState = new WeakMap();
const translatedAttributes = ['aria-label', 'title', 'placeholder'];

function translateValue(original, locale, dictionary) {
  if (locale !== 'en') return original;
  const trimmed = original.trim();
  const translated = dictionary[trimmed];
  if (!translated) return original;
  const start = original.indexOf(trimmed);
  return `${original.slice(0, start)}${translated}${original.slice(start + trimmed.length)}`;
}

function translateTextNode(node, locale) {
  const current = node.nodeValue || '';
  const previous = textState.get(node);
  const original = previous && current === previous.translated ? previous.original : current;
  const translated = translateValue(original, locale, messages.en.legacy);
  if (translated !== current) node.nodeValue = translated;
  if (translated !== original || previous) {
    textState.set(node, { original, translated });
  }
}

function translateElementAttributes(element, locale) {
  let state = attributeState.get(element);
  if (!state) {
    state = new Map();
    attributeState.set(element, state);
  }

  translatedAttributes.forEach(name => {
    const current = element.getAttribute(name);
    if (current === null) return;
    const previous = state.get(name);
    const original = previous && current === previous.translated ? previous.original : current;
    const translated = translateValue(original, locale, messages.en.attributes);
    if (translated !== current) element.setAttribute(name, translated);
    if (translated !== original || previous) state.set(name, { original, translated });
  });
}

function translateSubtree(root, locale) {
  if (root.nodeType === 3) {
    translateTextNode(root, locale);
    return;
  }
  const document = root.ownerDocument || window.document;
  if (root.nodeType === 1) translateElementAttributes(root, locale);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    translateTextNode(node, locale);
    node = walker.nextNode();
  }
  if (root.querySelectorAll) {
    root.querySelectorAll('*').forEach(element => translateElementAttributes(element, locale));
  }
}

export function translateLegacyPage(root, locale) {
  if (root) translateSubtree(root, locale);
}

export function observeLegacyTranslations(root, getLocale) {
  const observer = new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === 'characterData') {
        translateTextNode(record.target, getLocale());
      } else if (record.type === 'attributes') {
        translateElementAttributes(record.target, getLocale());
      } else {
        record.addedNodes.forEach(node => {
          if (node.nodeType === 1 || node.nodeType === 3) translateSubtree(node, getLocale());
        });
      }
    });
  });
  observer.observe(root, {
    attributes: true,
    attributeFilter: translatedAttributes,
    characterData: true,
    childList: true,
    subtree: true
  });
  return observer;
}
