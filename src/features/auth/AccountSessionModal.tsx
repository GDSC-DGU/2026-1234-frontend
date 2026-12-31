import React, { useEffect, useState } from 'react';
import type { UserResponse } from '../../shared/types/portal';

type ModalStep = 'logout' | 'withdraw';

interface AccountSessionModalProps {
  user: UserResponse;
  isDeletingAccount: boolean;
  deleteAccountError: string | null;
  onClose: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onClearDeleteError: () => void;
}

export const AccountSessionModal: React.FC<AccountSessionModalProps> = ({
  user,
  isDeletingAccount,
  deleteAccountError,
  onClose,
  onSignOut,
  onDeleteAccount,
  onClearDeleteError,
}) => {
  const [step, setStep] = useState<ModalStep>('logout');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeletingAccount) {
        onClearDeleteError();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDeletingAccount, onClearDeleteError, onClose]);

  const handleClose = () => {
    if (isDeletingAccount) return;
    onClearDeleteError();
    onClose();
  };

  const handleOpenWithdraw = () => {
    onClearDeleteError();
    setStep('withdraw');
  };

  const handleBackToLogout = () => {
    if (isDeletingAccount) return;
    onClearDeleteError();
    setStep('logout');
  };

  const isWithdrawStep = step === 'withdraw';
  const titleId = isWithdrawStep ? 'withdraw-modal-title' : 'logout-modal-title';
  const descId = isWithdrawStep ? 'withdraw-modal-desc' : 'logout-modal-desc';

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#181818]/40 p-5"
      role="presentation"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[380px] rounded-[18px] bg-paper p-[22px] pb-[18px] shadow-[0_18px_40px_rgba(0,0,0,0.16)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(e) => e.stopPropagation()}
      >
        {!isWithdrawStep ? (
          <>
            <h3
              id={titleId}
              className="m-0 mb-1.5 text-[16px] font-bold tracking-[-0.3px] text-ink"
            >
              로그아웃하시겠어요?
            </h3>
            <p className="m-0 mb-2.5 text-[12px] font-medium text-muted">
              {user.email}
            </p>
            <p
              id={descId}
              className="m-0 mb-5 text-[13px] leading-[1.55] text-[#555]"
            >
              로그아웃하면 현재 대화 화면에서 나가며, 저장된 대화 기록을 보려면
              Google 계정으로 다시 로그인해야 합니다.
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="h-9 cursor-pointer rounded-lg border-0 bg-sidebar px-4 text-[13px] font-semibold text-ink transition-colors hover:bg-[#f0f0ee]"
                onClick={handleClose}
              >
                취소
              </button>
              <button
                type="button"
                className="h-9 cursor-pointer rounded-lg border-0 bg-orange px-4 text-[13px] font-semibold text-paper transition-colors hover:bg-[#d95d1c]"
                onClick={onSignOut}
              >
                로그아웃
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-[12px] text-muted">
                계정과 데이터를 모두 삭제할까요?
              </span>
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-muted underline underline-offset-2 transition-colors hover:text-[#dc2626]"
                onClick={handleOpenWithdraw}
              >
                회원 탈퇴
              </button>
            </div>
          </>
        ) : (
          <>
            <h3
              id={titleId}
              className="m-0 mb-2 text-[16px] font-bold tracking-[-0.3px] text-ink"
            >
              정말 탈퇴하시겠어요?
            </h3>
            <div
              id={descId}
              className="mb-3 rounded-lg bg-sidebar p-3.5 text-[13px] leading-[1.55] text-[#444]"
            >
              <p className="m-0 mb-2 font-semibold text-ink">
                아래 데이터가 영구 삭제되며 되돌릴 수 없습니다.
              </p>
              <ul className="m-0 list-disc space-y-1 pl-4 text-[12.5px] text-[#555]">
                <li>대화 기록 및 답변 카드</li>
                <li>내 시간표 및 오늘 메시지 사용량</li>
                <li>저장한 경로 및 공유 링크</li>
                <li>서버에 저장된 화면 설정 (캐릭터·홈 위젯 구성)</li>
                <li>서비스 내 사용자 정보 (이메일·이름·프로필 사진)</li>
              </ul>
            </div>

            <p className="m-0 mb-4 text-[12px] leading-[1.5] text-muted">
              Google 계정은 삭제되지 않으며, 같은 계정으로 다시 로그인하면 새
              계정으로 시작됩니다.
            </p>

            {deleteAccountError && (
              <div
                role="alert"
                className="mb-4 rounded-lg bg-[#fef2f2] px-3 py-2.5 text-[12.5px] leading-[1.45] text-[#b91c1c]"
              >
                {deleteAccountError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeletingAccount}
                className="h-9 cursor-pointer rounded-lg border-0 bg-sidebar px-4 text-[13px] font-semibold text-ink transition-colors hover:bg-[#f0f0ee] disabled:cursor-not-allowed disabled:opacity-50"
                onClick={handleBackToLogout}
              >
                돌아가기
              </button>
              <button
                type="button"
                disabled={isDeletingAccount}
                className="h-9 cursor-pointer rounded-lg border-0 bg-[#dc2626] px-4 text-[13px] font-semibold text-paper transition-colors hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-50"
                onClick={onDeleteAccount}
              >
                {isDeletingAccount ? '탈퇴 처리 중...' : '회원 탈퇴'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
