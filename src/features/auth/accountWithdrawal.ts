import { PortalApiError } from '../../shared/api/portalApi';

export type AccountWithdrawalResult =
  | { status: 'deleted' }
  | { status: 'unauthorized'; message: string }
  | { status: 'error'; message: string };

export interface AccountWithdrawalDeps {
  deleteAccount: () => Promise<void>;
  onCompleteLocalSignOut: (opts?: {
    preserveAuthError?: boolean;
  }) => Promise<void>;
}

export const DEFAULT_WITHDRAWAL_ERROR_MESSAGE =
  '회원 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';

export async function runAccountWithdrawal({
  deleteAccount,
  onCompleteLocalSignOut,
}: AccountWithdrawalDeps): Promise<AccountWithdrawalResult> {
  try {
    await deleteAccount();
  } catch (err) {
    if (err instanceof PortalApiError) {
      if (err.code === 'UNAUTHORIZED') {
        await onCompleteLocalSignOut({ preserveAuthError: true });
        return { status: 'unauthorized', message: err.message };
      }
      return { status: 'error', message: err.message };
    }
    return { status: 'error', message: DEFAULT_WITHDRAWAL_ERROR_MESSAGE };
  }

  await onCompleteLocalSignOut();
  return { status: 'deleted' };
}
