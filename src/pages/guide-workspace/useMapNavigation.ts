import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createId,
  formatRouteReply,
} from '../../features/chat-assistant/chatReplyFormatters';
import {
  isInsideCampusMap,
  wgs84ToMapPixel,
} from '../../features/geolocation/campusCoords';
import {
  distanceToOutdoorRouteMeters,
  findAutoAdvanceStepIndex,
  isNearRouteDestination,
  isNearRouteStart,
  LIVE_TRACKING_MAX_ACCURACY_METERS,
  shouldTriggerOffRouteReroute,
} from '../../features/geolocation/routeTracking';
import { useUserLocation } from '../../features/geolocation/useUserLocation';
import {
  ApiClientError,
  calculateRoute,
  fetchBuildingDetail,
  fetchNearestPlace,
  searchPlaces,
} from '../../shared/api/apiClient';
import {
  useBuildingsQuery,
  useMapInfoQuery,
} from '../../shared/api/useMapQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../../shared/store/useWorkspaceUiStore';
import type {
  BuildingDetailResponse,
  MapInfoResponse,
  PlaceSummary,
  Point,
  RouteMode,
  RouteResponse,
  SavedRouteResponse,
  SharedRouteResponse,
} from '../../shared/types/api';
import type {
  NextCourseResponse,
  TimetableTransfer,
} from '../../shared/types/timetable';
import type { ChatArtifactPayload } from '../../shared/types/ui';
import type { ChatMessage } from '../../widgets/chat-panel/ChatPanel';
import { MOCK_SUGGESTIONS } from './constants';

const DEFAULT_MAP_INFO: MapInfoResponse = {
  imageUrl: '/api/static/map/campus.png',
  width: 3000,
  height: 5333,
  defaultCenter: { x: 1100, y: 2600 },
  minZoom: -3,
  maxZoom: 1,
};

export type AppendAssistantMessageFn = (
  text: string,
  extra?: Partial<Omit<ChatMessage, 'id' | 'role' | 'text'>>
) => void;

interface UseMapNavigationOptions {
  hasMessages: boolean;
  appendAssistantMessage: AppendAssistantMessageFn;
}

