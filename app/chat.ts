export interface ChatMessage {
  id?: string;
  name: string;
  text: string;
  isSelf?: boolean;
  system?: boolean;
  ts?: number;
}

export interface ChatSendResult {
  ok: boolean;
  reason?: string;
}

export interface ChatUIOptions {
  phone?: boolean;
  initialName?: string;
  onSend?: (text: string) => ChatSendResult | void;
  onNameChange?: (name: string) => string | void;
  onFocusChange?: (focused: boolean) => void;
}

interface StoredMessage extends ChatMessage {
  arrivedAt: number;
}

const STYLE_ID = 'nus-mp-chat-style';
const MAX_HISTORY = 60;
const IDLE_VISIBLE_MAX = 5;
const IDLE_TTL_MS = 13_000;
const CHAT_MAX_LEN = 160;
const NAME_MAX_LEN = 24;

const CHAT_CSS = /* css */ `
.nus-mp-online-wrap {
  position: fixed;
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.nus-mp-online-wrap.below-fps {
  top: calc(max(12px, env(safe-area-inset-top)) + 52px);
}

.nus-mp-online-wrap[hidden],
.nus-mp-chat-wrap[hidden] {
  display: none;
}

.nus-mp-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  max-width: min(230px, calc(100vw - 180px));
  padding: 0 14px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--ink, #f7ebd9);
  font: 500 14px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
  cursor: pointer;
}

.nus-mp-pill:hover {
  background: var(--surface-hover, #1b1828);
}

.nus-mp-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: var(--ink-muted, #bfb2a2);
}

.nus-mp-pill[data-connected='true'] .nus-mp-dot {
  background: #4ade80;
}

.nus-mp-pill-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nus-mp-name-pop {
  width: min(260px, calc(100vw - 24px));
  padding: 10px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--surface, #0e0c15);
  color: var(--ink, #f7ebd9);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nus-mp-name-pop[hidden] {
  display: none;
}

.nus-mp-name-label {
  font-size: 12px;
  color: var(--ink-muted, #bfb2a2);
}

.nus-mp-name-row {
  display: flex;
  gap: 6px;
}

.nus-mp-input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--ink, #f7ebd9);
  font: 500 14px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif;
  -webkit-user-select: text;
  user-select: text;
}

.nus-mp-input::placeholder {
  color: var(--ink-muted, #bfb2a2);
}

.nus-mp-input:focus {
  outline: 2px solid var(--accent, #ff6b35);
  outline-offset: -2px;
}

.nus-mp-btn-accent {
  min-width: 56px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 3px;
  background: var(--accent, #ff6b35);
  color: var(--bg, #0b0a10);
  font: 600 14px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
  cursor: pointer;
  flex: none;
}

.nus-mp-chat-wrap {
  position: fixed;
  left: max(12px, env(safe-area-inset-left));
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  max-width: min(340px, calc(100vw - 24px));
  pointer-events: none;
}

.nus-mp-chat-wrap.above-hint {
  bottom: calc(max(12px, env(safe-area-inset-bottom)) + 52px);
}

.nus-mp-feed {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: min(340px, calc(100vw - 24px));
  pointer-events: none;
  opacity: 1;
  transition: opacity 0.25s ease-out;
}

.nus-mp-feed.empty {
  display: none;
}

.nus-mp-chat-wrap.is-open .nus-mp-feed {
  pointer-events: auto;
  max-height: min(210px, 34vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 8px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--surface, #0e0c15);
}

.nus-mp-msg {
  width: fit-content;
  max-width: 100%;
  padding: 5px 9px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--ink, #f7ebd9);
  font: 500 13px/1.35 system-ui, -apple-system, 'Segoe UI', sans-serif;
  word-break: break-word;
  opacity: 1;
  transition: opacity 0.25s ease-out;
}

.nus-mp-msg.fading {
  opacity: 0;
}

.nus-mp-chat-wrap.is-open .nus-mp-msg {
  width: 100%;
  border: 0;
  padding: 3px 2px;
  background: transparent;
  opacity: 1;
}

.nus-mp-msg-name {
  color: var(--accent, #ff6b35);
  margin-right: 6px;
}

.nus-mp-msg.is-self .nus-mp-msg-name {
  color: var(--ink, #f7ebd9);
}

.nus-mp-msg.is-system {
  color: var(--ink-muted, #bfb2a2);
}

.nus-mp-error {
  margin: 0;
  padding: 6px 10px;
  border: 1px solid var(--accent, #ff6b35);
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--accent, #ff6b35);
  font: 500 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif;
  pointer-events: auto;
  max-width: 100%;
}

.nus-mp-error[hidden] {
  display: none;
}

.nus-mp-trigger {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--ink, #f7ebd9);
  font: 500 14px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
  cursor: pointer;
}

.nus-mp-trigger:hover {
  background: var(--surface-hover, #1b1828);
}

.nus-mp-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  color: var(--ink-muted, #bfb2a2);
  font-size: 12px;
}

.nus-mp-chat-wrap.is-open .nus-mp-trigger {
  display: none;
}

.nus-mp-form {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  width: min(340px, calc(100vw - 24px));
}

.nus-mp-form[hidden] {
  display: none;
}

.nus-mp-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 1px solid var(--border, rgba(247, 235, 217, 0.2));
  border-radius: 3px;
  background: var(--bg, #0b0a10);
  color: var(--ink-muted, #bfb2a2);
  cursor: pointer;
  flex: none;
}

.nus-mp-close-btn:hover {
  background: var(--surface-hover, #1b1828);
  color: var(--ink, #f7ebd9);
}

@media (max-width: 600px) {
  .nus-mp-chat-wrap {
    max-width: min(280px, calc(100vw - 24px));
  }
  .nus-mp-feed,
  .nus-mp-form {
    width: min(280px, calc(100vw - 24px));
  }
  .nus-mp-kbd,
  .nus-mp-trigger-text {
    display: none;
  }
  .nus-mp-trigger {
    padding: 0;
    justify-content: center;
  }
}
`;

