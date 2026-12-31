import React, { useEffect, useRef, useState } from 'react';
import {
  getMascotMeta,
  MASCOTS,
  useMascotStore,
} from './useMascotStore';

export const MascotProfileSelector: React.FC = () => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mascotId = useMascotStore((s) => s.mascotId);
  const setMascotId = useMascotStore((s) => s.setMascotId);
  const mascot = getMascotMeta(mascotId);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative mb-3 inline-flex flex-col items-center"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`현재 프로필 캐릭터 ${mascot.name}, 클릭해서 캐릭터 선택`}
        className="group flex flex-col items-center gap-1.5 rounded-2xl border-0 bg-transparent p-1 transition-transform hover:scale-[1.03]"
      >
        <img
          src={mascot.src}
          alt={mascot.name}
          className="h-24 w-24 object-contain drop-shadow-xs"
        />
        <span className="inline-flex items-center gap-1 rounded-full bg-sidebar px-3 py-1 text-[11px] font-semibold text-[#555] transition-colors group-hover:bg-orange-soft group-hover:text-orange">
          <span>{mascot.name}</span>
          <span className="text-[10px] opacity-75">· 프로필 선택 ▾</span>
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="프로필 캐릭터 선택"
          className="absolute top-full z-30 mt-2 w-[312px] rounded-2xl bg-paper p-3 shadow-lg ring-1 ring-line"
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-bold text-ink">
              프로필 캐릭터 선택
            </span>
            <span className="text-[10px] font-medium text-muted">
              {MASCOTS.length}종 · 채팅/지도 반영
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MASCOTS.map((item) => {
              const selected = item.id === mascotId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMascotId(item.id);
                    setOpen(false);
                  }}
                  title={item.subtitle}
                  className={`flex flex-col items-center gap-1 rounded-xl border-0 p-2 text-center transition-colors ${
                    selected
                      ? 'bg-orange-soft text-orange ring-1 ring-[#ef6c26]'
                      : 'bg-sidebar text-ink hover:bg-[#f0f0ee]'
                  }`}
                >
                  <img
                    src={item.faceSrc ?? item.src}
                    alt={item.name}
                    className="h-10 w-10 object-contain"
                  />
                  <span className="w-full truncate text-[10px] font-semibold">
                    {item.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