export function useMapNavigation({
  hasMessages,
  appendAssistantMessage,
}: UseMapNavigationOptions) {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const toPlace = useRouteUiStore((s) => s.toPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const mapPickTarget = useRouteUiStore((s) => s.mapPickTarget);
  const setUseMock = useRouteUiStore((s) => s.setUseMock);
  const setFromPlace = useRouteUiStore((s) => s.setFromPlace);
  const setToPlace = useRouteUiStore((s) => s.setToPlace);
  const swapPlaces = useRouteUiStore((s) => s.swapPlaces);
  const setRouteOptions = useRouteUiStore((s) => s.setRouteOptions);
  const setActiveStepIndex = useRouteUiStore((s) => s.setActiveStepIndex);
  const setMapPickTarget = useRouteUiStore((s) => s.setMapPickTarget);
  const applyRouteSelection = useRouteUiStore((s) => s.applyRouteSelection);
  const clearRouteSelection = useRouteUiStore((s) => s.clearRouteSelection);

  const artifactError = useWorkspaceUiStore((s) => s.artifactError);
  const setArtifactTitle = useWorkspaceUiStore((s) => s.setArtifactTitle);
  const setArtifactSubtitle = useWorkspaceUiStore((s) => s.setArtifactSubtitle);
  const setActiveArtifactId = useWorkspaceUiStore((s) => s.setActiveArtifactId);
  const setArtifactError = useWorkspaceUiStore((s) => s.setArtifactError);
  const registerArtifact = useWorkspaceUiStore((s) => s.registerArtifact);
  const openRouteArtifact = useWorkspaceUiStore((s) => s.openRouteArtifact);
  const openBuildingArtifact = useWorkspaceUiStore(
    (s) => s.openBuildingArtifact
  );
  const openNoticeArtifact = useWorkspaceUiStore((s) => s.openNoticeArtifact);

  const mapInfoQuery = useMapInfoQuery(useMock);
  const buildingsQuery = useBuildingsQuery(useMock);
  const mapInfo = mapInfoQuery.data ?? DEFAULT_MAP_INFO;
  const buildings = buildingsQuery.data ?? [];
  const mapLoadError = mapInfoQuery.error ?? buildingsQuery.error;

  const [routeServerError, setRouteServerError] = useState<boolean>(false);
  const [isRouteLoading, setIsRouteLoading] = useState<boolean>(false);
  const hasServerError = routeServerError || Boolean(mapLoadError);
  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingDetailResponse | null>(null);
  const [routeResult, setRouteResult] = useState<RouteResponse | null>(null);
  const [mockLandmarks, setMockLandmarks] = useState<PlaceSummary[]>([]);
  const [currentLocationPlace, setCurrentLocationPlace] =
    useState<PlaceSummary | null>(null);
  const [liveTrackingNotice, setLiveTrackingNotice] = useState<string | null>(
    null
  );

  const userLocation = useUserLocation(mapInfo);

  const requestIdRef = useRef(0);
  const locPlaceReqIdRef = useRef(0);
  const isLiveRouteOriginRef = useRef(false);
  const lastRerouteAtRef = useRef(0);
  const lastTrackedPosRef = useRef<Point | null>(null);
  const rerouteNoticeTimerRef = useRef<number | null>(null);
  const lastResolvedLocRef = useRef<{
    x: number;
    y: number;
    useMock: boolean;
    place: PlaceSummary;
  } | null>(null);

  const clearLiveTrackingNotice = useCallback(() => {
    if (rerouteNoticeTimerRef.current !== null) {
      window.clearTimeout(rerouteNoticeTimerRef.current);
      rerouteNoticeTimerRef.current = null;
    }
    setLiveTrackingNotice(null);
  }, []);

  const showLiveTrackingNotice = useCallback(
    (message: string) => {
      clearLiveTrackingNotice();
      setLiveTrackingNotice(message);
      rerouteNoticeTimerRef.current = window.setTimeout(() => {
        rerouteNoticeTimerRef.current = null;
        setLiveTrackingNotice(null);
      }, 3500);
    },
    [clearLiveTrackingNotice]
  );

  useEffect(() => {
    return () => {
      if (rerouteNoticeTimerRef.current !== null) {
        window.clearTimeout(rerouteNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!userLocation.isInsideCampus || !userLocation.pixelPosition) {
      locPlaceReqIdRef.current += 1;
      lastResolvedLocRef.current = null;
      setCurrentLocationPlace(null);
      return;
    }

    const pos = userLocation.pixelPosition;
    const prev = lastResolvedLocRef.current;
    if (
      prev &&
      prev.useMock === useMock &&
      Math.hypot(prev.x - pos.x, prev.y - pos.y) < 20
    ) {
      return;
    }

    const reqId = ++locPlaceReqIdRef.current;
    void fetchNearestPlace({
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      floor: 0,
    })
      .then((res) => {
        if (reqId !== locPlaceReqIdRef.current) return;
        lastResolvedLocRef.current = {
          x: pos.x,
          y: pos.y,
          useMock,
          place: res.place,
        };
        setCurrentLocationPlace(res.place);
      })
      .catch(() => {
        if (reqId !== locPlaceReqIdRef.current) return;
        setCurrentLocationPlace(null);
      });
  }, [userLocation.isInsideCampus, userLocation.pixelPosition, useMock]);

  const resolveCurrentLocationPlace = useCallback(
    async (options?: {
      requestIfPrompt?: boolean;
    }): Promise<PlaceSummary | null> => {
      let pos: Point | null =
        userLocation.isInsideCampus && userLocation.pixelPosition
          ? userLocation.pixelPosition
          : null;

      if (!pos && options?.requestIfPrompt) {
        const fresh = await userLocation.getFreshChatLocation({
          requestIfPrompt: true,
        });
        if (fresh) {
          const candidate = wgs84ToMapPixel(
            { lat: fresh.lat, lng: fresh.lng },
            mapInfo
          );
          if (isInsideCampusMap(candidate, mapInfo)) {
            pos = candidate;
          }
        }
      }

      if (!pos) return null;

      const prev = lastResolvedLocRef.current;
      if (
        prev &&
        prev.useMock === useMock &&
        Math.hypot(prev.x - pos.x, prev.y - pos.y) < 20
      ) {
        return prev.place;
      }
      const reqId = ++locPlaceReqIdRef.current;
      try {
        const res = await fetchNearestPlace({
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          floor: 0,
        });
        if (reqId === locPlaceReqIdRef.current) {
          lastResolvedLocRef.current = {
            x: pos.x,
            y: pos.y,
            useMock,
            place: res.place,
          };
          setCurrentLocationPlace(res.place);
        }
        return res.place;
      } catch {
        return null;
      }
    },
    [
      mapInfo,
      userLocation,
      useMock,
    ]
  );

  useEffect(() => {
    if (!useMock) {
      setMockLandmarks([]);
      return;
    }
    let cancelled = false;
    void import('../../shared/data/mockApiV1Data').then(({ MOCK_PLACES }) => {
      if (cancelled) return;
      setMockLandmarks(
        MOCK_PLACES.filter(
          (p) => p.category === 'LANDMARK' || p.category === 'ENTRANCE'
        )
      );
    });
    return () => {
      cancelled = true;
    };
  }, [useMock]);

  const landmarks: PlaceSummary[] = useMock ? mockLandmarks : [];

  const displayedArtifactError =
    artifactError ??
    (mapLoadError instanceof ApiClientError
      ? mapLoadError.message
      : mapLoadError
      ? '백엔드 서버와 연결할 수 없습니다.'
      : null);

  const bumpRequestId = useCallback(() => {
    requestIdRef.current += 1;
    setIsRouteLoading(false);
  }, []);

  const clearNavigationView = useCallback(() => {
    requestIdRef.current += 1;
    isLiveRouteOriginRef.current = false;
    lastTrackedPosRef.current = null;
    clearLiveTrackingNotice();
    setIsRouteLoading(false);
    clearRouteSelection();
    setRouteResult(null);
    setSelectedBuilding(null);
  }, [clearLiveTrackingNotice, clearRouteSelection]);

  const loadMapAndBuildings = useCallback(async () => {
    setRouteServerError(false);
    setArtifactError(null);
    const [mapRes, buildingsRes] = await Promise.all([
      mapInfoQuery.refetch(),
      buildingsQuery.refetch(),
    ]);
    return !mapRes.isError && !buildingsRes.isError;
  }, [mapInfoQuery, buildingsQuery, setArtifactError]);

  const applyRouteState = useCallback(
    (
      from: PlaceSummary,
      to: PlaceSummary,
      res: RouteResponse,
      nextMode: RouteMode,
      nextAvoidRoad: boolean,
      nextAvoidStairs: boolean,
      artifactId: string
    ) => {
      applyRouteSelection({
        from,
        to,
        mode: nextMode,
        avoidRoad: nextAvoidRoad,
        avoidStairs: nextAvoidStairs,
      });
      setRouteResult(res);
      setSelectedBuilding(null);
      openRouteArtifact({
        title: `${from.name} → ${to.name}`,
        artifactId,
      });
    },
    [applyRouteSelection, openRouteArtifact]
  );

  const handleFallbackToMock = () => {
    setUseMock(true);
    setRouteServerError(false);
    clearNavigationView();
    setActiveArtifactId(null);
    setArtifactTitle('동국대 2D 캠퍼스 지도 (Mock)');
    setArtifactError(null);
    if (hasMessages) {
      appendAssistantMessage(
        '오프라인 Mock 데이터 모드로 전환했어요. 아래 추천 질문을 누르거나 지도에서 건물을 선택해 보세요.',
        {
          suggestions: MOCK_SUGGESTIONS.slice(0, 2).map((s) => s.label),
        }
      );
    }
  };

  const handleRetryLiveServer = () => {
    const wasMock = useMock;
    setUseMock(false);
    setRouteServerError(false);
    clearNavigationView();
    setActiveArtifactId(null);
    setArtifactTitle('동국대 2D 캠퍼스 지도');
    setArtifactError(null);
    if (!wasMock) {
      void loadMapAndBuildings();
    }
  };

  const runRouteAndAnnounce = async (
    from: PlaceSummary,
    to: PlaceSummary,
    nextMode: RouteMode,
    nextAvoidRoad: boolean,
    nextAvoidStairs: boolean,
    usedDefaultOrigin = false,
    autoOpenArtifact = true,
    isLiveOrigin = false
  ) => {
    const reqId = ++requestIdRef.current;
    isLiveRouteOriginRef.current = isLiveOrigin;
    lastTrackedPosRef.current = null;
    setIsRouteLoading(true);
    setArtifactError(null);
    try {
      const res = await calculateRoute({
        from: { placeId: from.id },
        to: { placeId: to.id },
        options: {
          mode: nextMode,
          avoidRoad: nextAvoidRoad,
          avoidStairs: nextAvoidStairs,
          compare: true,
        },
      });
      if (reqId !== requestIdRef.current) return;

      const artifactId = createId('artifact');
      const payload: ChatArtifactPayload = {
        id: artifactId,
        kind: 'ROUTE',
        title: `${from.name} → ${to.name}`,
        fromPlace: from,
        toPlace: to,
        routeResult: res,
        mode: nextMode,
        avoidRoad: nextAvoidRoad,
        avoidStairs: nextAvoidStairs,
      };
      registerArtifact(payload);
      if (autoOpenArtifact) {
        applyRouteState(
          from,
          to,
          res,
          nextMode,
          nextAvoidRoad,
          nextAvoidStairs,
          artifactId
        );
      } else {
        applyRouteSelection({
          from,
          to,
          mode: nextMode,
          avoidRoad: nextAvoidRoad,
          avoidStairs: nextAvoidStairs,
        });
        setRouteResult(res);
        setSelectedBuilding(null);
      }
      appendAssistantMessage(
        formatRouteReply(
          from,
          to,
          res,
          nextMode,
          nextAvoidRoad,
          nextAvoidStairs,
          usedDefaultOrigin
        ),
        { artifact: payload }
      );
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const isConnErr =
        err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
      if (isConnErr) setRouteServerError(true);
      const errMsg =
        err instanceof ApiClientError
          ? err.message
          : '경로를 계산하는 중 문제가 발생했어요.';
      setArtifactError(errMsg);
      appendAssistantMessage(errMsg, {
        isError: true,
        canFallbackToMock: isConnErr && !useMock,
        suggestions:
          !isConnErr && (nextAvoidRoad || nextMode === 'EASIEST')
            ? [`${from.name}에서 ${to.name} 빠른 길로 알려줘`]
            : undefined,
      });
    } finally {
      if (reqId === requestIdRef.current) setIsRouteLoading(false);
    }
  };

  const handleOpenArtifact = (payload: ChatArtifactPayload) => {
    if (payload.kind === 'CARDS' && payload.cards) {
      requestIdRef.current += 1;
      setIsRouteLoading(false);
      openNoticeArtifact({
        artifactId: payload.id,
        cards: payload.cards,
        cardsTitle: payload.title,
      });
      return;
    }

    if (payload.kind === 'NOTICE') {
      requestIdRef.current += 1;
      setIsRouteLoading(false);
      openNoticeArtifact({ artifactId: payload.id });
      return;
    }

    if (
      payload.kind === 'ROUTE' &&
      payload.routeResult &&
      payload.fromPlace &&
      payload.toPlace
    ) {
      requestIdRef.current += 1;
      setIsRouteLoading(false);
      isLiveRouteOriginRef.current = Boolean(
        userLocation.isInsideCampus &&
          userLocation.pixelPosition &&
          isNearRouteStart(
            userLocation.pixelPosition,
            payload.routeResult,
            mapInfo
          )
      );
      lastTrackedPosRef.current = null;
      applyRouteState(
        payload.fromPlace,
        payload.toPlace,
        payload.routeResult,
        payload.mode ?? mode,
        payload.avoidRoad ?? avoidRoad,
        payload.avoidStairs ?? avoidStairs,
        payload.id
      );
    } else if (payload.kind === 'BUILDING' && payload.buildingDetail) {
      requestIdRef.current += 1;
      setIsRouteLoading(false);
      setSelectedBuilding(payload.buildingDetail);
      openBuildingArtifact({
        title: `${payload.buildingDetail.name} 정보`,
        artifactId: payload.id,
      });
    }
  };

  const recalculateActiveRouteIfNeeded = async (
    nextMode: RouteMode,
    nextAvoidRoad: boolean,
    nextAvoidStairs: boolean
  ) => {
    setRouteOptions({
      mode: nextMode,
      avoidRoad: nextAvoidRoad,
      avoidStairs: nextAvoidStairs,
    });
    if (!fromPlace || !toPlace) return;
    const reqId = ++requestIdRef.current;
    setIsRouteLoading(true);
    setArtifactError(null);
    try {
      const res = await calculateRoute({
        from: { placeId: fromPlace.id },
        to: { placeId: toPlace.id },
        options: {
          mode: nextMode,
          avoidRoad: nextAvoidRoad,
          avoidStairs: nextAvoidStairs,
          compare: true,
        },
      });
      if (reqId !== requestIdRef.current) return;
      setRouteResult(res);
      setActiveStepIndex(0);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    } finally {
      if (reqId === requestIdRef.current) setIsRouteLoading(false);
    }
  };

  const applyEndpointSelection = async (
    place: PlaceSummary,
    target: 'FROM' | 'TO',
    options?: { isLiveOrigin?: boolean }
  ) => {
    let nextFrom = target === 'FROM' ? place : fromPlace;
    const nextTo = target === 'TO' ? place : toPlace;
    if (target === 'FROM') {
      isLiveRouteOriginRef.current = Boolean(options?.isLiveOrigin);
      setFromPlace(place);
    } else {
      setToPlace(place);
      if (!nextFrom) {
        const reqSnapshot = requestIdRef.current;
        const locOrigin = await resolveCurrentLocationPlace();
        if (reqSnapshot !== requestIdRef.current) return;
        if (locOrigin) {
          nextFrom = locOrigin;
          isLiveRouteOriginRef.current = true;
          setFromPlace(locOrigin);
        }
      }
    }

    if (nextFrom && nextTo) {
      lastTrackedPosRef.current = null;
      await runRouteAndAnnounce(
        nextFrom,
        nextTo,
        mode,
        avoidRoad,
        avoidStairs,
        false,
        true,
        isLiveRouteOriginRef.current
      );
    } else {
      appendAssistantMessage(
        `'${place.name}'을(를) ${
          target === 'FROM' ? '출발지' : '도착지'
        }로 지정했어요. ${
          target === 'FROM' ? '도착지' : '출발지'
        }도 알려주시면 경로를 그려드릴게요!`
      );
    }
  };

  const handleUseCurrentLocationAsFrom = async () => {
    if (!userLocation.isInsideCampus || !userLocation.pixelPosition) {
      userLocation.requestLocation();
      return;
    }
    const reqId = ++requestIdRef.current;
    const locOrigin = await resolveCurrentLocationPlace();
    if (reqId !== requestIdRef.current) return;
    if (!locOrigin) {
      setArtifactError('현재 위치 인근 장소를 찾지 못했어요.');
      return;
    }
    await applyEndpointSelection(locOrigin, 'FROM', { isLiveOrigin: true });
  };

  const handleSwapPlaces = async () => {
    isLiveRouteOriginRef.current = false;
    lastTrackedPosRef.current = null;
    const { nextFrom, nextTo } = swapPlaces();
    if (nextFrom && nextTo) {
      await runRouteAndAnnounce(nextFrom, nextTo, mode, avoidRoad, avoidStairs);
    }
  };

  const handleMapPixelClick = async (x: number, y: number) => {
    const target = mapPickTarget;
    if (!target) return;
    const reqId = ++requestIdRef.current;
    setIsRouteLoading(false);
    try {
      const nearest = await fetchNearestPlace({ x, y, floor: 0 });
      if (reqId !== requestIdRef.current) return;
      setMapPickTarget(null);
      await applyEndpointSelection(nearest.place, target);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleSelectBuildingOnMap = async (buildingId: number) => {
    if (mapPickTarget) {
      const target = mapPickTarget;
      const building = buildings.find((b) => b.id === buildingId);
      setMapPickTarget(null);
      if (building) {
        await handleSetBuildingAsEndpoint(building.id, building.name, target);
      }
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsRouteLoading(false);
    try {
      const detail = await fetchBuildingDetail(buildingId);
      if (reqId !== requestIdRef.current) return;
      setSelectedBuilding(detail);
      setArtifactTitle(`${detail.name} 정보`);
      setArtifactSubtitle(null);
      setArtifactError(null);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleCloseBuildingDetail = useCallback(() => {
    setSelectedBuilding(null);
    if (routeResult) {
      const { from, to } = routeResult.summary;
      setArtifactTitle(`${from.name} → ${to.name}`);
    } else {
      setArtifactTitle(
        useMock ? '동국대 2D 캠퍼스 지도 (Mock)' : '동국대 2D 캠퍼스 지도'
      );
    }
    setArtifactSubtitle(null);
  }, [routeResult, setArtifactSubtitle, setArtifactTitle, useMock]);

  const handleSetBuildingAsEndpoint = async (
    buildingId: number,
    buildingName: string,
    target: 'FROM' | 'TO'
  ) => {
    const reqId = ++requestIdRef.current;
    setIsRouteLoading(false);
    setArtifactError(null);
    try {
      const res = await searchPlaces({ q: buildingName, limit: 20 });
      if (reqId !== requestIdRef.current) return;
      const place =
        res.items.find(
          (p) => p.buildingId === buildingId && p.name === buildingName
        ) ??
        res.items.find((p) => p.name === buildingName) ??
        res.items.find((p) => p.buildingId === buildingId && p.floor === 0) ??
        res.items.find((p) => p.buildingId === buildingId) ??
        res.items[0];
      if (!place) {
        setArtifactError('이 건물에 해당하는 장소를 찾을 수 없어요.');
        return;
      }

      await applyEndpointSelection(place, target);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof ApiClientError) setArtifactError(err.message);
    }
  };

  const handleOpenNextCourseRoute = (
    info: NextCourseResponse,
    options: { mode: RouteMode; avoidStairs: boolean }
  ): ChatArtifactPayload | null => {
    if (!info.route) return null;
    requestIdRef.current += 1;
    setIsRouteLoading(false);
    const { summary, segments } = info.route;
    const firstSeg = segments[0];
    const lastSeg = segments[segments.length - 1];
    const firstPt = firstSeg?.points[0];
    const lastPt = lastSeg?.points[lastSeg.points.length - 1];

    const from: PlaceSummary = {
      id: summary.from.id,
      name: summary.from.name,
      category: 'BUILDING',
      buildingId: firstSeg?.buildingId ?? null,
      buildingName: null,
      floor: firstSeg?.floor ?? 0,
      position: firstPt
        ? { x: firstPt.x, y: firstPt.y }
        : mapInfo.defaultCenter,
    };
    const isFloorPrecision = info.next?.location?.precision === 'FLOOR';
    const to: PlaceSummary = {
      id: summary.to.id,
      name: summary.to.name,
      category: 'BUILDING',
      buildingId: info.next?.location?.buildingId ?? lastSeg?.buildingId ?? null,
      buildingName: info.next?.location?.buildingName ?? null,
      floor: isFloorPrecision
        ? (info.next?.location?.floor ?? lastSeg?.floor ?? 0)
        : (lastSeg?.floor ?? 0),
      position: lastPt ? { x: lastPt.x, y: lastPt.y } : mapInfo.defaultCenter,
    };

    const artifactId = createId('artifact');
    const title = `${summary.from.name} → ${summary.to.name}`;
    const payload: ChatArtifactPayload = {
      id: artifactId,
      kind: 'ROUTE',
      title,
      fromPlace: from,
      toPlace: to,
      routeResult: info.route,
      mode: options.mode,
      avoidRoad: false,
      avoidStairs: options.avoidStairs,
    };
    isLiveRouteOriginRef.current = Boolean(
      userLocation.isInsideCampus &&
        userLocation.pixelPosition &&
        isNearRouteStart(userLocation.pixelPosition, info.route, mapInfo)
    );
    lastTrackedPosRef.current = null;
    registerArtifact(payload);
    applyRouteState(
      from,
      to,
      info.route,
      options.mode,
      false,
      options.avoidStairs,
      artifactId
    );
    setArtifactTitle(title);
    setArtifactSubtitle(
      info.next ? `다음 수업 · ${info.next.name}` : '다음 수업 길안내'
    );
    return payload;
  };

  // 위치 이동 시 자동 단계 진행(15m 이내) 및 현재 위치 출발 경로 이탈 시 자동 재탐색(35m 이상, 정확도 30m 이하)
  useEffect(() => {
    if (
      !routeResult ||
      !toPlace ||
      !userLocation.isInsideCampus ||
      !userLocation.pixelPosition
    ) {
      return;
    }
    if (
      userLocation.accuracyMeters === null ||
      userLocation.accuracyMeters > LIVE_TRACKING_MAX_ACCURACY_METERS
    ) {
      return;
    }

    const pos = userLocation.pixelPosition;
    const prevPos = lastTrackedPosRef.current;
    if (prevPos && prevPos.x === pos.x && prevPos.y === pos.y) {
      return;
    }
    lastTrackedPosRef.current = pos;

    const currentStepIdx = useRouteUiStore.getState().activeStepIndex ?? 0;
    const nextStepIdx = findAutoAdvanceStepIndex(
      pos,
      routeResult,
      currentStepIdx,
      mapInfo,
      userLocation.accuracyMeters
    );
    if (nextStepIdx !== null) {
      setActiveStepIndex(nextStepIdx);
    }

    const effectiveStepIdx = nextStepIdx ?? currentStepIdx;
    const isViewingIndoorStep =
      (routeResult.steps[effectiveStepIdx]?.floor ?? 0) !== 0;

    const offRouteDist = distanceToOutdoorRouteMeters(
      pos,
      routeResult,
      mapInfo
    );
    const nearDest = isNearRouteDestination(pos, routeResult, mapInfo);
    const nowMs = Date.now();
    if (
      !shouldTriggerOffRouteReroute({
        isTrackingCurrentLocation: isLiveRouteOriginRef.current,
        isInsideCampus: userLocation.isInsideCampus,
        accuracyMeters: userLocation.accuracyMeters,
        isRouteLoading,
        nowMs,
        lastRerouteAtMs: lastRerouteAtRef.current,
        offRouteDistanceMeters: offRouteDist,
        isNearDestination: nearDest,
        isViewingIndoorStep,
      })
    ) {
      return;
    }

    lastRerouteAtRef.current = nowMs;
    const reqId = ++requestIdRef.current;
    const targetTo = toPlace;
    const currentFromId = routeResult.summary.from.id;

    void (async () => {
      const locOrigin = await resolveCurrentLocationPlace();
      if (reqId !== requestIdRef.current || !locOrigin) {
        return;
      }
      if (locOrigin.id === targetTo.id) {
        const lastIdx = routeResult.steps.length - 1;
        if (lastIdx >= 0 && routeResult.steps[lastIdx]?.floor === 0) {
          setActiveStepIndex(lastIdx);
        }
        return;
      }
      if (locOrigin.id === currentFromId) {
        return;
      }

      setIsRouteLoading(true);
      setArtifactError(null);
      try {
        const res = await calculateRoute({
          from: { placeId: locOrigin.id },
          to: { placeId: targetTo.id },
          options: {
            mode,
            avoidRoad,
            avoidStairs,
            compare: true,
          },
        });
        if (reqId !== requestIdRef.current) return;
        setFromPlace(locOrigin);
        setRouteResult(res);
        setActiveStepIndex(0);
        setArtifactTitle(`${locOrigin.name} → ${targetTo.name}`);
        showLiveTrackingNotice('현재 위치 기준으로 경로를 다시 안내했어요.');
      } catch {
        // 자동 재탐색 실패 시 기존 경로를 유지한다.
      } finally {
        if (reqId === requestIdRef.current) {
          setIsRouteLoading(false);
        }
      }
    })();
  }, [
    avoidRoad,
    avoidStairs,
    isRouteLoading,
    mapInfo,
    mode,
    resolveCurrentLocationPlace,
    routeResult,
    setActiveStepIndex,
    setArtifactError,
    setArtifactTitle,
    setFromPlace,
    showLiveTrackingNotice,
    toPlace,
    userLocation.accuracyMeters,
    userLocation.isInsideCampus,
    userLocation.pixelPosition,
  ]);

  const handleOpenSavedRoute = useCallback(
    async (saved: SavedRouteResponse) => {
      const reqId = ++requestIdRef.current;
      isLiveRouteOriginRef.current = false;
      lastTrackedPosRef.current = null;
      setRouteOptions({
        mode: saved.options.mode,
        avoidRoad: saved.options.avoidRoad,
        avoidStairs: saved.options.avoidStairs,
      });
      setSelectedBuilding(null);
      setRouteResult(null);
      setFromPlace(null);
      setToPlace(null);
      setActiveStepIndex(null);
      setIsRouteLoading(true);
      setArtifactError(null);
      openRouteArtifact({
        artifactId: createId('artifact'),
        title: saved.title,
        subtitle: '저장한 경로',
      });

      try {
        const res = await calculateRoute(
          {
            from: { placeId: saved.from.id },
            to: { placeId: saved.to.id },
            options: {
              mode: saved.options.mode,
              avoidRoad: saved.options.avoidRoad,
              avoidStairs: saved.options.avoidStairs,
              compare: true,
            },
          },
          { forceLive: true }
        );
        if (reqId !== requestIdRef.current) return;
        const firstSeg = res.segments[0];
        const lastSeg = res.segments[res.segments.length - 1];
        const firstPt = firstSeg?.points[0];
        const lastPt = lastSeg?.points[lastSeg.points.length - 1];
        setFromPlace({
          id: res.summary.from.id,
          name: res.summary.from.name,
          category: 'BUILDING',
          buildingId: firstSeg?.buildingId ?? null,
          buildingName: null,
          floor: firstSeg?.floor ?? 0,
          position: firstPt
            ? { x: firstPt.x, y: firstPt.y }
            : mapInfo.defaultCenter,
        });
        setToPlace({
          id: res.summary.to.id,
          name: res.summary.to.name,
          category: 'BUILDING',
          buildingId: lastSeg?.buildingId ?? null,
          buildingName: null,
          floor: lastSeg?.floor ?? 0,
          position: lastPt
            ? { x: lastPt.x, y: lastPt.y }
            : mapInfo.defaultCenter,
        });
        setRouteResult(res);
        setActiveStepIndex(0);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setArtifactError(
          err instanceof ApiClientError
            ? err.message
            : '저장한 경로를 불러오지 못했어요.'
        );
      } finally {
        if (reqId === requestIdRef.current) {
          setIsRouteLoading(false);
        }
      }
    },
    [
      mapInfo.defaultCenter,
      openRouteArtifact,
      setActiveStepIndex,
      setArtifactError,
      setFromPlace,
      setRouteOptions,
      setToPlace,
    ]
  );

  const handleOpenSharedRoute = useCallback(
    (shared: SharedRouteResponse) => {
      requestIdRef.current += 1;
      isLiveRouteOriginRef.current = false;
      lastTrackedPosRef.current = null;
      setIsRouteLoading(false);
      setArtifactError(null);
      setSelectedBuilding(null);
      setRouteOptions({
        mode: shared.options.mode,
        avoidRoad: shared.options.avoidRoad,
        avoidStairs: shared.options.avoidStairs,
      });

      const { summary, segments } = shared.route;
      const firstSeg = segments[0];
      const lastSeg = segments[segments.length - 1];
      const firstPt = firstSeg?.points[0];
      const lastPt = lastSeg?.points[lastSeg.points.length - 1];

      setFromPlace({
        id: summary.from.id,
        name: summary.from.name,
        category: 'BUILDING',
        buildingId: firstSeg?.buildingId ?? null,
        buildingName: null,
        floor: firstSeg?.floor ?? 0,
        position: firstPt
          ? { x: firstPt.x, y: firstPt.y }
          : mapInfo.defaultCenter,
      });
      setToPlace({
        id: summary.to.id,
        name: summary.to.name,
        category: 'BUILDING',
        buildingId: lastSeg?.buildingId ?? null,
        buildingName: null,
        floor: lastSeg?.floor ?? 0,
        position: lastPt
          ? { x: lastPt.x, y: lastPt.y }
          : mapInfo.defaultCenter,
      });
      setRouteResult(shared.route);
      setActiveStepIndex(0);
      openRouteArtifact({
        artifactId: createId('artifact'),
        title: shared.title,
        subtitle: '공유받은 경로',
      });
    },
    [
      mapInfo.defaultCenter,
      openRouteArtifact,
      setActiveStepIndex,
      setArtifactError,
      setFromPlace,
      setRouteOptions,
      setToPlace,
    ]
  );

  const handleOpenTransferRoute = useCallback(
    async (transfer: TimetableTransfer, nextAvoidStairs: boolean) => {
      const fromPlaceId = transfer.fromCourse.location?.placeId;
      const toPlaceId = transfer.toCourse.location?.placeId;
      if (!fromPlaceId || !toPlaceId) return;

      const reqId = ++requestIdRef.current;
      isLiveRouteOriginRef.current = false;
      lastTrackedPosRef.current = null;
      setRouteOptions({
        mode: 'FASTEST',
        avoidRoad: false,
        avoidStairs: nextAvoidStairs,
      });
      setSelectedBuilding(null);
      setRouteResult(null);
      setFromPlace(null);
      setToPlace(null);
      setActiveStepIndex(null);
      setIsRouteLoading(true);
      setArtifactError(null);
      openRouteArtifact({
        artifactId: createId('artifact'),
        title: `${transfer.fromCourse.name} → ${transfer.toCourse.name}`,
        subtitle: `연강 이동 · 쉬는 시간 ${transfer.breakMinutes}분`,
      });

      try {
        const res = await calculateRoute(
          {
            from: { placeId: fromPlaceId },
            to: { placeId: toPlaceId },
            options: {
              mode: 'FASTEST',
              avoidRoad: false,
              avoidStairs: nextAvoidStairs,
              compare: true,
            },
          },
          { forceLive: true }
        );
        if (reqId !== requestIdRef.current) return;
        const firstSeg = res.segments[0];
        const lastSeg = res.segments[res.segments.length - 1];
        const firstPt = firstSeg?.points[0];
        const lastPt = lastSeg?.points[lastSeg.points.length - 1];
        setFromPlace({
          id: res.summary.from.id,
          name: res.summary.from.name,
          category: 'BUILDING',
          buildingId: firstSeg?.buildingId ?? null,
          buildingName: transfer.fromCourse.location?.buildingName ?? null,
          floor: firstSeg?.floor ?? 0,
          position: firstPt
            ? { x: firstPt.x, y: firstPt.y }
            : mapInfo.defaultCenter,
        });
        setToPlace({
          id: res.summary.to.id,
          name: res.summary.to.name,
          category: 'BUILDING',
          buildingId: lastSeg?.buildingId ?? null,
          buildingName: transfer.toCourse.location?.buildingName ?? null,
          floor: lastSeg?.floor ?? 0,
          position: lastPt
            ? { x: lastPt.x, y: lastPt.y }
            : mapInfo.defaultCenter,
        });
        setRouteResult(res);
        setActiveStepIndex(0);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setArtifactError(
          err instanceof ApiClientError
            ? err.message
            : '연강 이동 경로를 불러오지 못했어요.'
        );
      } finally {
        if (reqId === requestIdRef.current) {
          setIsRouteLoading(false);
        }
      }
    },
    [
      mapInfo.defaultCenter,
      openRouteArtifact,
      setActiveStepIndex,
      setArtifactError,
      setFromPlace,
      setRouteOptions,
      setToPlace,
    ]
  );

  return {
    mapInfo,
    buildings,
    landmarks,
    userLocation,
    liveTrackingNotice,
    currentLocationPlace,
    resolveCurrentLocationPlace,
    isRouteLoading,
    hasServerError,
    displayedArtifactError,
    routeResult,
    selectedBuilding,
    setSelectedBuilding,
    setRouteServerError,
    setArtifactError,
    bumpRequestId,
    clearNavigationView,
    loadMapAndBuildings,
    runRouteAndAnnounce,
    handleOpenArtifact,
    recalculateActiveRouteIfNeeded,
    applyEndpointSelection,
    handleUseCurrentLocationAsFrom,
    handleSwapPlaces,
    handleMapPixelClick,
    handleSelectBuildingOnMap,
    handleCloseBuildingDetail,
    handleSetBuildingAsEndpoint,
    handleOpenNextCourseRoute,
    handleOpenSavedRoute,
    handleOpenSharedRoute,
    handleOpenTransferRoute,
    handleFallbackToMock,
    handleRetryLiveServer,
  };
}

export type MapNavigationController = ReturnType<typeof useMapNavigation>;
