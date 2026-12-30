/* MalariaCare Assistant - Frontend logic */
(function () {
  'use strict';

  const messagesEl = document.getElementById('messages');
  const formEl = document.getElementById('chatForm');
  const inputEl = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const suggestionsEl = document.getElementById('suggestions');
  const newChatBtn = document.getElementById('newChatBtn');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const sessionLabel = document.getElementById('sessionLabel');

  let sessionId = loadSessionId();
  let busy = false;

  function loadSessionId() {
    try {
      const stored = localStorage.getItem('malariacare_session_id');
      if (stored) return stored;
      const id = 'sess_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('malariacare_session_id', id);
      return id;
    } catch (e) {
      return 'sess_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }
  }

  function newSessionId() {
    try { localStorage.removeItem('malariacare_session_id'); } catch (e) {}
    sessionId = loadSessionId();
    updateSessionLabel();
  }

  function updateSessionLabel() {
    sessionLabel.textContent = 'Session ' + sessionId.slice(-6).toUpperCase();
  }

  // Minimal safe markdown -> HTML renderer (bold, italic, headers, lists, paragraphs)
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inlineFormat(text) {
    let s = escapeHtml(text);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    return s;
  }

  function renderMarkdown(text) {
    const lines = String(text).replace(/\r\n/g, '\n').split('\n');
    let html = '';
    let listType = null;
    let listItems = [];

    function flushList() {
      if (listType) {
        html += '<' + listType + '>' + listItems.map(i => '<li>' + inlineFormat(i) + '</li>').join('') + '</' + listType + '>';
        listType = null;
        listItems = [];
      }
    }

    let paragraph = [];
    function flushParagraph() {
      if (paragraph.length) {
        html += '<p>' + paragraph.map(inlineFormat).join('<br>') + '</p>';
        paragraph = [];
      }
    }

    for (const raw of lines) {
      const line = raw.trimEnd();
      if (!line.trim()) {
        flushList();
        flushParagraph();
        continue;
      }
      const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
      const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
      const heading = line.match(/^\s*#{1,4}\s+(.*)$/);
      if (bullet || numbered) {
        flushParagraph();
        const type = bullet ? 'ul' : 'ol';
        const content = bullet ? bullet[1] : numbered[1];
        if (listType && listType !== type) flushList();
        listType = type;
        listItems.push(content);
      } else if (heading) {
        flushList();
        flushParagraph();
        html += '<p><strong>' + inlineFormat(heading[1]) + '</strong></p>';
      } else {
        flushList();
        paragraph.push(line);
      }
    }
    flushList();
    flushParagraph();
    return html || '<p>' + inlineFormat(text) + '</p>';
  }

  function categoryClass(category) {
    const slug = String(category || 'General').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const allowed = ['prevention', 'symptoms', 'treatment', 'diagnosis', 'emergency', 'general', 'out-of-scope'];
    return allowed.includes(slug) ? slug : 'general';
  }

  function addMessage({ role, content, category }) {
    const isUser = role === 'user';
    const wrap = document.createElement('div');
    wrap.className = 'message ' + (isUser ? 'user' : 'bot') + (category === 'Emergency' ? ' emergency' : '');

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = isUser ? 'You' : 'MC';

    const contentWrap = document.createElement('div');
    contentWrap.className = 'bubble-wrap';

    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const name = document.createElement('span');
    name.className = 'meta-name';
    name.textContent = isUser ? 'You' : 'MalariaCare';
    meta.appendChild(name);
    if (!isUser && category) {
      const tag = document.createElement('span');
      tag.className = 'category-tag ' + categoryClass(category);
      tag.textContent = category;
      meta.appendChild(tag);
    }

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    if (isUser) {
      bubble.textContent = content;
    } else {
      bubble.innerHTML = renderMarkdown(content);
    }

    contentWrap.appendChild(meta);
    contentWrap.appendChild(bubble);
    wrap.appendChild(avatar);
    wrap.appendChild(contentWrap);
    messagesEl.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function showTyping() {
    const wrap = document.createElement('div');
    wrap.className = 'message bot';
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = 'MC';
    const contentWrap = document.createElement('div');
    contentWrap.className = 'bubble-wrap';
    const meta = document.createElement('div');
    meta.className = 'message-meta';
    meta.innerHTML = '<span class="meta-name">MalariaCare</span>';
    const bubble = document.createElement('div');
    bubble.className = 'bubble typing-bubble';
    bubble.setAttribute('aria-label', 'Assistant is typing');
    bubble.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
    contentWrap.appendChild(meta);
    contentWrap.appendChild(bubble);
    wrap.appendChild(avatar);
    wrap.appendChild(contentWrap);
    messagesEl.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function showError(message) {
    const wrap = document.createElement('div');
    wrap.className = 'message bot';
    wrap.innerHTML =
      '<div class="avatar" aria-hidden="true">MC</div>' +
      '<div class="bubble-wrap"><div class="message-meta"><span class="meta-name">MalariaCare</span>' +
      '<span class="category-tag emergency">Error</span></div>' +
      '<div class="bubble"><p>Sorry, something went wrong while connecting to the assistant.</p>' +
      '<p class="error-note">' + escapeHtml(message) + '</p>' +
      '<p><em>Medical disclaimer: This assistant is not a substitute for a doctor. If you have an emergency, seek urgent care immediately.</em></p>' +
      '</div></div>';
    messagesEl.appendChild(wrap);
    scrollToBottom();
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function isNearBottom() {
    return (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight) < 140;
  }

  function setBubbleContent(botWrap, text, streaming) {
    const bubble = botWrap && botWrap.querySelector('.bubble');
    if (!bubble) return;
    bubble.innerHTML = text ? renderMarkdown(text) : '';
    bubble.classList.toggle('is-streaming', Boolean(streaming));
    if (streaming) {
      const cursor = document.createElement('span');
      cursor.className = 'stream-cursor';
      cursor.setAttribute('aria-hidden', 'true');
      const lastEl = bubble.lastElementChild;
      if (lastEl && (lastEl.tagName === 'P' || lastEl.tagName === 'LI')) {
        lastEl.appendChild(cursor);
      } else {
        bubble.appendChild(cursor);
      }
    }
  }

  function setBusy(isBusy) {
    busy = isBusy;
    sendBtn.disabled = isBusy;
    inputEl.disabled = isBusy;
    if (isBusy) {
      sendBtn.querySelector('.send-btn-text').textContent = '...';
    } else {
      sendBtn.querySelector('.send-btn-text').textContent = 'Send';
      inputEl.focus();
    }
  }

  function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
  }

  function persistSession(id) {
    if (id) sessionId = id;
    try { localStorage.setItem('malariacare_session_id', sessionId); } catch (e) {}
    updateSessionLabel();
  }

  async function readEventStream(res, handlers) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    function handleBlock(block) {
      const dataLines = block.split(/\r?\n/).filter(l => l.startsWith('data:'));
      if (!dataLines.length) return;
      const dataStr = dataLines.map(l => l.replace(/^data:\s?/, '')).join('\n');
      let evt;
      try { evt = JSON.parse(dataStr); } catch (e) { return; }
      handlers(evt);
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let match;
      while ((match = /\r?\n\r?\n/.exec(buffer)) !== null) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        handleBlock(block);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
  }

  async function sendMessage(text) {
    const message = (text || '').trim();
    if (!message || busy) return;

    addMessage({ role: 'user', content: message });
    suggestionsEl.classList.add('hidden');
    inputEl.value = '';
    autoResize();
    setBusy(true);
    const typing = showTyping();

    let botWrap = null;
    let fullText = '';
    let shownLength = 0;
    let streamEnded = false;
    let finalCategory = 'General';
    let revealTimer = null;

    const removeTyping = () => {
      if (typing && typing.parentNode) typing.remove();
    };

    const applyCategory = (cat) => {
      finalCategory = cat || finalCategory || 'General';
      if (!botWrap) return;
      botWrap.classList.toggle('emergency', finalCategory === 'Emergency');
      const tag = botWrap.querySelector('.category-tag');
      if (tag) {
        tag.className = 'category-tag ' + categoryClass(finalCategory);
        tag.textContent = finalCategory;
      }
    };

    const ensureBotBubble = (category) => {
      removeTyping();
      if (!botWrap) {
        botWrap = addMessage({ role: 'bot', content: '', category: category || finalCategory });
      }
      if (category) applyCategory(category);
      return botWrap;
    };

    // Advance shownLength to the end of `count` complete words (only past whitespace,
    // unless atEnd is true) so partial words/markdown tokens never flash mid-stream.
    const advanceWords = (count, atEnd) => {
      let idx = shownLength;
      for (let n = 0; n < count && idx < fullText.length; n++) {
        const rest = fullText.slice(idx);
        const m = rest.match(/^\s*\S+(?=\s|$)/);
        if (!m) break;
        if (!atEnd && idx + m[0].length >= fullText.length) break;
        idx += m[0].length;
      }
      if (atEnd && fullText.slice(idx).trim().length === 0) idx = fullText.length;
      shownLength = Math.min(idx, fullText.length);
    };

    const remainingWordCount = () => {
      const rem = fullText.slice(shownLength).trim();
      return rem ? rem.split(/\s+/).length : 0;
    };

    const stopReveal = () => {
      if (revealTimer) {
        clearInterval(revealTimer);
        revealTimer = null;
      }
    };

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
        body: JSON.stringify({ message: message, session_id: sessionId, stream: true })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        removeTyping();
        throw new Error(data.detail || ('Server returned ' + res.status));
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json') || !res.body) {
        const data = await res.json();
        removeTyping();
        persistSession(data.session_id);
        addMessage({ role: 'bot', content: data.reply, category: data.category || 'General' });
        return;
      }

      let streamErr = null;
      let gotDone = false;

      const startReveal = () => {
        if (revealTimer) return;
        revealTimer = setInterval(() => {
          const remaining = remainingWordCount();
          if (remaining === 0) {
            if (streamEnded) {
              advanceWords(0, true);
              setBubbleContent(botWrap, fullText, false);
              stopReveal();
            }
            return;
          }
          // Smooth word-by-word pace that automatically speeds up to clear bursts
          // within ~0.5s (or ~0.35s once the server has finished sending).
          const windowTicks = streamEnded ? 12 : 18;
          const wordsPerTick = Math.max(1, Math.ceil(remaining / windowTicks));
          const stickToBottom = isNearBottom();
          advanceWords(wordsPerTick, streamEnded);
          setBubbleContent(botWrap, fullText.slice(0, shownLength), !streamEnded || shownLength < fullText.length);
          if (stickToBottom) scrollToBottom();
        }, 28);
      };

      await readEventStream(res, (evt) => {
        if (evt.type === 'meta') {
          if (evt.session_id) persistSession(evt.session_id);
          ensureBotBubble(evt.category);
          setBubbleContent(botWrap, fullText.slice(0, shownLength), true);
          scrollToBottom();
          startReveal();
        } else if (evt.type === 'chunk') {
          ensureBotBubble(null);
          fullText += (evt.text || '');
          startReveal();
        } else if (evt.type === 'done') {
          gotDone = true;
          streamEnded = true;
          if (evt.reply) fullText = evt.reply;
          removeTyping();
          ensureBotBubble(evt.category);
          applyCategory(evt.category);
          persistSession(evt.session_id);
        } else if (evt.type === 'error') {
          streamErr = new Error(evt.detail || evt.message || 'Streaming error from server');
        }
      });

      streamEnded = true;
      if (!revealTimer && fullText) {
        shownLength = fullText.length;
        ensureBotBubble(finalCategory);
      }

      // Allow brief time for any remaining words in the reveal queue to finish smoothly.
      const drainStart = Date.now();
      while (shownLength < fullText.length && Date.now() - drainStart < 2500) {
        await new Promise(r => setTimeout(r, 40));
      }
      stopReveal();
      removeTyping();

      if (streamErr) throw streamErr;

      if (botWrap && fullText) {
        shownLength = fullText.length;
        setBubbleContent(botWrap, fullText, false);
        if (isNearBottom()) scrollToBottom();
      }

      if (!gotDone && botWrap) {
        // Stream closed without explicit done event; content already finalized above.
      }
      if (!botWrap || !fullText.trim()) {
        throw new Error('No response received from the server.');
      }
    } catch (err) {
      stopReveal();
      removeTyping();
      if (botWrap && fullText.trim()) {
        const partial = fullText.slice(0, Math.max(shownLength, 1));
        setBubbleContent(botWrap, partial + '\n\n_(Connection interrupted)_', false);
      } else {
        if (botWrap && botWrap.parentNode) botWrap.remove();
        showError(err.message || 'Unable to reach the server.');
      }
    } finally {
      setBusy(false);
    }
  }

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    sendMessage(inputEl.value);
  });

  inputEl.addEventListener('input', autoResize);
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputEl.value);
    }
  });

  suggestionsEl.addEventListener('click', function (e) {
    const btn = e.target.closest('.suggestion-chip');
    if (btn) sendMessage(btn.getAttribute('data-question'));
  });

  newChatBtn.addEventListener('click', function () {
    if (busy) return;
    messagesEl.innerHTML = '';
    suggestionsEl.classList.remove('hidden');
    newSessionId();
    addMessage({
      role: 'bot',
      category: 'General',
      content: 'Hujambo / Hello! I am **MalariaCare Assistant**. Ask me anything about malaria symptoms, causes, prevention, diagnosis, treatment, or high-risk groups (pregnant women and children under 5). I can respond in **English** or **Swahili**.'
    });
    inputEl.focus();
  });

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (res.ok && data.status === 'ok' && data.model_configured) {
        statusDot.className = 'status-dot ok';
        statusText.textContent = 'Online';
      } else {
        statusDot.className = 'status-dot error';
        statusText.textContent = data.model_configured ? 'Degraded' : 'API key missing';
      }
    } catch (e) {
      statusDot.className = 'status-dot error';
      statusText.textContent = 'Offline';
    }
  }

  updateSessionLabel();
  checkHealth();
})();
