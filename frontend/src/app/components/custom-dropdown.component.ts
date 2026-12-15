import {
  Component,
  input,
  output,
  booleanAttribute,
  model,
  computed,
} from '@angular/core';

/** Lightweight dark-themed dropdown that replaces <select> — fully stylable. */
@Component({
  selector: 'app-custom-dropdown',
  standalone: true,
  imports: [],
  template: `
    <div class="custom-dropdown" [class.open]="open()" (click)="toggle()">
      <div class="dropdown-display">
        <span class="dropdown-label">{{ selectedLabel() || placeholder() }}</span>
        <svg class="dropdown-arrow" viewBox="0 0 12 8" fill="none">
          <path d="M1 1l5 5 5-5" stroke="#8b949e" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </div>
      @if (open()) {
        <div class="dropdown-menu" (click)="$event.stopPropagation()">
          <div
            class="dropdown-option placeholder-opt"
            [class.selected]="!selected()"
            (click)="select('')"
          >
            {{ placeholder() }}
          </div>
          @for (item of options(); track item.value) {
            <div
              class="dropdown-option"
              [class.selected]="selected() === item.value"
              (click)="select(item.value)"
            >
              <span class="option-icon" [style.background-color]="getOptionColor(item.value)">
                {{ getOptionIcon(item.value) }}
              </span>
              <span class="option-text">{{ item.label }}</span>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .custom-dropdown {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    .dropdown-display {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 10px;
      padding: 8px 10px 8px ;
      cursor: pointer;
      transition: all 0.15s ease;
      position: relative;
      min-width: 160px;
    }

    .dropdown-display:hover {
      border-color: #484f58;
    }

    .dropdown-display:focus-within,
    .custom-dropdown.open .dropdown-display {
      border-color: #58a6ff;
      box-shadow: 0 0 0 3px rgba(88, 166, 255, 0.15);
    }

    .dropdown-label {
      flex: 1;
      font-size: 14px;
      color: #c9d1d9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .placeholder-opt.dropdown-display ~ .dropdown-label,
    .dropdown-label:empty {
      color: #6e7681;
    }

    .dropdown-arrow {
      flex-shrink: 0;
      width: 12px;
      height: 8px;
      transition: transform 0.2s ease;
    }

    .custom-dropdown.open .dropdown-arrow {
      transform: rotate(180deg);
    }

    /* Menu */
    .dropdown-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 12px;
      max-height: 220px;
      overflow-y: auto;
      z-index: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      animation: slideUp 0.15s ease-out;
    }

    @keyframes slideUp {
      from { opacity: 0; transform: translateY(-4px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .dropdown-option {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      cursor: pointer;
      color: #c9d1d9;
      font-size: 14px;
      transition: background 0.1s ease;
    }

    .dropdown-option:hover {
      background: rgba(88, 166, 255, 0.08);
    }

    .dropdown-option.selected {
      color: #58a6ff;
      font-weight: 600;
    }

    .option-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      flex-shrink: 0;
    }

    .option-text {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Close when clicking outside */
    .custom-dropdown:has(~ *:focus) .dropdown-display,
    .custom-dropdown.active .dropdown-display {
      border-color: #58a6ff;
      box-shadow: 0 0 0 3px rgba(88, 166, 255, 0.15);
    }
  `],
})
export class CustomDropdownComponent {
  /** Open/closed state */
  open = model(false);

  /** Currently selected value */
  selected = input('');


  /** Placeholder when nothing is selected */
  placeholder = input('');

  /** Emitted when user picks an option */
  selectedChange = output<string>();

  /** Options rendered via ngFor by the parent template */
  options = input.required<{ value: string; label: string }[]>();
  selectedLabel = computed(() => this.options().find(o => o.value == this.selected())?.label);

  toggle(): void {
    this.open.update((v) => !v);
    if (!this.open()) {
      this.selectedChange.emit(this.selected());
    }
  }

  select(value: string): void {
    this.selectedChange.emit(value);
    this.open.set(false);
  }

  /** Color for category icon badges */
  private readonly _catColors = [
    '#ffd93d', '#6bcb77', '#4d96ff', '#ff6b6b', '#a55eea', '#f08d9f',
    '#fd7e14', '#20c997', '#e83e8c', '#6f42c1',
  ];

  private readonly _catIcons = ['🏪', '🛒', '📦', '🍽️', '🥩', '🥖'];

  getOptionColor(value: string): string {
    // Hash the value to pick a consistent color
    let hash = 0;
    for (const ch of value) hash = ((hash << 5) - hash) + ch.charCodeAt(0);
    return this._catColors[Math.abs(hash) % this._catColors.length];
  }

  getOptionIcon(value: string): string {
    let hash = 0;
    for (const ch of value) hash = ((hash << 5) - hash) + ch.charCodeAt(0);
    return this._catIcons[Math.abs(hash) % this._catIcons.length];
  }
}
