import React, { useMemo } from 'react';
import { BuildingSummary } from '../../shared/types/api';
import { Day } from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';
import { CourseFormState, DAY_LABELS, DAY_ORDER } from './timetableUtils';

interface CourseFormProps {
  isEditing: boolean;
  form: CourseFormState;
  formError: string | null;
  saving: boolean;
  buildings: BuildingSummary[];
  siblingCount?: number;
  syncSameCourse?: boolean;
  onChangeSyncSameCourse?: (checked: boolean) => void;
  onChangeForm: React.Dispatch<React.SetStateAction<CourseFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export const CourseForm: React.FC<CourseFormProps> = ({
  isEditing,
  form,
  formError,
  saving,
  buildings,
  siblingCount = 0,
  syncSameCourse = false,
  onChangeSyncSameCourse,
  onChangeForm,
  onSubmit,
  onDelete,
  onClose,
}) => {
  const sortedBuildingNames = useMemo(() => {
    const names: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (name: string) => {
      if (!seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    };
    if (form.buildingName) {
      pushUnique(form.buildingName);
    }
    for (const b of buildings) {
      pushUnique(b.name);
      if (b.name === '사회과학관·경영관') {
        pushUnique('사회과학관');
        pushUnique('경영관');
      }
    }
    return names;
  }, [buildings, form.buildingName]);

  return (
    <form className="timetable-form" onSubmit={onSubmit}>
      <div className="timetable-form-head">
        <strong>{isEditing ? '수업 수정' : '새 수업 추가'}</strong>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="입력 폼 닫기"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {formError && (
        <p className="timetable-form-error" role="alert">
          {formError}
        </p>
      )}

      <label className="timetable-field">
        <span>과목명 *</span>
        <input
          type="text"
          value={form.name}
          onChange={(e) =>
            onChangeForm((prev) => ({ ...prev, name: e.target.value }))
          }
          placeholder="예: 소프트웨어공학"
          maxLength={100}
          required
        />
      </label>

      <div className="timetable-field-row timetable-field-row-3">
        <label className="timetable-field">
          <span>요일 *</span>
          <select
            value={form.day}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                day: e.target.value as Day,
              }))
            }
          >
            {DAY_ORDER.map((d) => (
              <option key={d} value={d}>
                {DAY_LABELS[d]}요일
              </option>
            ))}
          </select>
        </label>
        <label className="timetable-field">
          <span>시작 *</span>
          <input
            type="time"
            value={form.startTime}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                startTime: e.target.value,
              }))
            }
            required
          />
        </label>
        <label className="timetable-field">
          <span>종료 *</span>
          <input
            type="time"
            value={form.endTime}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                endTime: e.target.value,
              }))
            }
            required
          />
        </label>
      </div>

      <div className="timetable-field-row">
        <label className="timetable-field">
          <span>건물 (길안내 연결)</span>
          <select
            value={form.buildingName}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                buildingName: e.target.value,
              }))
            }
          >
            <option value="">선택 안 함</option>
            {sortedBuildingNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="timetable-field">
          <span>호실</span>
          <input
            type="text"
            value={form.roomNumber}
            onChange={(e) =>
              onChangeForm((prev) => ({
                ...prev,
                roomNumber: e.target.value,
              }))
            }
            placeholder="예: 5145"
            maxLength={20}
          />
        </label>
      </div>

      <label className="timetable-field">
        <span>강의실 메모 (선택)</span>
        <input
          type="text"
          value={form.roomDescription}
          onChange={(e) =>
            onChangeForm((prev) => ({
              ...prev,
              roomDescription: e.target.value,
            }))
          }
          placeholder="예: 실습실, 교수님 연구실 옆"
          maxLength={100}
        />
      </label>

      {isEditing && siblingCount > 0 && onChangeSyncSameCourse && (
        <div className="timetable-sync-box">
          <label className="timetable-confirm-checkbox">
            <input
              type="checkbox"
              checked={syncSameCourse}
              onChange={(e) => onChangeSyncSameCourse(e.target.checked)}
              disabled={saving}
            />
            <span>
              같은 과목 다른 시간대({siblingCount}개)에도 과목명·강의실 함께
              반영
            </span>
          </label>
          <p className="timetable-sync-hint">
            요일과 시간은 현재 선택한 수업에만 적용됩니다.
          </p>
        </div>
      )}

      <div className="timetable-form-actions">
        {isEditing && onDelete && (
          <button
            type="button"
            className="timetable-btn-danger-ghost"
            disabled={saving}
            onClick={onDelete}
          >
            삭제
          </button>
        )}
        <div className="timetable-form-actions-right">
          <button
            type="button"
            className="timetable-btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            취소
          </button>
          <button
            type="submit"
            className="timetable-btn-primary"
            disabled={saving}
          >
            {saving ? '저장 중...' : isEditing ? '수정 저장' : '수업 등록'}
          </button>
        </div>
      </div>
    </form>
  );
};