function ensureStyleInjected(): HTMLStyleElement {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = CHAT_CSS;
    document.head.appendChild(el);
  }
  return el;
}

/**
 * Minimal multiplayer HUD:
 * - Top-right online pill (`● N online`, click to edit display name)
 * - Bottom-left fading recent chat feed + collapsible `/` chat input with inline moderation errors
 */
export interface NameChangeResult {
  ok: boolean;
  name: string;
  reason?: string;
}

export class ChatUI {
  onSend?: (text: string) => ChatSendResult | void;
  onNameChange?: (name: string) => string | NameChangeResult | void;
  onFocusChange?: (focused: boolean) => void;

  private onlineWrap: HTMLDivElement;
  private pillBtn: HTMLButtonElement;
  private pillLabel: HTMLSpanElement;
  private namePop: HTMLDivElement;
  private nameForm: HTMLFormElement;
  private nameInput: HTMLInputElement;

  private chatWrap: HTMLDivElement;
  private feedEl: HTMLDivElement;
  private errorEl: HTMLParagraphElement;
  private triggerBtn: HTMLButtonElement;
  private chatForm: HTMLFormElement;
  private chatInput: HTMLInputElement;

  private history: StoredMessage[] = [];
  private chatOpen = false;
  private nameOpen = false;
  private hidden = false;
  private currentName: string;
  private errorTimer = 0;
  private idleTickTimer = 0;
  private hintObserver: MutationObserver | null = null;
  private keydownHandler: (e: KeyboardEvent) => void;
  private outsideClickHandler: (e: PointerEvent) => void;

