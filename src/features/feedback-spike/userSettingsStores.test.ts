import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ENABLED_WIDGETS,
  DEFAULT_WIDGET_ORDER,
  normalizeServerHomeWidgets,
  useHomeWidgetsStore,
} from './useHomeWidgetsStore';
import { DEFAULT_MASCOT_ID, useMascotStore } from './useMascotStore';

describe('userSettingsStores server hydration & logout reset', () => {
  beforeEach(() => {
    useMascotStore.getState().reloadLocal();
    useHomeWidgetsStore.getState().reloadLocal();
  });

  it('normalizeServerHomeWidgets는 유효한 ID만 중복 없이 순서대로 반영하고 나머지를 뒤에 둔다', () => {
    const res = normalizeServerHomeWidgets([
      'cafeteria',
      'unknown',
      'search',
      'cafeteria',
    ]);
    expect(res.enabled).toEqual(['cafeteria', 'search']);
    expect(res.order.slice(0, 2)).toEqual(['cafeteria', 'search']);
    expect(res.order).toHaveLength(DEFAULT_WIDGET_ORDER.length);
  });

  it('normalizeServerHomeWidgets는 null이나 빈 배열이면 기본값을 반환한다', () => {
    expect(normalizeServerHomeWidgets(null)).toEqual({
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    });
    expect(normalizeServerHomeWidgets([])).toEqual({
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    });
  });

  it('hydrateFromServer는 userChangeSeq를 올리지 않고 서버 설정을 반영하며 reloadLocal 시 로컬로 복원한다', () => {
    const prevMascotSeq = useMascotStore.getState().userChangeSeq;
    const prevWidgetSeq = useHomeWidgetsStore.getState().userChangeSeq;

    useMascotStore.getState().hydrateFromServer('akonyang');
    useHomeWidgetsStore.getState().hydrateFromServer(['cafeteria', 'search']);

    expect(useMascotStore.getState().mascotId).toBe('akonyang');
    expect(useMascotStore.getState().isServerSynced).toBe(true);
    expect(useMascotStore.getState().userChangeSeq).toBe(prevMascotSeq);

    expect(useHomeWidgetsStore.getState().enabled).toEqual([
      'cafeteria',
      'search',
    ]);
    expect(useHomeWidgetsStore.getState().isServerSynced).toBe(true);
    expect(useHomeWidgetsStore.getState().userChangeSeq).toBe(prevWidgetSeq);

    // 서버 동기화 중 사용자 변경은 userChangeSeq를 올린다
    useMascotStore.getState().setMascotId('gamduck');
    expect(useMascotStore.getState().userChangeSeq).toBe(prevMascotSeq + 1);

    // 로그아웃 시 로컬 상태로 복원되고 isServerSynced는 false로 돌아간다
    useMascotStore.getState().reloadLocal();
    useHomeWidgetsStore.getState().reloadLocal();
    expect(useMascotStore.getState().isServerSynced).toBe(false);
    expect(useMascotStore.getState().mascotId).toBe(DEFAULT_MASCOT_ID);
    expect(useHomeWidgetsStore.getState().isServerSynced).toBe(false);
  });

  it('resetWidgets 호출 시 lastActionWasReset가 true로 표시된다', () => {
    useHomeWidgetsStore.getState().hydrateFromServer(['cafeteria']);
    useHomeWidgetsStore.getState().resetWidgets();
    expect(useHomeWidgetsStore.getState().lastActionWasReset).toBe(true);
    expect(useHomeWidgetsStore.getState().enabled).toEqual(
      DEFAULT_ENABLED_WIDGETS
    );
  });

  it('enterServerSession은 초기 GET 응답 전에도 isServerSynced를 true로 전환한다', () => {
    useMascotStore.getState().enterServerSession();
    useHomeWidgetsStore.getState().enterServerSession();
    expect(useMascotStore.getState().isServerSynced).toBe(true);
    expect(useHomeWidgetsStore.getState().isServerSynced).toBe(true);
  });

  it('비활성 위젯만 이동하면 visible 순서가 같으므로 userChangeSeq를 올리지 않는다', () => {
    // search만 활성화, 나머지는 비활성화
    useHomeWidgetsStore.getState().hydrateFromServer(['search']);
    const prevSeq = useHomeWidgetsStore.getState().userChangeSeq;

    // 비활성 위젯(freshman)을 위로 이동해도 visibleWidgets(['search'])는 동일
    useHomeWidgetsStore.getState().moveWidget('freshman', 'up');
    expect(useHomeWidgetsStore.getState().userChangeSeq).toBe(prevSeq);
  });
});
