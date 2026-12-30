import { sfx } from './audio.ts';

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

const MAX_HISTORY = 60;
const IDLE_VISIBLE_MAX = 5;
const IDLE_TTL_MS = 13_000;
const CHAT_MAX_LEN = 160;
const NAME_MAX_LEN = 24;

/**
 * Minimal multiplayer HUD:
 * - A chat button in the dock, with the number online when there is company
 * - A panel with who is online, your name, the messages and the input. Closed, new messages show for a few seconds.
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

  private head: HTMLElement;
  private triggerCount: HTMLSpanElement;
  private pillBtn: HTMLButtonElement;
  private pillLabel: HTMLSpanElement;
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
  private keydownHandler: (e: KeyboardEvent) => void;
  private outsideClickHandler: (e: PointerEvent) => void;

  constructor(opts: ChatUIOptions = {}) {
    this.onSend = opts.onSend;
    this.onNameChange = opts.onNameChange;
    this.onFocusChange = opts.onFocusChange;
    this.currentName = opts.initialName ?? 'Student';

    this.head = document.createElement('header');
    this.head.className = 'chat-head';
    this.pillLabel = document.createElement('span');
    this.pillLabel.textContent = 'Offline';
    this.pillBtn = document.createElement('button');
    this.pillBtn.type = 'button';
    this.pillBtn.className = 'chat-name';
    this.pillBtn.title = 'Change your name';
    this.pillBtn.textContent = this.currentName;

    this.nameForm = document.createElement('form');
    this.nameForm.className = 'chat-row';

    this.nameForm.hidden = true;

    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.className = 'chat-input';
    this.nameInput.maxLength = NAME_MAX_LEN;
    this.nameInput.value = this.currentName;
    this.nameInput.placeholder = 'Your name';
    this.nameInput.autocomplete = 'off';
    this.nameInput.spellcheck = false;
    this.nameInput.setAttribute('aria-label', 'Display name');

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'primary';
    saveBtn.textContent = 'Save';

    this.nameForm.append(this.nameInput, saveBtn);

    this.chatWrap = document.createElement('div');
    this.chatWrap.id = 'chat';
    this.chatWrap.setAttribute('data-ui', '');

    this.feedEl = document.createElement('div');
    this.feedEl.className = 'chat-feed empty';
    this.feedEl.setAttribute('role', 'log');
    this.feedEl.setAttribute('aria-live', 'polite');

    this.errorEl = document.createElement('p');
    this.errorEl.className = 'chat-error';
    this.errorEl.setAttribute('role', 'alert');
    this.errorEl.hidden = true;

    this.triggerBtn = document.createElement('button');
    this.triggerBtn.type = 'button';
    this.triggerBtn.id = 'chat-btn';
    this.triggerBtn.dataset.label = 'Chat';
    this.triggerBtn.setAttribute('aria-label', 'Open chat');
    this.triggerBtn.title = opts.phone ? 'Chat' : 'Press / to chat';
    this.triggerBtn.innerHTML =
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg>';
    this.triggerCount = document.createElement('span');
    this.triggerBtn.append(this.triggerCount);

    this.chatForm = document.createElement('form');
    this.chatForm.className = 'chat-row';
    this.chatForm.hidden = true;

    this.chatInput = document.createElement('input');
    this.chatInput.type = 'text';
    this.chatInput.className = 'chat-input';
    this.chatInput.maxLength = CHAT_MAX_LEN;
    this.chatInput.placeholder = opts.phone ? 'Message campus…' : 'Message campus… (Enter)';
    this.chatInput.autocomplete = 'off';
    this.chatInput.setAttribute('aria-label', 'Campus chat message');

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'primary';
    sendBtn.textContent = 'Send';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'chat-close';
    closeBtn.setAttribute('aria-label', 'Close chat');
    closeBtn.innerHTML =
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

    this.chatForm.append(this.chatInput, sendBtn);
    this.head.append(this.pillLabel, this.pillBtn, closeBtn);
    this.head.hidden = true;
    this.chatWrap.append(this.head, this.nameForm, this.feedEl, this.errorEl, this.chatForm);

    document.querySelector('#toy-bar')!.prepend(this.triggerBtn);
    document.body.append(this.chatWrap);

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

    this.triggerBtn.addEventListener('click', () => (this.chatOpen ? this.close() : this.open()));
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
      if (this.chatOpen && !this.chatWrap.contains(target) && !this.triggerBtn.contains(target)) this.close();
    };
    window.addEventListener('pointerdown', this.outsideClickHandler);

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
    this.chatForm.hidden = this.head.hidden = false;
    this.triggerBtn.setAttribute('aria-expanded', 'true');
    this.renderFeed();
    this.chatInput.focus();
    if (!wasFocused) this.onFocusChange?.(true);
  }

  close(): void {
    const wasFocused = this.isFocused();
    if (this.nameOpen) this.closeNamePop(false);
    this.chatOpen = false;
    this.triggerBtn.setAttribute('aria-expanded', 'false');
    this.chatWrap.classList.remove('is-open');
    this.chatForm.hidden = this.head.hidden = true;
    this.chatInput.blur();
    this.triggerBtn.blur();
    this.renderFeed();
    if (wasFocused && !this.isFocused()) this.onFocusChange?.(false);
  }

  /** Close any open chat input or display-name popover; returns true if anything was open. */
  closeAll(): boolean {
    const wasOpen = this.chatOpen || this.nameOpen;
    this.close();
    return wasOpen;
  }

  pushMessage(msg: ChatMessage): void {
    this.history.push({ ...msg, arrivedAt: performance.now() });
    sfx.playChatPop(!!msg.isSelf);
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
    this.pillLabel.textContent = connected ? `${count} online` : 'Offline';
    // Only company is worth a number on the button.
    this.triggerCount.textContent = connected && count > 1 ? String(count) : '';
    this.triggerBtn.setAttribute('aria-label', connected ? `Chat, ${count} online` : 'Chat');
  }

  setName(name: string): void {
    this.currentName = name;
    this.pillBtn.textContent = name;
    if (!this.nameOpen) this.nameInput.value = name;
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      if (this.chatOpen) this.close();
    }
    this.triggerBtn.hidden = hidden;
    this.chatWrap.hidden = hidden;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keydownHandler);
    window.removeEventListener('pointerdown', this.outsideClickHandler);
    if (this.errorTimer) window.clearTimeout(this.errorTimer);
    if (this.idleTickTimer) window.clearInterval(this.idleTickTimer);
    this.triggerBtn.remove();
    this.chatWrap.remove();
  }

  private openNamePop() {
    this.nameOpen = true;
    this.nameInput.value = this.currentName;
    this.nameForm.hidden = false;
    this.nameInput.focus();
    this.nameInput.select();
  }

  private closeNamePop(refocus = true) {
    this.nameOpen = false;
    this.nameForm.hidden = true;
    this.pillBtn.textContent = this.currentName;
    if (refocus) this.chatInput.focus();
  }

  private clearError() {
    if (this.errorTimer) {
      window.clearTimeout(this.errorTimer);
      this.errorTimer = 0;
    }
    this.errorEl.hidden = true;
    this.errorEl.textContent = '';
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
      row.className = 'chat-msg';
      if (m.isSelf) row.classList.add('is-self');
      if (m.system) row.classList.add('is-system');
      if (!this.chatOpen && now - m.arrivedAt > IDLE_TTL_MS - 350) {
        row.classList.add('fading');
      }
      if (!m.system) {
        const who = document.createElement('span');
        who.className = 'chat-who';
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
