/*
 * Adapter: Claude (claude.ai).
 * Tin nhắn người dùng: [data-testid="user-message"]
 * Câu trả lời: .font-claude-response (bản cũ: .font-claude-message)
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.adapters.some((a) => a.id === 'claude')) return;

  const SEL = {
    user: '[data-testid="user-message"]',
    assistant: '.font-claude-response, .font-claude-message, [data-testid="assistant-message"]',
    skip: '.sr-only, [data-testid="action-bar-copy"], [data-testid="message-warning"]'
  };
  const ALL = `${SEL.user}, ${SEL.assistant}`;
  const nodes = () => AIX.topLevel(ALL);

  AIX.adapters.push({
    id: 'claude',
    name: () => 'Claude',
    match: (l) => /(^|\.)claude\.ai$/.test(l.hostname),
    skip: SEL.skip,
    root: () => document.querySelector('main') || document.body,
    title: () => {
      const t = document.title.replace(/\s*[-|–]\s*Claude\s*$/i, '').trim();
      return t && t !== 'Claude' ? t : '';
    },
    count: () => nodes().length,
    async loadAll() {
      const first = nodes()[0];
      if (first) await AIX.loadAllByScrollingUp(() => nodes().length, first);
    },
    async extract() {
      const messages = nodes().map((el) => ({ role: el.matches(SEL.user) ? 'user' : 'assistant', node: el }));
      return { messages };
    }
  });
})();
