import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  UpdateUserSettingsRequest,
  UserSettingsResponse,
} from '../../shared/types/portal';
import { createSettingsPatchScheduler } from './useUserSettingsSync';

describe('createSettingsPatchScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('짧은 시간 내 character와 homeWidgets 변경을 단일 PATCH로 병합한다', async () => {
    const patchSettings = vi.fn(
      async (body: UpdateUserSettingsRequest): Promise<UserSettingsResponse> => ({
        character: body.character ?? null,
        homeWidgets: body.homeWidgets ?? null,
      })
    );
    const onSuccess = vi.fn();

    const scheduler = createSettingsPatchScheduler({
      patchSettings,
      onSuccess,
      debounceMs: 200,
    });
    scheduler.setActiveUser(1);

    scheduler.enqueue(1, { character: 'akonyang' });
    vi.advanceTimersByTime(100);
    scheduler.enqueue(1, { homeWidgets: ['search', 'cafeteria'] });
    vi.advanceTimersByTime(200);
    await vi.runAllTicks();

    expect(patchSettings).toHaveBeenCalledTimes(1);
    expect(patchSettings).toHaveBeenCalledWith({
      character: 'akonyang',
      homeWidgets: ['search', 'cafeteria'],
    });
    expect(onSuccess).toHaveBeenCalledWith(1, {
      character: 'akonyang',
      homeWidgets: ['search', 'cafeteria'],
    });
  });

  it('계정 전환 또는 로그아웃 시 대기 중인 PATCH 타이머를 취소한다', async () => {
    const patchSettings = vi.fn();
    const onSuccess = vi.fn();
    const scheduler = createSettingsPatchScheduler({
      patchSettings,
      onSuccess,
      debounceMs: 200,
    });

    scheduler.setActiveUser(1);
    scheduler.enqueue(1, { character: 'gamduck' });
    vi.advanceTimersByTime(100);

    // 계정 전환(또는 로그아웃)
    scheduler.setActiveUser(2);
    vi.advanceTimersByTime(300);
    await vi.runAllTicks();

    expect(patchSettings).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('이전 PATCH가 진행 중이면 후속 변경을 직렬화해 완료 후 순차 발사한다', async () => {
    let resolveFirst!: (val: UserSettingsResponse) => void;
    let resolveSecond!: (val: UserSettingsResponse) => void;

    const patchSettings = vi
      .fn<
        (body: UpdateUserSettingsRequest) => Promise<UserSettingsResponse>
      >()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          })
      );
    const onSuccess = vi.fn();

    const scheduler = createSettingsPatchScheduler({
      patchSettings,
      onSuccess,
      debounceMs: 100,
    });
    scheduler.setActiveUser(1);

    // 1차 요청 발사
    scheduler.enqueue(1, { character: 'akobot' });
    vi.advanceTimersByTime(100);
    expect(patchSettings).toHaveBeenCalledTimes(1);

    // 1차 진행 중 2차 변경 발생 -> 동시 발사되지 않고 대기
    scheduler.enqueue(1, { character: 'akonyang' });
    vi.advanceTimersByTime(100);
    expect(patchSettings).toHaveBeenCalledTimes(1);

    // 1차 응답 완료 -> 직후 2차 요청이 순차 발사됨
    resolveFirst({ character: 'akobot', homeWidgets: null });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(patchSettings).toHaveBeenCalledTimes(2);
    expect(patchSettings).toHaveBeenNthCalledWith(2, {
      character: 'akonyang',
    });

    resolveSecond({ character: 'akonyang', homeWidgets: null });
    await Promise.resolve();
    await Promise.resolve();

    expect(onSuccess).toHaveBeenLastCalledWith(1, {
      character: 'akonyang',
      homeWidgets: null,
    });
  });

  it('요청 진행 중 로그아웃하면 도착한 응답을 무시한다', async () => {
    let resolveReq!: (val: UserSettingsResponse) => void;
    const patchSettings = vi.fn(
      () =>
        new Promise<UserSettingsResponse>((resolve) => {
          resolveReq = resolve;
        })
    );
    const onSuccess = vi.fn();

    const scheduler = createSettingsPatchScheduler({
      patchSettings,
      onSuccess,
      debounceMs: 100,
    });
    scheduler.setActiveUser(1);
    scheduler.enqueue(1, { character: 'akobot' });
    vi.advanceTimersByTime(100);

    // 로그아웃
    scheduler.setActiveUser(null);

    resolveReq({ character: 'akobot', homeWidgets: null });
    await Promise.resolve();
    await Promise.resolve();

    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('이전 계정의 느린 PATCH가 진행 중일 때 타 계정으로 전환해도 새 계정 PATCH가 대기하지 않는다', async () => {
    let resolveUser1!: (val: UserSettingsResponse) => void;
    const patchSettings = vi
      .fn<
        (body: UpdateUserSettingsRequest) => Promise<UserSettingsResponse>
      >()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveUser1 = resolve;
          })
      )
      .mockResolvedValueOnce({ character: 'gamduck', homeWidgets: null });
    const onSuccess = vi.fn();

    const scheduler = createSettingsPatchScheduler({
      patchSettings,
      onSuccess,
      debounceMs: 100,
    });

    scheduler.setActiveUser(1);
    scheduler.enqueue(1, { character: 'akobot' });
    vi.advanceTimersByTime(100);
    expect(patchSettings).toHaveBeenCalledTimes(1);

    // 계정 1 요청 미완료 상태에서 계정 2로 전환 후 변경
    scheduler.setActiveUser(2);
    scheduler.enqueue(2, { character: 'gamduck' });
    vi.advanceTimersByTime(100);
    await Promise.resolve();
    await Promise.resolve();

    expect(patchSettings).toHaveBeenCalledTimes(2);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(2, {
      character: 'gamduck',
      homeWidgets: null,
    });

    // 뒤늦게 도착한 계정 1 응답은 무시된다
    resolveUser1({ character: 'akobot', homeWidgets: null });
    await Promise.resolve();
    await Promise.resolve();
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
