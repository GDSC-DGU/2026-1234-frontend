import React, { useEffect, useRef, useState } from 'react';
import type { UserLocationState } from '../../features/geolocation/useUserLocation';
import {
  formatDurationText,
  formatFloorLabel,
  formatStepActionLabel,
} from '../../shared/api/apiClient';
import {
  buildSharedRouteUrl,
  SavedRouteApiError,
} from '../../shared/api/savedRoutesApi';
import {
  useSavedRoutesQuery,
  useSaveRouteMutation,
  useStartShareSavedRouteMutation,
} from '../../shared/api/useSavedRoutesQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type {
  BuildingDetailResponse,
  BuildingSummary,
  MapInfoResponse,
  PlaceSummary,
  RouteResponse,
} from '../../shared/types/api';
import { Icon } from '../../shared/ui/Icon';
import { useSavedItemsStore } from '../../features/feedback-spike/useSavedItemsStore';
import { ArtifactRouteSearchBar } from '../../widgets/artifact-search/ArtifactRouteSearchBar';
import { ArtifactStepsPanel } from '../../widgets/artifact-steps/ArtifactStepsPanel';
import { BuildingDetailPanel } from '../../widgets/building-detail/BuildingDetailPanel';
import { Map2DViewer } from '../../widgets/map-2d-viewer/Map2DViewer';

interface MapArtifactPanelProps {
  currentUserId?: number | null;
  mapInfo: MapInfoResponse;
  buildings: BuildingSummary[];
  landmarks: PlaceSummary[];
  userLocation: UserLocationState;
  liveTrackingNotice?: string | null;
  currentLocationPlace: PlaceSummary | null;
  routeResult: RouteResponse | null;
  selectedBuilding: BuildingDetailResponse | null;
  hasServerError: boolean;
  displayedArtifactError: string | null;
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onCloseBuildingDetail: () => void;
  onSelectFrom: (place: PlaceSummary) => void;
  onSelectTo: (place: PlaceSummary) => void;
  onUseCurrentLocationAsFrom: () => void;
  onSwapPlaces: () => void;
  onRetryConnection: () => void;
  onFallbackToMock: () => void;
  onMapPixelClick: (x: number, y: number) => void;
  onSelectBuilding: (buildingId: number) => void;
  onSetBuildingAsEndpoint: (
    buildingId: number,
    buildingName: string,
    target: 'FROM' | 'TO'
  ) => void;
}

