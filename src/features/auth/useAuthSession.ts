import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCurrentFirebaseUser,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
} from '../../shared/api/firebaseAuth';
import { deleteMe, fetchMe, PortalApiError } from '../../shared/api/portalApi';
import { runAccountWithdrawal } from './accountWithdrawal';
import { clearSessionQueryCache } from '../../shared/api/queryClient';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type { UserResponse } from '../../shared/types/portal';

const REMAINING_QUOTA_STORAGE_KEY = 'akobot_remaining_today_v1';

function getKstDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function readStoredRemainingToday(userId: number): number | null {
  try {
    const raw = window.sessionStorage.getItem(REMAINING_QUOTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      userId?: number;
      date?: string;
      count?: number;
    };
    if (
      parsed.userId === userId &&
      parsed.date === getKstDateKey() &&
      typeof parsed.count === 'number'
    ) {
      return parsed.count;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

function writeStoredRemainingToday(userId: number, count: number): void {
  try {
    window.sessionStorage.setItem(
      REMAINING_QUOTA_STORAGE_KEY,
      JSON.stringify({ userId, date: getKstDateKey(), count })
    );
  } catch {
    // ignore storage write error
  }
}

function clearStoredRemainingToday(): void {
  try {
    window.sessionStorage.removeItem(REMAINING_QUOTA_STORAGE_KEY);
  } catch {
    // ignore storage remove error
  }
}

interface UseAuthSessionOptions {
  onSignedIn?: () => void;
  onSignedOut?: () => void;
  onSessionReset?: () => void;
  onAccountDeleted?: (userId: number) => void;
}

export function useAuthSession({
  onSignedIn,
  onSignedOut,
  onSessionReset,
  onAccountDeleted,
}: UseAuthSessionOptions = {}) {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState<boolean>(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(
    null
  );

  const setIsLogoutConfirmOpen = useWorkspaceUiStore(
    (s) => s.setIsLogoutConfirmOpen
  );
  const clearArtifactHistory = useWorkspaceUiStore(
    (s) => s.clearArtifactHistory
  );

  const hadSignedInUserRef = useRef(false);
  const authSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const deletingAccountRef = useRef(false);
  const callbacksRef = useRef({
    onSignedIn,
    onSignedOut,
    onSessionReset,
    onAccountDeleted,
  });
  useEffect(() => {
    callbacksRef.current = {
      onSignedIn,
      onSignedOut,
      onSessionReset,
      onAccountDeleted,
    };
  }, [onSignedIn, onSignedOut, onSessionReset, onAccountDeleted]);

  const loadCurrentUser = useCallback(async (seq: number) => {
    hadSignedInUserRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const me = await fetchMe();
      if (!mountedRef.current || seq !== authSeqRef.current) return;
      setCurrentUser(me);
      setRemainingToday(readStoredRemainingToday(me.id));
      callbacksRef.current.onSignedIn?.();
    } catch (err) {
      if (!mountedRef.current || seq !== authSeqRef.current) return;
      if (err instanceof PortalApiError) {
        setAuthError(err.message);
        if (
          err.code === 'EMAIL_NOT_ALLOWED' ||
          err.code === 'UNAUTHORIZED'
        ) {
          void signOutFirebase();
        }
      } else {
        setAuthError('사용자 정보를 불러오지 못했어요. 다시 로그인해 주세요.');
      }
      setCurrentUser(null);
    } finally {
      if (mountedRef.current && seq === authSeqRef.current) {
        setAuthLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeAuthState((fbUser) => {
      const seq = ++authSeqRef.current;
      if (!fbUser) {
        if (!mountedRef.current) return;
        setCurrentUser(null);
        setRemainingToday(null);
        setDeleteAccountError(null);
        setIsDeletingAccount(false);
        deletingAccountRef.current = false;
        clearStoredRemainingToday();
        clearArtifactHistory();
        if (hadSignedInUserRef.current) {
          // 토큰 만료·타 탭 로그아웃·EMAIL_NOT_ALLOWED 등 비자발적 세션 종료 시에도 전체 상태 초기화
          hadSignedInUserRef.current = false;
          callbacksRef.current.onSessionReset?.();
          clearSessionQueryCache();
        } else {
          callbacksRef.current.onSignedOut?.();
        }
        setAuthLoading(false);
        return;
      }

      void loadCurrentUser(seq);
    });

    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [clearArtifactHistory, loadCurrentUser]);

  const clearDeleteAccountError = useCallback(() => {
    setDeleteAccountError(null);
  }, []);

  const updateRemainingToday = useCallback((userId: number, count: number) => {
    setRemainingToday(count);
    writeStoredRemainingToday(userId, count);
  }, []);

  const handleSignIn = useCallback(async () => {
    const prevUid = getCurrentFirebaseUser()?.uid ?? null;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      // 이전 fetchMe 일시 실패 등으로 Firebase 세션이 이미 동일 계정으로 유지된 경우
      // onAuthStateChanged가 재발화하지 않으므로 직접 사용자 정보를 재조회한다.
      if (signedInUser.uid === prevUid) {
        const seq = ++authSeqRef.current;
        await loadCurrentUser(seq);
      }
    } catch (err: unknown) {
      setAuthLoading(false);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      setAuthError(
        'Google 로그인에 실패했어요. 팝업 차단을 해제하고 다시 시도해 주세요.'
      );
    }
  }, [loadCurrentUser]);

  const performLocalSignOut = useCallback(
    async (opts?: { preserveAuthError?: boolean }) => {
      authSeqRef.current += 1;
      setIsLogoutConfirmOpen(false);
      setDeleteAccountError(null);
      if (!opts?.preserveAuthError) {
        setAuthError(null);
      }
      setCurrentUser(null);
      setRemainingToday(null);
      clearStoredRemainingToday();
      clearArtifactHistory();
      hadSignedInUserRef.current = false;
      callbacksRef.current.onSessionReset?.();
      clearSessionQueryCache();
      try {
        await signOutFirebase();
      } catch {
        // 로컬 세션·캐시 초기화 완료 후 Firebase signOut 실패는 무시
      }
    },
    [clearArtifactHistory, setIsLogoutConfirmOpen]
  );

  const handleSignOut = useCallback(async () => {
    await performLocalSignOut();
  }, [performLocalSignOut]);

  const handleDeleteAccount = useCallback(async () => {
    if (deletingAccountRef.current) return;
    deletingAccountRef.current = true;
    setIsDeletingAccount(true);
    setDeleteAccountError(null);
    const deletingUserId = currentUser?.id ?? null;

    try {
      const result = await runAccountWithdrawal({
        deleteAccount: deleteMe,
        onCompleteLocalSignOut: async (opts) => {
          if (deletingUserId !== null && !opts?.preserveAuthError) {
            callbacksRef.current.onAccountDeleted?.(deletingUserId);
          }
          await performLocalSignOut(opts);
        },
      });
      if (!mountedRef.current) return;
      if (result.status === 'unauthorized') {
        setAuthError(result.message);
      } else if (result.status === 'error') {
        setDeleteAccountError(result.message);
      }
    } finally {
      if (mountedRef.current) {
        setIsDeletingAccount(false);
      }
      deletingAccountRef.current = false;
    }
  }, [currentUser?.id, performLocalSignOut]);

  return {
    currentUser,
    authLoading,
    authError,
    remainingToday,
    isDeletingAccount,
    deleteAccountError,
    clearDeleteAccountError,
    updateRemainingToday,
    handleSignIn,
    handleSignOut,
    handleDeleteAccount,
  };
}
