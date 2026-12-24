import React, { useMemo, useState } from 'react';
import {
  SAVED_CATEGORY_LABELS,
  type SavedCategory,
  useSavedItemsStore,
} from '../../features/feedback-spike/useSavedItemsStore';
import { Icon } from '../../shared/ui/Icon';

interface SavedArchivePanelProps {
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onSelectPrompt: (prompt: string) => void;
}

const FILTER_TABS: Array<SavedCategory | 'all'> = [
  'all',
  'shortcut',
  'chat',
  'notice',
  'timetable',
];

const EDITABLE_CATEGORIES: SavedCategory[] = [
  'shortcut',
  'chat',
  'notice',
  'timetable',
];

export const SavedArchivePanel: React.FC<SavedArchivePanelProps> = ({
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onSelectPrompt,
}) => {
  const items = useSavedItemsStore((s) => s.items);
  const saveItem = useSavedItemsStore((s) => s.saveItem);
  const removeItem = useSavedItemsStore((s) => s.removeItem);
  const updateCategory = useSavedItemsStore((s) => s.updateCategory);

  const [activeTab, setActiveTab] = useState<SavedCategory | 'all'>('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftCategory, setDraftCategory] = useState<SavedCategory>('shortcut');

  const filteredItems = useMemo(
    () =>
      activeTab === 'all'
        ? items
        : items.filter((it) => it.category === activeTab),
    [activeTab, items]
  );

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;
    saveItem({
      category: draftCategory,
      title,
      summary: draftSummary.trim() || '직접 추가한 저장 항목',
      prompt: title,
    });
    setDraftTitle('');
    setDraftSummary('');
    setIsAddOpen(false);
  };

  return (
    <aside className="artifact" aria-label="내 저장함 및 카테고리 분류">
      <header className="flex min-h-[60px] shrink-0 items-center justify-between gap-3 border-b border-line bg-paper px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {onToggleChatCollapsed && (
            <button
              type="button"
              onClick={onToggleChatCollapsed}
              aria-pressed={isChatCollapsed}
              aria-label={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              title={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              className={`hidden h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border-0 text-xs font-semibold transition-colors min-[761px]:inline-flex ${
                isChatCollapsed
                  ? 'bg-orange-soft px-2.5 text-orange hover:bg-[#ffe6d6]'
                  : 'w-8 bg-sidebar text-[#555] hover:bg-[#f0f0ee] hover:text-ink'
              }`}
            >
              <Icon name="panelLeft" size={16} />
              {isChatCollapsed && <span>대화 열기</span>}
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 truncate text-base font-bold tracking-[-0.4px] text-ink">
                저장함
              </h2>
              <span className="rounded-full bg-sidebar px-2 py-0.5 text-[10px] font-semibold text-muted">
                시안 · 로컬 저장
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border-0 px-2.5 text-xs font-semibold transition-colors ${
              isAddOpen
                ? 'bg-orange-soft text-orange'
                : 'bg-sidebar text-[#444] hover:bg-[#f0f0ee] hover:text-ink'
            }`}
          >
            <Icon name="plus" size={14} />
            <span>직접 추가</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="저장함 닫기"
            className="grid h-8 w-8 place-items-center rounded-full border-0 bg-transparent text-[#555] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-paper px-5 py-3">
        {FILTER_TABS.map((tab) => {
          const count =
            tab === 'all'
              ? items.length
              : items.filter((it) => it.category === tab).length;
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-orange-soft text-orange'
                  : 'bg-sidebar text-[#555] hover:bg-[#f0f0ee] hover:text-ink'
              }`}
            >
              <span>{SAVED_CATEGORY_LABELS[tab]}</span>
              <span className="font-display text-[11px] opacity-75">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isAddOpen && (
        <form
          onSubmit={handleAddSubmit}
          className="flex shrink-0 flex-col gap-2.5 border-b border-line bg-sidebar px-5 py-3.5"
        >
          <div className="flex flex-wrap gap-1.5">
            {EDITABLE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDraftCategory(cat)}
                className={`rounded-md border-0 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  draftCategory === cat
                    ? 'bg-ink text-paper'
                    : 'bg-paper text-[#555] hover:bg-[#f0f0ee]'
                }`}
              >
                {SAVED_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
          <input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="저장할 제목 (예: 학림관 → 명진관 지름길)"
            className="h-9 rounded-lg border-0 bg-paper px-3 text-xs text-ink outline-none placeholder:text-[#999]"
          />
          <input
            value={draftSummary}
            onChange={(e) => setDraftSummary(e.target.value)}
            placeholder="메모 (선택)"
            className="h-9 rounded-lg border-0 bg-paper px-3 text-xs text-ink outline-none placeholder:text-[#999]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="rounded-lg border-0 bg-paper px-3 py-1.5 text-xs font-medium text-[#555] hover:bg-[#f0f0ee]"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg border-0 bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper hover:bg-[#333]"
            >
              저장
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto bg-paper px-5 py-2">
        {filteredItems.length === 0 ? (
          <div className="py-14 text-center text-xs text-muted">
            <p className="m-0 font-medium text-[#555]">
              이 카테고리에 저장된 항목이 없어요.
            </p>
            <p className="mt-1.5 text-[11px]">
              채팅 답변이나 지도 경로에서 저장 버튼을 눌러 모아둘 수 있어요.
            </p>
          </div>
        ) : (
          <ul className="m-0 list-none p-0">
            {filteredItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 border-b border-line py-3.5 last:border-b-0"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <select
                        aria-label="카테고리 변경"
                        value={item.category}
                        onChange={(e) =>
                          updateCategory(
                            item.id,
                            e.target.value as SavedCategory
                          )
                        }
                        className="rounded-md border-0 bg-orange-soft px-2 py-0.5 text-[11px] font-semibold text-orange outline-none"
                      >
                        {EDITABLE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {SAVED_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      <span className="font-display text-[11px] text-muted">
                        {item.createdAt}
                      </span>
                    </div>
                    <strong className="block text-[13px] font-semibold text-ink">
                      {item.title}
                    </strong>
                    <p className="mt-1 mb-0 text-xs leading-relaxed text-[#555]">
                      {item.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="저장 항목 삭제"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-0 bg-transparent text-[#888] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>

                {item.prompt && (
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(item.prompt!)}
                      className="inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                    >
                      <span>채팅에서 다시 보기</span>
                      <Icon name="arrow" size={13} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
};
