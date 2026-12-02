/*
 * Adapter: ChatGPT (chatgpt.com, chat.openai.com).
 * Mỗi tin nhắn có thuộc tính data-message-author-role="user|assistant",
 * thuộc tính này ổn định hơn nhiều so với class.
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.adapters.some((a) => a.id === 'chatgpt')) return;

  const SEL = {
    message: '[data-message-author-role]',
    skip: '.sr-only, [data-testid$="-action-button"], [data-testid="webpage-citation-pill"] svg'
  };
  const nodes = () => AIX.topLevel(SEL.message);

  AIX.adapters.push({
    id: 'chatgpt',
    name: () => 'ChatGPT',
    match: (l) => /(^|\.)(chatgpt\.com|chat\.openai\.com)$/.test(l.hostname),
    skip: SEL.skip,
    root: () => document.querySelector('main') || document.body,
    title: () => {
      const t = document.title.replace(/\s*[-|–]\s*ChatGPT\s*$/i, '').trim();
      return t && t !== 'ChatGPT' ? t : '';
    },
    count: () => nodes().length,
    async loadAll() {
      const first = nodes()[0];
      if (first) await AIX.loadAllByScrollingUp(() => nodes().length, first);
    },
    async extract() {
      const messages = [];
      let model = '';
      for (const el of nodes()) {
        const role = el.getAttribute('data-message-author-role');
        if (role !== 'user' && role !== 'assistant') continue;
        if (role === 'assistant') model = el.getAttribute('data-message-model-slug') || model;
        messages.push({ role, node: el });
      }
      return { messages, model };
    }
  });
})();