export const MapArtifactPanel: React.FC<MapArtifactPanelProps> = ({
  currentUserId = null,
  mapInfo,
  buildings,
  landmarks,
  userLocation,
  liveTrackingNotice = null,
  currentLocationPlace,
  routeResult,
  selectedBuilding,
  hasServerError,
  displayedArtifactError,
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onCloseBuildingDetail,
  onSelectFrom,
  onSelectTo,
  onUseCurrentLocationAsFrom,
  onSwapPlaces,
  onRetryConnection,
  onFallbackToMock,
  onMapPixelClick,
  onSelectBuilding,
  onSetBuildingAsEndpoint,
}) => {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const toPlace = useRouteUiStore((s) => s.toPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const activeStepIndex = useRouteUiStore((s) => s.activeStepIndex);
  const mapPickTarget = useRouteUiStore((s) => s.mapPickTarget);
  const setActiveStepIndex = useRouteUiStore((s) => s.setActiveStepIndex);
  const toggleMapPickTarget = useRouteUiStore((s) => s.toggleMapPickTarget);

  const isStepsSheetOpen = useWorkspaceUiStore((s) => s.isStepsSheetOpen);
  const savedItems = useSavedItemsStore((s) => s.items);
  const saveArchiveItem = useSavedItemsStore((s) => s.saveItem);
  const canUseServerSavedRoutes = currentUserId !== null && !useMock;
  const savedRoutesQuery = useSavedRoutesQuery(
    canUseServerSavedRoutes ? currentUserId : null
  );
  const saveRouteMutation = useSaveRouteMutation(currentUserId);
  const startShareMutation = useStartShareSavedRouteMutation(currentUserId);
  const [routeShareNotice, setRouteShareNotice] = useState<string | null>(null);
  const [manualShareUrl, setManualShareUrl] = useState<string | null>(null);
  const shareNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setManualShareUrl(null);
  }, [currentUserId, routeResult]);

  useEffect(() => {
    return () => {
      if (shareNoticeTimerRef.current !== null) {
        window.clearTimeout(shareNoticeTimerRef.current);
      }
    };
  }, []);

  const showShareNotice = (msg: string) => {
    setRouteShareNotice(msg);
    if (shareNoticeTimerRef.current !== null) {
      window.clearTimeout(shareNoticeTimerRef.current);
    }
    shareNoticeTimerRef.current = window.setTimeout(() => {
      setRouteShareNotice(null);
      shareNoticeTimerRef.current = null;
    }, 2400);
  };

  const matchedServerSavedRoute =
    canUseServerSavedRoutes && routeResult && fromPlace && toPlace
      ? (savedRoutesQuery.data ?? []).find(
          (r) =>
            r.from.id === fromPlace.id &&
            r.to.id === toPlace.id &&
            r.options.mode === mode &&
            r.options.avoidRoad === avoidRoad &&
            r.options.avoidStairs === avoidStairs
        ) ?? null
      : null;

  const routeSaveTitle =
    routeResult && fromPlace && toPlace
      ? `${fromPlace.name} → ${toPlace.name}`.slice(0, 100)
      : null;
  const isCurrentRouteSaved = canUseServerSavedRoutes
    ? matchedServerSavedRoute !== null
    : Boolean(
        routeSaveTitle &&
          savedItems.some(
            (it) => it.category === 'shortcut' && it.title === routeSaveTitle
          )
      );

  const handleSaveCurrentRoute = async () => {
    if (!routeResult || !fromPlace || !toPlace || !routeSaveTitle) return;
    if (!canUseServerSavedRoutes) {
      saveArchiveItem({
        category: 'shortcut',
        title: routeSaveTitle,
        summary: `${formatDurationText(
          routeResult.summary.totalSeconds
        )} · ${routeResult.summary.totalKcal} kcal`,
        prompt: `${fromPlace.name}에서 ${toPlace.name} 가는 길 알려줘`,
      });
      return;
    }
    if (matchedServerSavedRoute) {
      showShareNotice('이미 저장함에 저장된 경로예요.');
      return;
    }
    try {
      await saveRouteMutation.mutateAsync({
        from: { placeId: fromPlace.id },
        to: { placeId: toPlace.id },
        options: { mode, avoidRoad, avoidStairs },
        title: routeSaveTitle,
      });
      showShareNotice('저장함에 경로를 저장했어요.');
    } catch (err) {
      showShareNotice(
        err instanceof SavedRouteApiError
          ? err.message
          : '경로를 저장하지 못했어요.'
      );
    }
  };

  const handleShareCurrentRoute = async () => {
    if (!canUseServerSavedRoutes || !routeResult || !fromPlace || !toPlace) {
      return;
    }
    let shareUrl: string;
    try {
      const saved =
        matchedServerSavedRoute ??
        (await saveRouteMutation.mutateAsync({
          from: { placeId: fromPlace.id },
          to: { placeId: toPlace.id },
          options: { mode, avoidRoad, avoidStairs },
          title: routeSaveTitle,
        }));
      const shared = saved.shareToken
        ? saved
        : await startShareMutation.mutateAsync(saved.id);
      if (!shared.shareToken) return;
      shareUrl = buildSharedRouteUrl(shared.shareToken);
    } catch (err) {
      showShareNotice(
        err instanceof SavedRouteApiError
          ? err.message
          : '공유 링크를 만들지 못했어요.'
      );
      return;
    }

    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setManualShareUrl(null);
      showShareNotice('공유 링크를 복사했어요.');
    } else {
      setManualShareUrl(shareUrl);
    }
  };
  const isSearchOpen = useWorkspaceUiStore((s) => s.isSearchOpen);
  const artifactTitle = useWorkspaceUiStore((s) => s.artifactTitle);
  const artifactSubtitle = useWorkspaceUiStore((s) => s.artifactSubtitle);
  const setIsStepsSheetOpen = useWorkspaceUiStore((s) => s.setIsStepsSheetOpen);
  const toggleSearchOpen = useWorkspaceUiStore((s) => s.toggleSearchOpen);

  const swipeStartXRef = useRef<number | null>(null);
  const [isSidePanelCollapsed, setIsSidePanelCollapsed] = useState(false);

  const hasSideContent = Boolean(
    selectedBuilding || (routeResult && fromPlace && toPlace)
  );

  // 새 경로가 뜨거나 건물을 새로 선택하면 접혀 있던 우측 안내 패널을 자동으로 연다
  useEffect(() => {
    if (selectedBuilding || routeResult) {
      setIsSidePanelCollapsed(false);
    }
  }, [selectedBuilding, routeResult]);

  // 지도 패널을 처음 열 때 위치 권한을 자동 요청한다
  const { ensureLocationRequested } = userLocation;
  useEffect(() => {
    ensureLocationRequested();
  }, [ensureLocationRequested]);

  const totalSteps = routeResult?.steps.length ?? 0;
  const safeStepIndex =
    activeStepIndex !== null &&
    activeStepIndex >= 0 &&
    activeStepIndex < totalSteps
      ? activeStepIndex
      : 0;
  const activeStep =
    routeResult && totalSteps > 0 ? routeResult.steps[safeStepIndex] : null;

  const moveActiveStep = (nextIndex: number) => {
    if (totalSteps === 0) return;
    setActiveStepIndex(Math.max(0, Math.min(totalSteps - 1, nextIndex)));
  };

  return (
    <aside
      className="artifact artifact-map"
      aria-label="캠퍼스 지도 및 길안내 아티팩트"
    >
      <header className="artifact-header">
        <div className="artifact-header-lead">
          {onToggleChatCollapsed && (
            <button
              type="button"
              className={
                isChatCollapsed
                  ? 'desktop-chat-toggle collapsed'
                  : 'desktop-chat-toggle'
              }
              onClick={onToggleChatCollapsed}
              aria-pressed={isChatCollapsed}
              aria-label={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              title={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
            >
              <Icon name="panelLeft" size={16} />
              {isChatCollapsed && <span>대화 열기</span>}
            </button>
          )}
          <div className="artifact-header-title">
            {artifactSubtitle && (
              <span className="artifact-header-subtitle">
                {artifactSubtitle}
              </span>
            )}
            <h2>{artifactTitle}</h2>
          </div>
        </div>

        <div className="artifact-header-actions">
          <button
            type="button"
            className={
              isSearchOpen
                ? 'header-search-toggle active'
                : 'header-search-toggle'
            }
            onClick={() => toggleSearchOpen()}
            aria-expanded={isSearchOpen}
            aria-label="출발·도착 검색"
            title="출발·도착 직접 검색"
          >
            <Icon name="search" size={15} />
            <span>검색</span>
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="지도 닫기"
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="artifact-map-stage">
        <div className="artifact-top-controls">
          <div
            className={
              isSearchOpen
                ? 'artifact-search-slot is-open'
                : 'artifact-search-slot'
            }
          >
            <ArtifactRouteSearchBar
              fromPlace={fromPlace}
              toPlace={toPlace}
              onSelectFrom={onSelectFrom}
              onSelectTo={onSelectTo}
              onSwapPlaces={onSwapPlaces}
            />
          </div>

          <div className="artifact-pick-bar">
            <span className="artifact-pick-hint">
              {mapPickTarget
                ? `지도를 클릭하면 ${
                    mapPickTarget === 'FROM' ? '출발지' : '도착지'
                  }가 지정됩니다.`
                : userLocation.isInsideCampus && currentLocationPlace
                ? routeResult
                  ? `현재 위치 · ${currentLocationPlace.name} 인근`
                  : `현재 위치(${currentLocationPlace.name} 인근) 기준 · 도착지를 고르면 바로 안내해요.`
                : '지도에서 건물을 누르거나 출발·도착을 찍어보세요.'}
            </span>
            <div className="artifact-pick-buttons">
              {userLocation.isInsideCampus && (
                <button
                  type="button"
                  className={
                    currentLocationPlace &&
                    fromPlace?.id === currentLocationPlace.id
                      ? 'pick-pill active'
                      : 'pick-pill'
                  }
                  onClick={onUseCurrentLocationAsFrom}
                >
                  현위치 출발
                </button>
              )}
              <button
                type="button"
                className={
                  mapPickTarget === 'FROM' ? 'pick-pill active' : 'pick-pill'
                }
                onClick={() => toggleMapPickTarget('FROM')}
              >
                출발 찍기
              </button>
              <button
                type="button"
                className={
                  mapPickTarget === 'TO' ? 'pick-pill active' : 'pick-pill'
                }
                onClick={() => toggleMapPickTarget('TO')}
              >
                도착 찍기
              </button>
              {routeSaveTitle && routeResult && (
                <>
                  <button
                    type="button"
                    disabled={saveRouteMutation.isPending}
                    className={
                      isCurrentRouteSaved ? 'pick-pill active' : 'pick-pill'
                    }
                    onClick={() => void handleSaveCurrentRoute()}
                  >
                    {saveRouteMutation.isPending
                      ? '저장 중...'
                      : isCurrentRouteSaved
                      ? '저장됨'
                      : '경로 저장'}
                  </button>
                  {canUseServerSavedRoutes && (
                    <button
                      type="button"
                      disabled={
                        saveRouteMutation.isPending ||
                        startShareMutation.isPending
                      }
                      className={
                        matchedServerSavedRoute?.shareToken
                          ? 'pick-pill active'
                          : 'pick-pill'
                      }
                      onClick={() => void handleShareCurrentRoute()}
                    >
                      {startShareMutation.isPending
                        ? '공유 중...'
                        : matchedServerSavedRoute?.shareToken
                        ? '링크 복사'
                        : '링크 공유'}
                    </button>
                  )}
                </>
              )}
              {hasSideContent && (
                <button
                  type="button"
                  className={
                    isSidePanelCollapsed
                      ? 'pick-pill side-panel-toggle-btn active'
                      : 'pick-pill side-panel-toggle-btn'
                  }
                  onClick={() => setIsSidePanelCollapsed((prev) => !prev)}
                  aria-expanded={!isSidePanelCollapsed}
                >
                  {isSidePanelCollapsed
                    ? selectedBuilding
                      ? '건물 정보'
                      : '경로 안내'
                    : '안내 접기'}
                </button>
              )}
            </div>
          </div>

          {manualShareUrl && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-sidebar px-3 py-2">
              <span className="shrink-0 text-[11px] font-semibold text-ink">
                공유 링크
              </span>
              <input
                type="text"
                readOnly
                value={manualShareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="생성된 공유 링크 주소"
                className="min-w-0 flex-1 border-0 bg-paper px-2 py-1 text-xs text-ink outline-none"
              />
              <button
                type="button"
                onClick={() => setManualShareUrl(null)}
                aria-label="공유 링크 닫기"
                className="shrink-0 rounded-md border-0 bg-paper px-2 py-1 text-[11px] font-semibold text-[#555] hover:bg-[#f0f0ee] hover:text-ink"
              >
                닫기
              </button>
            </div>
          )}
        </div>

        {(hasServerError || displayedArtifactError) && (
          <div className="artifact-error-banner" role="alert">
            <div className="artifact-error-copy">
              <strong>
                {displayedArtifactError ||
                  '실서버(/api/v1)에 연결할 수 없습니다.'}
              </strong>
              {hasServerError && !useMock && (
                <span>
                  서버 연결 상태를 확인하거나 Mock 데이터로 미리 볼 수 있어요.
                </span>
              )}
            </div>
            {hasServerError && (
              <div className="artifact-error-actions">
                <button
                  type="button"
                  className="retry-btn"
                  onClick={onRetryConnection}
                >
                  다시 연결
                </button>
                {!useMock && (
                  <button
                    type="button"
                    className="fallback-mock-btn"
                    onClick={onFallbackToMock}
                  >
                    Mock 데이터로 보기
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div
          className={
            !hasSideContent || isSidePanelCollapsed
              ? 'artifact-map-workspace side-collapsed'
              : 'artifact-map-workspace'
          }
        >
          <section className="artifact-map-card" aria-label="캠퍼스 지도">
            <div className="artifact-map-wrap">
              {mapPickTarget && (
                <div className="map-pick-floating-hint" role="status">
                  지도를 클릭하면{' '}
                  <strong>
                    {mapPickTarget === 'FROM' ? '출발지' : '도착지'}
                  </strong>
                  가 지정됩니다
                </div>
              )}
              <Map2DViewer
                mapInfo={mapInfo}
                buildings={buildings}
                landmarks={landmarks}
                fromPlace={fromPlace}
                toPlace={toPlace}
                routeResult={routeResult}
                activeStepIndex={activeStepIndex}
                mapPickTarget={mapPickTarget}
                selectedBuildingId={selectedBuilding?.id ?? null}
                userLocationPosition={userLocation.pixelPosition}
                userLocationAccuracyPx={userLocation.accuracyPx}
                userLocationStatus={userLocation.status}
                userLocationMessage={
                  routeShareNotice ??
                  liveTrackingNotice ??
                  userLocation.statusMessage
                }
                userLocationPanSeq={userLocation.panRequestSeq}
                onRequestUserLocation={userLocation.requestLocation}
                onMapPixelClick={onMapPixelClick}
                onSelectStep={(idx) => setActiveStepIndex(idx)}
                onSelectBuilding={onSelectBuilding}
              />
            </div>
          </section>

          {hasSideContent && (
            <section
              className="artifact-side-column"
              aria-label={selectedBuilding ? '건물 상세 정보' : '경로 단계 안내'}
            >
              {selectedBuilding ? (
                <BuildingDetailPanel
                  building={selectedBuilding}
                  onClose={onCloseBuildingDetail}
                  onSetAsFrom={(id, name) =>
                    onSetBuildingAsEndpoint(id, name, 'FROM')
                  }
                  onSetAsTo={(id, name) =>
                    onSetBuildingAsEndpoint(id, name, 'TO')
                  }
                />
              ) : routeResult && fromPlace && toPlace ? (
                <ArtifactStepsPanel
                  routeResult={routeResult}
                  activeStepIndex={safeStepIndex}
                  onSelectStep={(idx) => setActiveStepIndex(idx)}
                  onCloseSheet={() => setIsSidePanelCollapsed(true)}
                />
              ) : null}
            </section>
          )}
        </div>

        <div className="artifact-compact-bottom">
          {selectedBuilding ? (
            <BuildingDetailPanel
              building={selectedBuilding}
              onClose={onCloseBuildingDetail}
              onSetAsFrom={(id, name) =>
                onSetBuildingAsEndpoint(id, name, 'FROM')
              }
              onSetAsTo={(id, name) => onSetBuildingAsEndpoint(id, name, 'TO')}
            />
          ) : routeResult && fromPlace && toPlace ? (
            isStepsSheetOpen ? (
              <div className="route-steps-sheet">
                <ArtifactStepsPanel
                  routeResult={routeResult}
                  activeStepIndex={safeStepIndex}
                  onSelectStep={(idx) => setActiveStepIndex(idx)}
                  onCloseSheet={() => setIsStepsSheetOpen(false)}
                />
              </div>
            ) : (
              <div className="route-summary">
                <div
                  className="route-step-carousel"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft')
                      moveActiveStep(safeStepIndex - 1);
                    if (e.key === 'ArrowRight')
                      moveActiveStep(safeStepIndex + 1);
                  }}
                  onPointerDown={(e) => {
                    swipeStartXRef.current = e.clientX;
                  }}
                  onPointerUp={(e) => {
                    if (swipeStartXRef.current === null) return;
                    const delta = e.clientX - swipeStartXRef.current;
                    swipeStartXRef.current = null;
                    if (Math.abs(delta) < 36) return;
                    moveActiveStep(
                      delta < 0 ? safeStepIndex + 1 : safeStepIndex - 1
                    );
                  }}
                  onPointerCancel={() => {
                    swipeStartXRef.current = null;
                  }}
                >
                  <button
                    type="button"
                    className="carousel-arrow-btn carousel-arrow-btn-prev"
                    disabled={safeStepIndex <= 0}
                    onClick={() => moveActiveStep(safeStepIndex - 1)}
                    aria-label="이전 이동 단계"
                  >
                    <Icon name="arrow" size={19} strokeWidth={2.5} />
                  </button>

                  <div className="route-title route-step-card-body">
                    <span className="route-number">
                      {String(safeStepIndex + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <strong>
                        {activeStep
                          ? activeStep.text
                          : `${fromPlace.name}에서 ${toPlace.name}까지`}
                      </strong>
                      <p>
                        {activeStep
                          ? `${formatStepActionLabel(
                              activeStep.action
                            )} · ${formatFloorLabel(activeStep.floor)}${
                              activeStep.seconds
                                ? ` · ${formatDurationText(activeStep.seconds)}`
                                : ''
                            } · ${safeStepIndex + 1}/${totalSteps}`
                          : mode === 'EASIEST'
                          ? '칼로리가 적게 드는 편한 경로'
                          : '가장 빠른 추천 경로'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="carousel-arrow-btn"
                    disabled={safeStepIndex >= totalSteps - 1}
                    onClick={() => moveActiveStep(safeStepIndex + 1)}
                    aria-label="다음 이동 단계"
                  >
                    <Icon name="arrow" size={19} strokeWidth={2.5} />
                  </button>
                </div>

                <div className="route-meta">
                  <span>
                    <Icon name="walk" size={17} />{' '}
                    {routeResult.summary.totalKcal} kcal
                  </span>
                  <span>
                    <Icon name="clock" size={17} />{' '}
                    {formatDurationText(routeResult.summary.totalSeconds)}
                  </span>
                  <span>
                    {routeResult.summary.usesShortcut &&
                    routeResult.summary.savedSeconds
                      ? `★ ${formatDurationText(
                          routeResult.summary.savedSeconds
                        )} 단축`
                      : routeResult.summary.floorChanges > 0
                      ? `실내 이동 ${routeResult.summary.floorChanges}회`
                      : '실외 이동'}
                  </span>
                </div>

                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setIsStepsSheetOpen(true)}
                  aria-expanded="false"
                >
                  단계별 안내 보기 ({totalSteps}단계) ▴
                </button>
              </div>
            )
          ) : (
            <div className="route-summary route-summary-idle">
              <p>
                지도 위 건물을 선택해 상세 정보를 확인하거나, 대화창에 출발·도착지를
                입력해 경로를 띄워보세요.
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
