import { describe, expect, it, vi } from 'vitest';
import { PortalApiError } from '../../shared/api/portalApi';
import {
  DEFAULT_WITHDRAWAL_ERROR_MESSAGE,
  runAccountWithdrawal,
} from './accountWithdrawal';

describe('runAccountWithdrawal', () => {
  it('탈퇴 API 성공 시 로컬 세션 초기화와 로그아웃을 수행한다', async () => {
    const deleteAccount = vi.fn().mockResolvedValueOnce(undefined);
    const onCompleteLocalSignOut = vi.fn().mockResolvedValueOnce(undefined);

    const result = await runAccountWithdrawal({
      deleteAccount,
      onCompleteLocalSignOut,
    });

    expect(result).toEqual({ status: 'deleted' });
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(onCompleteLocalSignOut).toHaveBeenCalledTimes(1);
    expect(onCompleteLocalSignOut).toHaveBeenCalledWith();
  });

  it('401 UNAUTHORIZED 응답이면 오류 메시지를 유지한 채 로컬 로그아웃을 수행한다', async () => {
    const err = new PortalApiError(401, 'UNAUTHORIZED', 'expired');
    const deleteAccount = vi.fn().mockRejectedValueOnce(err);
    const onCompleteLocalSignOut = vi.fn().mockResolvedValueOnce(undefined);

    const result = await runAccountWithdrawal({
      deleteAccount,
      onCompleteLocalSignOut,
    });

    expect(result).toEqual({ status: 'unauthorized', message: err.message });
    expect(onCompleteLocalSignOut).toHaveBeenCalledWith({
      preserveAuthError: true,
    });
  });

  it('500 서버 오류 응답이면 로그아웃하지 않고 에러 상태를 반환한다', async () => {
    const err = new PortalApiError(500, 'INTERNAL_ERROR', 'db failed');
    const deleteAccount = vi.fn().mockRejectedValueOnce(err);
    const onCompleteLocalSignOut = vi.fn();

    const result = await runAccountWithdrawal({
      deleteAccount,
      onCompleteLocalSignOut,
    });

    expect(result).toEqual({ status: 'error', message: err.message });
    expect(onCompleteLocalSignOut).not.toHaveBeenCalled();
  });

  it('예상치 못한 예외가 발생하면 로그아웃하지 않고 기본 안내 문구를 반환한다', async () => {
    const deleteAccount = vi.fn().mockRejectedValueOnce(new Error('network'));
    const onCompleteLocalSignOut = vi.fn();

    const result = await runAccountWithdrawal({
      deleteAccount,
      onCompleteLocalSignOut,
    });

    expect(result).toEqual({
      status: 'error',
      message: DEFAULT_WITHDRAWAL_ERROR_MESSAGE,
    });
    expect(onCompleteLocalSignOut).not.toHaveBeenCalled();
  });
});
