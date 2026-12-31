import React, { useState } from 'react';
import { formatDurationText } from '../../shared/api/apiClient';
import { TimetableApiError } from '../../shared/api/timetableApi';
import { useTimetableTransfersQuery } from '../../shared/api/useTimetableQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import type {
  TimetableTransfer,
  TransferStatus,
} from '../../shared/types/timetable';
import { Icon } from '../../shared/ui/Icon';
import { DAY_LABELS } from './timetableUtils';

interface TransfersCheckSectionProps {
  currentUserId: number | null;
  hasCourses: boolean;
  onOpenTransferRoute?: (
    transfer: TimetableTransfer,
    avoidStairs: boolean
  ) => void;
}

const STATUS_META: Record<
  TransferStatus,
  { label: string; className: string }
> = {
  OK: {
    label: '여유',
    className: 'bg-[#ecfdf5] text-[#047857]',
  },
  TIGHT: {
    label: '빠듯함',
    className: 'bg-orange-soft text-orange',
  },
  LATE: {
    label: '지각 위험',
    className: 'bg-[#fef2f2] text-[#b91c1c]',
  },
  UNKNOWN: {
    label: '확인 불가',
    className: 'bg-sidebar text-muted',
  },
};

export const TransfersCheckSection: React.FC<TransfersCheckSectionProps> = ({
  currentUserId,
  hasCourses,
  onOpenTransferRoute,
}) => {
  const [avoidStairs, setAvoidStairs] = useState<boolean>(
    () => useRouteUiStore.getState().avoidStairs
  );
  const [expanded, setExpanded] = useState<boolean>(false);

  const transfersQuery = useTimetableTransfersQuery(
    currentUserId,
    avoidStairs,
    hasCourses
  );
  if (!hasCourses) return null;

  const data = transfersQuery.data;
  const transfers = data?.transfers ?? [];
  const lateCount = transfers.filter((t) => t.status === 'LATE').length;
  const tightCount = transfers.filter((t) => t.status === 'TIGHT').length;
  const unknownCount = transfers.filter((t) => t.status === 'UNKNOWN').length;

  const summaryBadge =
    lateCount > 0
      ? {
          text: `지각 위험 ${lateCount}`,
          className: 'bg-[#fef2f2] text-[#b91c1c]',
        }
      : tightCount > 0
      ? {
          text: `빠듯함 ${tightCount}`,
          className: 'bg-orange-soft text-orange',
        }
      : transfers.length > 0 && unknownCount === transfers.length
      ? {
          text: `확인 불가 ${unknownCount}`,
          className: 'bg-paper text-muted',
        }
      : transfers.length > 0
      ? {
          text: `연강 ${transfers.length}건`,
          className: 'bg-[#ecfdf5] text-[#047857]',
        }
      : {
          text: '연강 없음',
          className: 'bg-paper text-muted',
        };

  const errorMessage =
    transfersQuery.error instanceof TimetableApiError
      ? transfersQuery.error.message
      : '연강 이동 시간을 확인하지 못했어요.';

  return (
    <section
      aria-label="연강 이동 시간 체크"
      className="mb-4 rounded-2xl bg-sidebar p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <strong className="text-[13px] font-bold text-ink">
            연강 이동 시간 체크
          </strong>
          {data && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${summaryBadge.className}`}
            >
              {summaryBadge.text}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#555]">
            <input
              type="checkbox"
              checked={avoidStairs}
              onChange={(e) => setAvoidStairs(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#ef6c26]"
            />
            <span>계단 회피</span>
          </label>
          {transfers.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 rounded-lg border-0 bg-paper px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
            >
              <span>{expanded ? '접기' : '자세히 보기'}</span>
            </button>
          )}
        </div>
      </div>

      {transfersQuery.isLoading && !data ? (
        <p className="mt-2 mb-0 text-xs text-muted">
          연강 이동 시간을 계산하는 중...
        </p>
      ) : transfersQuery.isError && !data ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2.5">
          <p className="m-0 text-xs text-[#c2410c]">{errorMessage}</p>
          <button
            type="button"
            disabled={transfersQuery.isFetching}
            onClick={() => void transfersQuery.refetch()}
            className="shrink-0 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-orange-soft hover:text-orange disabled:opacity-50"
          >
            {transfersQuery.isFetching ? '확인 중...' : '다시 시도'}
          </button>
        </div>
      ) : data ? (
        <>
          <p className="mt-1.5 mb-0 text-xs leading-relaxed text-[#555]">
            {data.message}
          </p>

          {expanded && transfers.length > 0 && (
            <ul className="mt-3 mb-0 flex list-none flex-col gap-2 p-0">
              {transfers.map((transfer, idx) => {
                const statusInfo = STATUS_META[transfer.status];
                const fromPlaceId = transfer.fromCourse.location?.placeId;
                const toPlaceId = transfer.toCourse.location?.placeId;
                const canOpenMap = Boolean(
                  onOpenTransferRoute &&
                    fromPlaceId &&
                    toPlaceId &&
                    fromPlaceId !== toPlaceId &&
                    (transfer.walkSeconds === null ||
                      transfer.walkSeconds > 0) &&
                    transfer.status !== 'UNKNOWN'
                );
                return (
                  <li
                    key={`${transfer.day}-${transfer.fromCourse.id ?? idx}-${transfer.toCourse.id ?? idx}`}
                    className="rounded-xl bg-paper p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-sidebar px-1.5 py-0.5 text-[10px] font-bold text-ink">
                          {DAY_LABELS[transfer.day]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusInfo.className}`}
                        >
                          {statusInfo.label}
                        </span>
                        {transfer.approximate && (
                          <span className="rounded bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-muted">
                            건물 기준 추정
                          </span>
                        )}
                      </div>
                      <span className="font-display text-[11px] text-muted">
                        쉬는 시간 {transfer.breakMinutes}분
                        {transfer.walkSeconds !== null
                          ? ` · 도보 ${formatDurationText(transfer.walkSeconds)}`
                          : ''}
                      </span>
                    </div>

                    <strong className="mt-1.5 block text-xs font-semibold text-ink">
                      {transfer.fromCourse.name} ({transfer.fromCourse.endTime}) →{' '}
                      {transfer.toCourse.name} ({transfer.toCourse.startTime})
                    </strong>
                    <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[#555]">
                      {transfer.message}
                    </p>

                    {canOpenMap && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTransferRoute?.(transfer, avoidStairs)
                        }
                        className="mt-2 inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                      >
                        <span>지도에서 이동 경로 보기</span>
                        <Icon name="arrow" size={12} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
};
