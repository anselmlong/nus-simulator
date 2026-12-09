/**
 * Branching dialogue system + bottom-of-screen dialogue panel.
 *
 * Dialogue trees are plain data: a flat map of namespaced node ids
 * (e.g. `mei.root`) to nodes. Each node has 1-3 player choices; a choice
 * either jumps to another node (`next`) or ends the conversation, and may
 * carry a side effect (`start` a quest) that the game layer executes.
 */

export interface DialogueChoice {
  text: string;
  /** Node to jump to. Omit to end the conversation. */
  next?: string;
  /** Quest id to start when this choice is picked. */
  start?: string;
}

export interface DialogueNode {
  /** Override the speaker name for this node (defaults to the NPC). */
  speaker?: string;
  text: string;
  choices: DialogueChoice[];
}

export type DialogueTree = Record<string, DialogueNode>;

export interface DialogueSpeaker {
  name: string;
  role: string;
}

export interface DialogueCallbacks {
  /** A choice was picked; return value is ignored. Called before navigation. */
  onChoice(choice: DialogueChoice): void;
  /** Conversation ended (by choice, Esc, or Leave button). */
  onClose(viaGesture: boolean): void;
  /** Optional UI click sound hook. */
  onBlip?(): void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Dialogue panel UI + navigation over a DialogueTree.
 * Keyboard: 1/2/3 pick a choice, E/Space/Enter pick the only choice, Esc leaves.
 */
export class DialoguePanel {
  private readonly root: HTMLDivElement;
  private readonly nameEl: HTMLSpanElement;
  private readonly roleEl: HTMLSpanElement;
  private readonly textEl: HTMLParagraphElement;
  private readonly choicesEl: HTMLDivElement;
  private readonly tree: DialogueTree;
  private readonly cb: DialogueCallbacks;

  private speaker: DialogueSpeaker = { name: '', role: '' };
  private node: DialogueNode | null = null;
  private vars: Record<string, string> = {};
  private openedAt = 0;
  public isOpen = false;

  constructor(container: HTMLElement, tree: DialogueTree, cb: DialogueCallbacks) {
    this.tree = tree;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'dlg hidden';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-live', 'polite');
    this.root.innerHTML = `
      <div class="dlg-plate">
        <div class="dlg-head">
          <span class="dlg-name"></span>
          <span class="dlg-role"></span>
        </div>
        <div class="dlg-rule"></div>
        <p class="dlg-text"></p>
        <div class="dlg-choices"></div>
        <div class="dlg-foot">
          <button type="button" class="dlg-leave"><span class="kbd">Esc</span> Leave</button>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.nameEl = this.root.querySelector('.dlg-name') as HTMLSpanElement;
    this.roleEl = this.root.querySelector('.dlg-role') as HTMLSpanElement;
    this.textEl = this.root.querySelector('.dlg-text') as HTMLParagraphElement;
    this.choicesEl = this.root.querySelector('.dlg-choices') as HTMLDivElement;

    this.root.querySelector('.dlg-leave')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (this.justOpened()) return;
      this.close(true);
    });
    this.choicesEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
      if (!btn) return;
      e.preventDefault();
      // On touch, the tap that opened the panel can land on a choice: ignore it
      if (this.justOpened()) return;
      this.pick(Number(btn.dataset.choice));
    });
    // Keep taps on the panel from reaching the canvas / joystick underneath
    this.root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.isOpen) this.armed = true;
    });
    this.root.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  }

  public open(speaker: DialogueSpeaker, nodeId: string, vars: Record<string, string> = {}): boolean {
    const node = this.tree[nodeId];
    if (!node) {
      console.warn('[dialogue] missing node', nodeId);
      return false;
    }
    this.speaker = speaker;
    this.vars = vars;
    this.isOpen = true;
    this.armed = false;
    this.openedAt = performance.now();
    document.body.classList.add('dialogue-open');
    this.root.classList.remove('hidden');
    this.show(node);
    return true;
  }

  public close(viaGesture = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.node = null;
    this.root.classList.add('hidden');
    document.body.classList.remove('dialogue-open');
    this.cb.onClose(viaGesture);
  }

  /**
   * A click only counts if a pointerdown started on the panel after it opened.
   * On touch, the tap that opened the panel (via the Use button) would
   * otherwise land its click on whichever choice now sits under the finger.
   */
  private armed = false;
  private justOpened(): boolean {
    return !this.armed;
  }

  /** Returns true if the key was consumed. */
  public handleKey(e: KeyboardEvent): boolean {
    if (!this.isOpen || !this.node) return false;
    if (e.repeat) return true;
    // Ignore the same E press that opened the panel
    if (performance.now() - this.openedAt < 120) return true;
    const n = this.node.choices.length;
    if (e.code === 'Digit1' || e.code === 'Numpad1') this.pick(0);
    else if ((e.code === 'Digit2' || e.code === 'Numpad2') && n >= 2) this.pick(1);
    else if ((e.code === 'Digit3' || e.code === 'Numpad3') && n >= 3) this.pick(2);
    else if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && n === 1) this.pick(0);
    else if (e.code === 'Escape') this.close(false);
    return true;
  }

  private fmt(s: string): string {
    return s.replace(/\{(\w+)\}/g, (_, k: string) => this.vars[k] ?? '');
  }

  private show(node: DialogueNode): void {
    this.node = node;
    this.nameEl.textContent = node.speaker ?? this.speaker.name;
    this.roleEl.textContent = node.speaker ? '' : this.speaker.role;
    this.textEl.textContent = this.fmt(node.text);
    this.choicesEl.innerHTML = node.choices
      .map(
        (c, i) => `
        <button type="button" class="dlg-choice" data-choice="${i}">
          <span class="kbd">${i + 1}</span>
          <span class="dlg-choice-text">${escapeHtml(this.fmt(c.text))}</span>
          ${c.start ? '<span class="dlg-choice-tag">Quest</span>' : ''}
        </button>`
      )
      .join('');
    // Replay entrance animation (compositor-only)
    this.textEl.classList.remove('in');
    void this.textEl.offsetWidth;
    this.textEl.classList.add('in');
  }

  private pick(i: number): void {
    const node = this.node;
    if (!node) return;
    const choice = node.choices[i];
    if (!choice) return;
    this.cb.onBlip?.();
    this.cb.onChoice(choice);
    if (!this.isOpen) return; // effect may have closed us
    if (choice.next) {
      const nxt = this.tree[choice.next];
      if (nxt) {
        this.show(nxt);
        return;
      }
      console.warn('[dialogue] missing node', choice.next);
    }
    this.close(true);
  }
}
