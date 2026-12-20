import React, { useEffect, useMemo, useState } from 'react';
import {
  LOADING_STAGE_DELAYS_MS,
  resolveLoadingStages,
} from './chatLoadingStages';

interface ChatLoadingIndicatorProps {
  latestUserPrompt: string;
  isAuthenticated: boolean;
}

export const ChatLoadingIndicator: React.FC<ChatLoadingIndicatorProps> = ({
  latestUserPrompt,
  isAuthenticated,
}) => {
  const stages = useMemo(
    () => resolveLoadingStages(latestUserPrompt, isAuthenticated),
    [latestUserPrompt, isAuthenticated]
  );
  const [stageIndex, setStageIndex] = useState(0);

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

  const currentLabel = stages[Math.min(stageIndex, stages.length - 1)];

  return (
    <div
      className="flex items-start gap-[10px] mb-5 text-[12px] leading-[1.7] min-[761px]:gap-[14px] min-[761px]:mb-7 min-[761px]:text-[14px]"
      role="status"
      aria-live="polite"
    >
      <span
        className="akobot-avatar-pulse mt-0.5 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-[8px_8px_8px_2px] bg-orange font-display text-[12px] font-bold text-paper min-[761px]:h-[30px] min-[761px]:w-[30px] min-[761px]:text-[13px]"
        aria-hidden="true"
      >
        A
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="inline-flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <span className="akobot-dot h-[5px] w-[5px] rounded-full bg-orange" />
            <span
              className="akobot-dot h-[5px] w-[5px] rounded-full bg-orange"
              style={{ animationDelay: '0.18s' }}
            />
            <span
              className="akobot-dot h-[5px] w-[5px] rounded-full bg-orange"
              style={{ animationDelay: '0.36s' }}
            />
          </span>
          <span
            key={stageIndex}
            className="akobot-shimmer-text akobot-stage-in text-[12.5px] font-medium min-[761px]:text-[13.5px]"
          >
            {currentLabel}
          </span>
        </div>
      </div>
    </div>
  );
};