  constructor(opts: ChatUIOptions = {}) {
    ensureStyleInjected();
    this.onSend = opts.onSend;
    this.onNameChange = opts.onNameChange;
    this.onFocusChange = opts.onFocusChange;
    this.currentName = opts.initialName ?? 'Student';

    const hasFps = new URLSearchParams(location.search).has('fps');

    // --- Top-right online pill + display name popover ---
    this.onlineWrap = document.createElement('div');
    this.onlineWrap.className = `nus-mp-online-wrap${hasFps ? ' below-fps' : ''}`;
    this.onlineWrap.setAttribute('data-ui', '');

    this.pillBtn = document.createElement('button');
    this.pillBtn.type = 'button';
    this.pillBtn.className = 'nus-mp-pill';
    this.pillBtn.dataset.connected = 'false';
    this.pillBtn.title = 'Click to change display name';
    this.pillBtn.setAttribute('aria-expanded', 'false');

    const dot = document.createElement('span');
    dot.className = 'nus-mp-dot';
    dot.setAttribute('aria-hidden', 'true');

    this.pillLabel = document.createElement('span');
    this.pillLabel.className = 'nus-mp-pill-label';
    this.pillLabel.textContent = '1 online';

    this.pillBtn.append(dot, this.pillLabel);

    this.namePop = document.createElement('div');
    this.namePop.className = 'nus-mp-name-pop';
    this.namePop.hidden = true;

    const nameLabel = document.createElement('label');
    nameLabel.className = 'nus-mp-name-label';
    nameLabel.textContent = 'Display name';

    this.nameForm = document.createElement('form');
    this.nameForm.className = 'nus-mp-name-row';

    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.className = 'nus-mp-input';
    this.nameInput.maxLength = NAME_MAX_LEN;
    this.nameInput.value = this.currentName;
    this.nameInput.placeholder = 'Your name';
    this.nameInput.autocomplete = 'off';
    this.nameInput.spellcheck = false;
    this.nameInput.setAttribute('aria-label', 'Display name');

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'nus-mp-btn-accent';
    saveBtn.textContent = 'Save';

    this.nameForm.append(this.nameInput, saveBtn);
    this.namePop.append(nameLabel, this.nameForm);
    this.onlineWrap.append(this.pillBtn, this.namePop);

    // --- Bottom-left chat overlay ---
    this.chatWrap = document.createElement('div');
    this.chatWrap.className = 'nus-mp-chat-wrap';
    this.chatWrap.setAttribute('data-ui', '');

    this.feedEl = document.createElement('div');
    this.feedEl.className = 'nus-mp-feed empty';
    this.feedEl.setAttribute('role', 'log');
    this.feedEl.setAttribute('aria-live', 'polite');

    this.errorEl = document.createElement('p');
    this.errorEl.className = 'nus-mp-error';
    this.errorEl.setAttribute('role', 'alert');
    this.errorEl.hidden = true;

    this.triggerBtn = document.createElement('button');
    this.triggerBtn.type = 'button';
    this.triggerBtn.className = 'nus-mp-trigger';
    this.triggerBtn.setAttribute('aria-label', 'Open chat');
    this.triggerBtn.title = opts.phone ? 'Chat' : 'Press / to chat';
    this.triggerBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M2.5 3h11v8H6l-3.5 2.5V3z"/></svg>' +
      '<span class="nus-mp-trigger-text">Chat</span>' +
      (opts.phone ? '' : '<span class="nus-mp-kbd" aria-hidden="true">/</span>');

    this.chatForm = document.createElement('form');
    this.chatForm.className = 'nus-mp-form';
    this.chatForm.hidden = true;

    this.chatInput = document.createElement('input');
    this.chatInput.type = 'text';
    this.chatInput.className = 'nus-mp-input';
    this.chatInput.maxLength = CHAT_MAX_LEN;
    this.chatInput.placeholder = opts.phone ? 'Message campus…' : 'Message campus… (Enter)';
    this.chatInput.autocomplete = 'off';
    this.chatInput.setAttribute('aria-label', 'Campus chat message');

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'nus-mp-btn-accent';
    sendBtn.textContent = 'Send';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'nus-mp-close-btn';
    closeBtn.setAttribute('aria-label', 'Close chat');
    closeBtn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8"/></svg>';

    this.chatForm.append(this.chatInput, sendBtn, closeBtn);
    this.chatWrap.append(this.feedEl, this.errorEl, this.triggerBtn, this.chatForm);

    document.body.append(this.onlineWrap, this.chatWrap);

    // --- Event wiring ---
    this.pillBtn.addEventListener('click', () => {
      if (this.nameOpen) this.closeNamePop();
      else this.openNamePop();
    });

    this.nameForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = this.nameInput.value.trim();
      if (raw) {
        const applied = this.onNameChange?.(raw);
        if (applied && typeof applied === 'object') {
          if (!applied.ok) {
            this.nameInput.focus();
            this.nameInput.select();
            return;
          }
          this.currentName = applied.name;
        } else if (typeof applied === 'string' && applied) {
          this.currentName = applied;
        } else {
          this.currentName = raw.slice(0, NAME_MAX_LEN);
        }
        this.nameInput.value = this.currentName;
      }
      this.closeNamePop();
    });

    this.nameInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.nameInput.value = this.currentName;
        this.closeNamePop();
      }
    });

    this.triggerBtn.addEventListener('click', () => this.open());
    closeBtn.addEventListener('click', () => this.close());

    this.chatInput.addEventListener('input', () => {
      if (!this.errorEl.hidden) this.clearError();
    });

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });

    this.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInput.value.trim();
      if (!text) {
        this.close();
        return;
      }
      const res = this.onSend?.(text);
      if (res && !res.ok) {
        this.showError(res.reason || 'Message blocked by chat filter.');
        this.chatInput.focus();
        return;
      }
      this.clearError();
      this.chatInput.value = '';
      this.close();
    });

    this.keydownHandler = (e: KeyboardEvent) => {
      if (this.hidden) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (e.key === '/' && !inInput && !this.chatOpen) {
        e.preventDefault();
        this.open();
      }
    };
    window.addEventListener('keydown', this.keydownHandler);

    this.outsideClickHandler = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (this.nameOpen && !this.onlineWrap.contains(target)) {
        this.closeNamePop();
      }
      if (this.chatOpen && !this.chatWrap.contains(target)) {
        this.close();
      }
    };
    window.addEventListener('pointerdown', this.outsideClickHandler);

    // Stay clear of the one-time bottom-left hint while it is visible.
    this.syncHintOffset();
    const hint = document.getElementById('hint');
    if (hint) {
      this.hintObserver = new MutationObserver(() => this.syncHintOffset());
      this.hintObserver.observe(hint, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }

    // Periodically fade idle messages cleanly when chat is closed.
    this.idleTickTimer = window.setInterval(() => {
      if (!this.chatOpen && this.history.length > 0) this.renderFeed();
    }, 1000);
  }

  isFocused(): boolean {
    return (
      this.chatOpen ||
      this.nameOpen ||
      document.activeElement === this.chatInput ||
      document.activeElement === this.nameInput
    );
  }

  open(): void {
    if (this.hidden) return;
    if (this.nameOpen) this.closeNamePop(false);
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    const wasFocused = this.isFocused();
    this.chatOpen = true;
    this.chatWrap.classList.add('is-open');
    this.chatForm.hidden = false;
    this.renderFeed();
    this.chatInput.focus();
    if (!wasFocused) this.onFocusChange?.(true);
  }

  close(): void {
    const wasFocused = this.isFocused();
    this.chatOpen = false;
    this.chatWrap.classList.remove('is-open');
    this.chatForm.hidden = true;
    this.chatInput.blur();
    this.triggerBtn.blur();
    this.renderFeed();
    if (wasFocused && !this.isFocused()) this.onFocusChange?.(false);
  }

  /** Close any open chat input or display-name popover; returns true if anything was open. */
  closeAll(): boolean {
    const wasOpen = this.chatOpen || this.nameOpen;
    if (this.chatOpen) this.close();
    if (this.nameOpen) this.closeNamePop();
    return wasOpen;
  }

  pushMessage(msg: ChatMessage): void {
    this.history.push({ ...msg, arrivedAt: performance.now() });
    if (this.history.length > MAX_HISTORY) {
      this.history.splice(0, this.history.length - MAX_HISTORY);
    }
    this.renderFeed();
  }

  showError(text: string): void {
    this.errorEl.textContent = text;
    this.errorEl.hidden = false;
    if (this.errorTimer) window.clearTimeout(this.errorTimer);
    this.errorTimer = window.setTimeout(() => {
      this.clearError();
    }, 3800);
  }

  setOnlineCount(n: number, connected: boolean): void {
    const count = Math.max(1, Math.round(Number.isFinite(n) ? n : 1));
    this.pillBtn.dataset.connected = String(connected);
    this.pillLabel.textContent = connected ? `${count} online` : 'Offline';
  }

  setName(name: string): void {
    this.currentName = name;
    if (!this.nameOpen) this.nameInput.value = name;
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      if (this.chatOpen) this.close();
      if (this.nameOpen) this.closeNamePop();
    }
    this.onlineWrap.hidden = hidden;
    this.chatWrap.hidden = hidden;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keydownHandler);
    window.removeEventListener('pointerdown', this.outsideClickHandler);
    this.hintObserver?.disconnect();
    this.hintObserver = null;
    if (this.errorTimer) window.clearTimeout(this.errorTimer);
    if (this.idleTickTimer) window.clearInterval(this.idleTickTimer);
    this.onlineWrap.remove();
    this.chatWrap.remove();
  }

  private openNamePop() {
    if (this.hidden) return;
    if (this.chatOpen) this.close();
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    const wasFocused = this.isFocused();
    this.nameOpen = true;
    this.nameInput.value = this.currentName;
    this.namePop.hidden = false;
    this.pillBtn.setAttribute('aria-expanded', 'true');
    this.nameInput.focus();
    this.nameInput.select();
    if (!wasFocused) this.onFocusChange?.(true);
  }

  private closeNamePop(emitFocus = true) {
    const wasFocused = this.isFocused();
    this.nameOpen = false;
    this.namePop.hidden = true;
    this.pillBtn.setAttribute('aria-expanded', 'false');
    this.nameInput.blur();
    this.pillBtn.blur();
    if (emitFocus && wasFocused && !this.isFocused()) {
      this.onFocusChange?.(false);
    }
  }

  private clearError() {
    if (this.errorTimer) {
      window.clearTimeout(this.errorTimer);
      this.errorTimer = 0;
    }
    this.errorEl.hidden = true;
    this.errorEl.textContent = '';
  }

  private syncHintOffset() {
    const hint = document.getElementById('hint');
    const hintVisible = !!hint && !hint.hidden && !hint.classList.contains('gone');
    this.chatWrap.classList.toggle('above-hint', hintVisible);
  }

  private renderFeed() {
    const now = performance.now();
    const visible = this.chatOpen
      ? this.history
      : this.history.filter((m) => now - m.arrivedAt < IDLE_TTL_MS).slice(-IDLE_VISIBLE_MAX);

    this.feedEl.replaceChildren();
    if (visible.length === 0) {
      this.feedEl.classList.add('empty');
      return;
    }
    this.feedEl.classList.remove('empty');

    for (const m of visible) {
      const row = document.createElement('div');
      row.className = 'nus-mp-msg';
      if (m.isSelf) row.classList.add('is-self');
      if (m.system) row.classList.add('is-system');
      if (!this.chatOpen && now - m.arrivedAt > IDLE_TTL_MS - 350) {
        row.classList.add('fading');
      }
      if (!m.system) {
        const who = document.createElement('span');
        who.className = 'nus-mp-msg-name';
        who.textContent = `${m.name}:`;
        row.appendChild(who);
      }
      row.appendChild(document.createTextNode(m.text));
      this.feedEl.appendChild(row);
    }

    if (this.chatOpen) {
      this.feedEl.scrollTop = this.feedEl.scrollHeight;
    }
  }
}
