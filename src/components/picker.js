function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CHEVRON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;opacity:0.65;"><polyline points="6 9 12 15 18 9"/></svg>`;
const SEARCH_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;opacity:0.65;"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" style="flex-shrink:0;color:var(--accent-emerald);"><polyline points="20 6 9 17 4 12"/></svg>`;

/**
 * Apple-style Spotlight Search Combobox (scales smoothly to 500+ players/coaches/clubs).
 *
 * items: [{ id, title, subtitle, badge, initials, dotClass, searchText }]
 */
export function renderSearchPicker({
  pickerId,
  items,
  selectedId,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  pickerState,
  accentColor = null,
}) {
  const isOpen = pickerState.openId === pickerId;
  const query = isOpen ? (pickerState.query || '') : '';
  const q = query.trim().toLowerCase();

  const selected = items.find((i) => i.id === selectedId) || null;
  const filtered = q
    ? items.filter((i) => (i.searchText || `${i.title} ${i.subtitle || ''} ${i.badge || ''}`).toLowerCase().includes(q))
    : items;

  const activeIdx = Math.min(pickerState.highlightIndex || 0, Math.max(0, filtered.length - 1));

  return `
    <div class="apple-picker ${isOpen ? 'open' : ''}" data-picker-root="${esc(pickerId)}">
      <button
        type="button"
        class="apple-picker-trigger"
        data-action="picker-toggle"
        data-picker="${esc(pickerId)}"
        style="${accentColor ? `border-color:${isOpen ? accentColor : ''}` : ''}"
      >
        <span class="apple-picker-value">
          ${
            selected
              ? `
            ${selected.dotClass ? `<span class="status-dot ${esc(selected.dotClass)}"></span>` : ''}
            ${selected.initials ? `<span class="picker-mini-avatar">${esc(selected.initials)}</span>` : ''}
            <span class="picker-text-group">
              <span class="picker-title">${esc(selected.title)}</span>
              ${selected.subtitle ? `<span class="picker-sub">${esc(selected.subtitle)}</span>` : ''}
            </span>
          `
              : `<span class="picker-placeholder">${esc(placeholder)}</span>`
          }
        </span>
        <span style="display:flex;align-items:center;gap:6px;">
          ${selected?.badge ? `<span class="picker-badge">${esc(selected.badge)}</span>` : ''}
          ${CHEVRON_SVG}
        </span>
      </button>

      ${
        isOpen
          ? `
        <div class="apple-picker-popover">
          <div class="apple-picker-search">
            ${SEARCH_SVG}
            <input
              type="text"
              id="picker-search-${esc(pickerId)}"
              class="apple-picker-input"
              value="${esc(query)}"
              placeholder="${esc(searchPlaceholder)}"
              data-picker-input="${esc(pickerId)}"
              autocomplete="off"
            />
            ${query ? `<button type="button" class="picker-clear" data-action="picker-clear-query" data-picker="${esc(pickerId)}">✕</button>` : `<span class="kbd">ESC</span>`}
          </div>

          <div class="apple-picker-list">
            ${
              filtered.length
                ? filtered
                    .slice(0, 60)
                    .map((item, idx) => {
                      const isSel = item.id === selectedId;
                      const isHi = idx === activeIdx;
                      return `
                    <button
                      type="button"
                      class="apple-picker-option ${isSel ? 'selected' : ''} ${isHi ? 'highlighted' : ''}"
                      data-action="picker-select"
                      data-picker="${esc(pickerId)}"
                      data-id="${esc(item.id)}"
                    >
                      <span class="apple-picker-value">
                        ${item.dotClass ? `<span class="status-dot ${esc(item.dotClass)}"></span>` : ''}
                        ${item.initials ? `<span class="picker-mini-avatar">${esc(item.initials)}</span>` : ''}
                        <span class="picker-text-group">
                          <span class="picker-title">${esc(item.title)}</span>
                          ${item.subtitle ? `<span class="picker-sub">${esc(item.subtitle)}</span>` : ''}
                        </span>
                      </span>
                      <span style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                        ${item.badge ? `<span class="picker-badge">${esc(item.badge)}</span>` : ''}
                        ${isSel ? CHECK_SVG : ''}
                      </span>
                    </button>
                  `;
                    })
                    .join('')
                : `<div class="apple-picker-empty">${esc(emptyLabel)}</div>`
            }
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;
}
