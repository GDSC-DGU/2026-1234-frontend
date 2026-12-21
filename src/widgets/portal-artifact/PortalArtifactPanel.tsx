import React from 'react';
import { isTimetableNextCourseCardUi } from '../../features/chat-assistant/navigationCards';
import { formatFloorLabel } from '../../shared/api/apiClient';
import {
  CafeteriaMenuCardUi,
  ChatCard,
  NoticeDetailCardUi,
  NoticeSearchCardUi,
} from '../../shared/types/portal';
import type { Course, Day, NextCourseResponse } from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';

export interface PortalNoticeItem {
  category: string;
  title: string;
  meta: string;
  followUpPrompt: string;
}

interface PortalArtifactPanelProps {
  items: PortalNoticeItem[];
  cards?: ChatCard[];
  title?: string;
  disabled?: boolean;
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onSelectPrompt: (prompt: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCafeteriaMenuCardUi(ui: unknown): ui is CafeteriaMenuCardUi {
  return isRecord(ui) && Array.isArray(ui.cafeterias);
}

function isNoticeSearchCardUi(ui: unknown): ui is NoticeSearchCardUi {
  return isRecord(ui) && Array.isArray(ui.items);
}

function isNoticeDetailCardUi(ui: unknown): ui is NoticeDetailCardUi {
  return isRecord(ui) && typeof ui.title === 'string';
}

const NOTICE_BOARD_LABELS: Record<string, string> = {
  general: '일반',
  academic: '학사',
  scholarship: '장학',
  admission: '입시',
  research: '학술',
  event: '불교행사',
  international: '국제교류',
  foreign_student: '유학생',
  safety: '안전',
};

const DAY_KO_LABELS: Record<Day, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

function getNoticeBoardLabel(board: string): string {
  return NOTICE_BOARD_LABELS[board] ?? board;
}

function formatStartsInMinutes(minutes: number): string {
  if (minutes <= 0) return '곧 시작';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}시간 ${mins}분 뒤 시작`;
  if (hours > 0) return `${hours}시간 뒤 시작`;
  return `${mins}분 뒤 시작`;
}

function formatCourseLocationText(course: Course): string {
  const parts = [course.buildingName, course.roomNumber].filter(Boolean);
  const base = parts.join(' ') || course.room || '강의실 미지정';
  if (course.floor !== null && course.floor !== undefined) {
    return `${base} (${formatFloorLabel(course.floor)})`;
  }
  return base;
}

function getNextCourseRouteErrorText(code: string): string {
  switch (code) {
    case 'SAME_PLACE':
      return '출발지와 다음 수업 강의실이 같은 건물이에요.';
    case 'NO_LOCATION':
      return '강의실 건물 정보가 연결되지 않아 경로를 계산할 수 없어요.';
    case 'FLOOR_ROUTE_UNAVAILABLE':
      return '해당 층의 실내 경로 데이터가 아직 준비되지 않았어요.';
    case 'NO_ROUTE':
      return '해당 구간 경로를 찾지 못했어요. 다른 출발지를 알려주시면 다시 찾아드릴게요.';
    default:
      return '경로를 계산할 수 없어요.';
  }
}

function toSafeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderCafeteriaCard(ui: CafeteriaMenuCardUi, idx: number) {
  const safeUrl = toSafeExternalUrl(ui.url);
  return (
    <section key={`cafeteria-${idx}`} className="portal-card">
      <div className="portal-card-head">
        <div>
          <span className="portal-badge">학식 메뉴</span>
          <h3>{ui.date || '오늘의 식단'}</h3>
        </div>
        {ui.stale && <span className="portal-stale-badge">이전 저장 식단</span>}
      </div>

      {ui.note && <p className="portal-card-note">{ui.note}</p>}

      <div className="portal-cafeteria-list">
        {(ui.cafeterias || []).map((cafeteria, cIdx) => (
          <div key={`${cafeteria.name}-${cIdx}`} className="portal-cafeteria-item">
            <div className="portal-cafeteria-title">
              <strong>{cafeteria.name}</strong>
              {cafeteria.closed && <span className="portal-closed-badge">휴무</span>}
            </div>
            {!cafeteria.closed &&
              Array.isArray(cafeteria.meals) &&
              cafeteria.meals.length > 0 && (
              <div className="portal-meal-list">
                {cafeteria.meals.map((m, mIdx) => (
                  <div key={`${m.meal}-${m.corner ?? ''}-${mIdx}`} className="portal-meal-row">
                    <div className="portal-meal-meta">
                      <b>{m.meal}</b>
                      {m.corner && <span>{m.corner}</span>}
                    </div>
                    <pre className="portal-meal-menu">{m.menu}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {safeUrl && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="portal-ext-link"
        >
          <span>생협 원문 식단표 보기</span>
          <Icon name="external" size={14} />
        </a>
      )}
    </section>
  );
}

function renderNoticeSearchCard(ui: NoticeSearchCardUi, idx: number) {
  const notices = ui.items || [];
  return (
    <section key={`notice-search-${idx}`} className="portal-card">
      <div className="portal-card-head">
        <div>
          <span className="portal-badge">학교 공지</span>
          <h3>검색 결과 ({notices.length}건)</h3>
        </div>
      </div>

      {notices.length === 0 ? (
        <p className="portal-card-note">조건에 맞는 공지가 없습니다.</p>
      ) : (
        <div className="portal-notice-items">
          {notices.map((notice) => {
            const safeNoticeUrl = toSafeExternalUrl(notice.url);
            const content = (
              <>
                <div className="portal-notice-meta">
                  <b>{getNoticeBoardLabel(notice.board)}</b>
                  {notice.pinned && <span className="portal-pin-badge">고정</span>}
                  <small>{notice.date}</small>
                  {notice.views !== undefined && <small>조회 {notice.views}</small>}
                </div>
                <strong>{notice.title}</strong>
              </>
            );
            if (!safeNoticeUrl) {
              return (
                <div
                  key={`${notice.board}-${notice.articleId}`}
                  className="portal-notice-link"
                >
                  {content}
                </div>
              );
            }
            return (
              <a
                key={`${notice.board}-${notice.articleId}`}
                href={safeNoticeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="portal-notice-link"
              >
                {content}
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}

function renderNoticeDetailCard(ui: NoticeDetailCardUi, idx: number) {
  const safeDetailUrl = toSafeExternalUrl(ui.url);
  return (
    <section key={`notice-detail-${idx}`} className="portal-card">
      <div className="portal-card-head">
        <div>
          <span className="portal-badge">공지 상세</span>
          <h3>{ui.title}</h3>
          {ui.date && <small className="portal-card-date">{ui.date}</small>}
        </div>
      </div>

      {Array.isArray(ui.attachments) && ui.attachments.length > 0 && (
        <div className="portal-attachments">
          <span className="portal-attachments-label">첨부파일</span>
          {ui.attachments.map((file, fIdx) => {
            const safeFileUrl = toSafeExternalUrl(file.url);
            if (!safeFileUrl) {
              return (
                <span
                  key={`${file.name}-${fIdx}`}
                  className="portal-attachment-link"
                >
                  <span>{file.name}</span>
                </span>
              );
            }
            return (
              <a
                key={`${file.name}-${fIdx}`}
                href={safeFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="portal-attachment-link"
              >
                <span>{file.name}</span>
                <Icon name="external" size={14} />
              </a>
            );
          })}
        </div>
      )}

      {safeDetailUrl && (
        <a
          href={safeDetailUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="portal-ext-link"
        >
          <span>학교 공지 원문 보기</span>
          <Icon name="external" size={14} />
        </a>
      )}
    </section>
  );
}

function renderTimetableNextCourseCard(ui: NextCourseResponse, idx: number) {
  const needsOrigin =
    Boolean(ui.next) && !ui.origin && !ui.route && !ui.routeError;

  return (
    <section key={`timetable-next-${idx}`} className="portal-card">
      <div className="portal-card-head">
        <div>
          <span className="portal-badge">다음 수업 안내</span>
          <h3>{ui.next ? ui.next.name : '예정된 다음 수업이 없어요'}</h3>
        </div>
        {ui.next &&
          typeof ui.startsInMinutes === 'number' &&
          Number.isFinite(ui.startsInMinutes) && (
            <span className="portal-pin-badge">
              {formatStartsInMinutes(ui.startsInMinutes)}
            </span>
          )}
      </div>

      {ui.message && <p className="portal-card-note">{ui.message}</p>}

      {(ui.current || ui.next) && (
        <div className="portal-meal-list">
          {ui.current && (
            <div className="portal-meal-row">
              <div className="portal-meal-meta">
                <b>진행 중 수업</b>
                <span>
                  {DAY_KO_LABELS[ui.current.day]} {ui.current.startTime}~
                  {ui.current.endTime}
                </span>
              </div>
              <p className="portal-meal-menu">
                {ui.current.name} · {formatCourseLocationText(ui.current)}
              </p>
            </div>
          )}

          {ui.next && (
            <div className="portal-meal-row">
              <div className="portal-meal-meta">
                <b>다음 수업</b>
                <span>
                  {DAY_KO_LABELS[ui.next.day]} {ui.next.startTime}~
                  {ui.next.endTime}
                </span>
              </div>
              <p className="portal-meal-menu">
                {ui.next.name} · {formatCourseLocationText(ui.next)}
              </p>
            </div>
          )}
        </div>
      )}

      {ui.routeError && (
        <p className="portal-card-note">
          {getNextCourseRouteErrorText(ui.routeError)}
        </p>
      )}

      {needsOrigin && (
        <p className="portal-card-note">
          현재 위치를 채팅으로 알려주시면 다음 수업 강의실까지 경로를 안내해
          드릴게요.
        </p>
      )}
    </section>
  );
}

export const PortalArtifactPanel: React.FC<PortalArtifactPanelProps> = ({
  items,
  cards,
  title,
  disabled = false,
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onSelectPrompt,
}) => {
  const hasCards = Boolean(cards && cards.length > 0);
  const heading = title || (hasCards ? '답변 상세 정보' : '학사 공지 · 캠퍼스 안내');

  return (
    <aside className="artifact notice-artifact" aria-label={heading}>
      <header className="artifact-header">
        <div className="artifact-header-lead">
          {onToggleChatCollapsed && (
            <button
              type="button"
              className={
                isChatCollapsed
                  ? 'desktop-chat-toggle collapsed'
                  : 'desktop-chat-toggle'
              }
              onClick={onToggleChatCollapsed}
              aria-pressed={isChatCollapsed}
              aria-label={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              title={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
            >
              <Icon name="panelLeft" size={16} />
              {isChatCollapsed && <span>대화 열기</span>}
            </button>
          )}
          <div>
            <h2>{heading}</h2>
          </div>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="패널 닫기"
        >
          <Icon name="close" />
        </button>
      </header>

      {hasCards ? (
        <div className="portal-cards-body">
          {cards!.map((card, idx) => {
            if (
              card.toolName === 'cafeteria_get_menu' &&
              isCafeteriaMenuCardUi(card.ui)
            ) {
              return renderCafeteriaCard(card.ui, idx);
            }
            if (
              card.toolName === 'notice_search' &&
              isNoticeSearchCardUi(card.ui)
            ) {
              return renderNoticeSearchCard(card.ui, idx);
            }
            if (
              card.toolName === 'notice_get_detail' &&
              isNoticeDetailCardUi(card.ui)
            ) {
              return renderNoticeDetailCard(card.ui, idx);
            }
            if (
              card.toolName === 'timetable_get_next_course' &&
              isTimetableNextCourseCardUi(card.ui)
            ) {
              return renderTimetableNextCourseCard(card.ui, idx);
            }
            return (
              <section key={`${card.toolName}-${idx}`} className="portal-card">
                <div className="portal-card-head">
                  <span className="portal-badge">{card.toolName}</span>
                </div>
                <pre className="portal-meal-menu">
                  {JSON.stringify(card.ui, null, 2)}
                </pre>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="notice-list">
          {items.map((item) => (
            <button
              key={item.title}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPrompt(item.followUpPrompt)}
            >
              <span>
                <b>{item.category}</b>
                <strong>{item.title}</strong>
                <small>{item.meta}</small>
              </span>
              <Icon name="arrow" size={18} />
            </button>
          ))}
        </div>
      )}
    </aside>
  );
};
