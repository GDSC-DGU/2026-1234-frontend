import React, { useEffect, useMemo, useState } from 'react';
import {
  getMascotMeta,
  useMascotStore,
} from '../../features/feedback-spike/useMascotStore';
import {
  LOADING_STAGE_DELAYS_MS,
  resolveLoadingStages,
} from './chatLoadingStages';

interface ChatLoadingIndicatorProps {
  latestUserPrompt: string;
  isAuthenticated: boolean;
}

const RouteTraceGraphic: React.FC = () => (
  <svg
    width="30"
    height="14"
    viewBox="0 0 30 14"
    fill="none"
    aria-hidden="true"
    className="shrink-0 overflow-visible"
  >
    <path
      d="M3 10.5C7.5 10.5 8.5 3.5 14.5 3.5C20.5 3.5 21 8 27 3.5"
      stroke="#e2e2de"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeDasharray="2 3"
    />
    <path
      d="M3 10.5C7.5 10.5 8.5 3.5 14.5 3.5C20.5 3.5 21 8 27 3.5"
      stroke="var(--color-orange)"
      strokeWidth="1.9"
      strokeLinecap="round"
      className="akobot-route-trace"
    />
    <circle cx="3" cy="10.5" r="2.1" fill="#222222" />
    <circle
      cx="27"
      cy="3.5"
      r="2.3"
      fill="var(--color-orange)"
      className="akobot-route-pin"
    />
  </svg>
);

export const ChatLoadingIndicator: React.FC<ChatLoadingIndicatorProps> = ({
  latestUserPrompt,
  isAuthenticated,
}) => {
  const stages = useMemo(
    () => resolveLoadingStages(latestUserPrompt, isAuthenticated),
    [latestUserPrompt, isAuthenticated]
  );
  const [stageIndex, setStageIndex] = useState(0);
  const mascotId = useMascotStore((s) => s.mascotId);
  const cycleMascot = useMascotStore((s) => s.cycleMascot);
  const mascot = getMascotMeta(mascotId);

  useEffect(() => {
    setStageIndex(0);
    if (stages.length <= 1) return;

    const timers = LOADING_STAGE_DELAYS_MS.slice(0, stages.length - 1).map(
      (delay, idx) =>
        window.setTimeout(() => {
          setStageIndex(idx + 1);
        }, delay)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [stages]);

  const safeIndex = Math.min(stageIndex, stages.length - 1);
  const completedStages = stages.slice(0, safeIndex);
  const currentStage = stages[safeIndex];

  return (
    <div
      className="flex items-start gap-[10px] mb-5 text-[12px] leading-[1.6] min-[761px]:gap-[14px] min-[761px]:mb-7 min-[761px]:text-[14px]"
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={cycleMascot}
        title={`${mascot.name} · 클릭해서 캐릭터 바꾸기`}
        aria-label={`캐릭터 ${mascot.name}, 클릭해서 바꾸기`}
        className="akobot-avatar-pulse mt-0.5 grid h-[54px] w-[54px] shrink-0 place-items-center overflow-visible border-0 bg-transparent p-0 min-[761px]:h-[68px] min-[761px]:w-[68px]"
      >
        <img
          src={mascot.src}
          alt={mascot.name}
          className="h-full w-full object-contain"
        />
      </button>

      <div className="min-w-0 flex-1 pt-0.5">
        {completedStages.length > 0 && (
          <ol className="m-0 mb-1.5 list-none p-0">
            {completedStages.map((stage, idx) => (
              <li
                key={stage.done}
                className="relative flex items-center gap-2 pb-1 text-[11.5px] text-muted/85 min-[761px]:text-[12.5px]"
              >
                <span
                  className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 12 12"
                    fill="none"
                    className="text-muted"
                  >
                    <path
                      d="M2.5 6.3L4.8 8.6L9.5 3.6"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {idx < completedStages.length && (
                    <span className="absolute top-[13px] left-1/2 h-[10px] w-px -translate-x-1/2 bg-line" />
                  )}
                </span>
                <span>{stage.done}</span>
              </li>
            ))}
          </ol>
        )}

        <div
          key={safeIndex}
          className="akobot-stage-in flex items-center gap-2.5"
        >
          <RouteTraceGraphic />
          <span className="text-[12.5px] font-medium text-ink min-[761px]:text-[13.5px]">
            {currentStage.active}
          </span>
        </div>
      </div>
    </div>
  );
};
