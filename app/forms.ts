import './forms.css';
import type { AvatarForm } from './character.ts';

export type { AvatarForm };

export interface FormSwitcherDeps {
  canUse: () => boolean;
  onFormChange: (form: AvatarForm) => void;
  wake: () => void;
}

const FORMS: readonly AvatarForm[] = ['student', 'cat', 'chicken'];
const FORM_LABELS: Record<AvatarForm, string> = {
  student: 'Student',
  cat: 'Cat',
  chicken: 'Chicken',
};

const FORM_SVGS: Record<AvatarForm, string> = {
  student:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>',
  cat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V5l4 3h8l4-3v6a8 8 0 0 1-16 0z"/><circle cx="9.5" cy="13" r="0.8" fill="currentColor"/><circle cx="14.5" cy="13" r="0.8" fill="currentColor"/><path d="M11 16l1 1 1-1"/></svg>',
  chicken:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5c1-1.5 3-1.5 4 0 1.2-.8 2.5 0 2.5 1.5V9a6 6 0 1 1-8.5 5.5c0-2 1-3.5 2-4.5z"/><path d="M16 9l4 1.5-4 1.5"/><circle cx="12.5" cy="9.5" r="0.8" fill="currentColor"/></svg>',
};

function isTypingTarget(target: EventTarget | null): boolean {
  const check = (el: Element | null) =>
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLElement && el.isContentEditable);
  return check(target instanceof Element ? target : null) || check(document.activeElement);
}

/** Clean bottom morph switcher (Student / Cat / Chicken via X or tap). */
export class FormSwitcher {
  private deps: FormSwitcherDeps;
  private _form: AvatarForm = 'student';
  private hidden = false;
  private inputBlocked = false;

  private barEl: HTMLDivElement;
  private formBtn: HTMLButtonElement;
  private iconSpan: HTMLSpanElement;
  private labelSpan: HTMLSpanElement;
  private onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(deps: FormSwitcherDeps) {
    this.deps = deps;

    this.barEl = document.createElement('div');
    this.barEl.id = 'play-bar';
    this.barEl.dataset.ui = '';

    const group = document.createElement('div');
    group.className = 'play-group';

    this.formBtn = document.createElement('button');
    this.formBtn.id = 'form-btn';
    this.formBtn.type = 'button';
    this.formBtn.className = 'play-pill';
    this.formBtn.title = 'Switch form (X)';

    this.iconSpan = document.createElement('span');
    this.iconSpan.style.display = 'inline-flex';
    this.labelSpan = document.createElement('span');
    this.labelSpan.className = 'play-form-label';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'X';

    this.formBtn.append(this.iconSpan, this.labelSpan, kbd);
    this.formBtn.addEventListener('click', () => {
      this.formBtn.blur();
      if (!this.deps.canUse()) return;
      this.cycleForm();
    });

    group.append(this.formBtn);
    this.barEl.append(group);
    document.body.append(this.barEl);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.inputBlocked || this.hidden || isTypingTarget(e.target)) return;
      if (!this.deps.canUse()) return;
      if (e.code === 'KeyX') {
        e.preventDefault();
        this.cycleForm();
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
    this.syncUi();
  }

  get form(): AvatarForm {
    return this._form;
  }

  setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
  }

  setForm(form: AvatarForm): void {
    if (this._form === form) {
      this.syncUi();
      return;
    }
    this._form = form;
    this.syncUi();
    this.deps.onFormChange(form);
    this.deps.wake();
  }

  cycleForm(): void {
    const idx = FORMS.indexOf(this._form);
    this.setForm(FORMS[(idx + 1) % FORMS.length]);
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.syncUi();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.barEl.remove();
  }

  private syncUi(): void {
    this.barEl.hidden = this.hidden;
    this.iconSpan.innerHTML = FORM_SVGS[this._form];
    this.labelSpan.textContent = FORM_LABELS[this._form];
    this.formBtn.setAttribute('aria-label', `Form: ${FORM_LABELS[this._form]} (press X to switch)`);
    this.formBtn.classList.toggle('is-morphed', this._form !== 'student');
  }
}
