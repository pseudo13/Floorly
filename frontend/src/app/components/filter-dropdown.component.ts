import { Component, input, output } from '@angular/core';

/** Filter dropdown — fully dark-themed, replaces native <select>. */
@Component({
  selector: 'app-filter-dropdown',
  standalone: true,
  imports: [],
  template: `
    <div class="filter-select-wrapper" (click)="toggle()" [class.open]="open()">
      <div class="filter-select-display">
        <span class="filter-select-label">{{ selected() || placeholder() }}</span>
        <svg class="filter-select-arrow" viewBox="0 0 12 8" fill="none">
          <path d="M1 1l5 5 5-5" stroke="#8b949e" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </div>

      @if (open()) {
        <div class="filter-select-menu" (click)="$event.stopPropagation()">
          <!-- Placeholder option -->
          <div
            class="filter-option"
            [class.selected]="!selected()"
            (click)="select('')"
          >
            <span class="filter-option-icon">&#x1F4CB;</span>
            <span class="filter-option-text">{{ placeholder() }}</span>
          </div>

          @for (opt of options(); track opt.value) {
            <div
              class="filter-option"
              [class.selected]="selected() === opt.value"
              (click)="select(opt.value)"
            >
              <span class="filter-option-icon">{{ getOptionIcon(opt.value) }}</span>
              <span class="filter-option-text">{{ opt.label }}</span>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .filter-select-wrapper {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    .filter-select-display {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 12px;
      padding: 10px 36px 10px 14px;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .filter-select-display:hover {
      border-color: #484f58;
    }

    .filter-select-wrapper.open .filter-select-display {
      border-color: #58a6ff;
      box-shadow: 0 0 0 3px rgba(88, 166, 255, 0.15);
    }

    .filter-select-label {
      flex: 1;
      font-size: 14px;
      color: #c9d1d9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .filter-select-arrow {
      flex-shrink: 0;
      width: 12px;
      height: 8px;
      transition: transform 0.2s ease;
    }

    .filter-select-wrapper.open .filter-select-arrow {
      transform: rotate(180deg);
    }

    /* Dark-themed menu — fully controllable */
    .filter-select-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 12px;
      max-height: 240px;
      overflow-y: auto;
      z-index: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      animation: filterSlide 0.15s ease-out;
    }

    @keyframes filterSlide {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .filter-select-menu::-webkit-scrollbar {
      width: 6px;
    }
    .filter-select-menu::-webkit-scrollbar-track {
      background: transparent;
    }
    .filter-select-menu::-webkit-scrollbar-thumb {
      background: #30363d;
      border-radius: 3px;
    }

    .filter-option {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      cursor: pointer;
      color: #c9d1d9;
      font-size: 14px;
      transition: background 0.1s ease;
    }

    .filter-option:hover {
      background: rgba(88, 166, 255, 0.08);
    }

    .filter-option.selected {
      color: #58a6ff;
      font-weight: 600;
      background: rgba(88, 166, 255, 0.04);
    }

    .filter-option-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      flex-shrink: 0;
    }

    .filter-option-text {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `],
})
export class FilterDropdownComponent {
  readonly options = input.required<{ value: string; label: string }[]>();
  readonly selected = input('');
  readonly placeholder = input('');
  readonly open = input(false);

  selectedChange = output<string>();

  toggle(): void {
    // Toggle logic handled by the parent binding — this is called on click
  }

  select(value: string): void {
    this.selectedChange.emit(value);
  }

  private readonly _catColors = [
    '#ffd93d', '#6bcb77', '#4d96ff', '#ff6b6b', '#a55eea', '#f08d9f',
    '#fd7e14', '#20c997', '#e83e8c', '#6f42c1',
  ];
  private readonly _catIcons = ['🏪', '🛒', '📦', '🍽️', '🥩', '🥖'];

  getOptionIcon(value: string): string {
    let hash = 0;
    for (const ch of value) hash = ((hash << 5) - hash) + ch.charCodeAt(0);
    return this._catIcons[Math.abs(hash) % this._catIcons.length];
  }
}
