import React, { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import {
  formatDurationText,
  formatFloorLabel,
} from '../../shared/api/apiClient';
import { Icon } from '../../shared/ui/Icon';
import {
  BuildingSummary,
  MapInfoResponse,
  PlaceSummary,
  Point,
  RouteResponse,
} from '../../shared/types/api';
import { MapPickTarget } from '../../shared/types/ui';
import type { UserLocationStatus } from '../../features/geolocation/useUserLocation';
import {
  clampMapPixel,
  DEFAULT_ZOOM,
  isNearPoint,
  LABEL_HIDE_ZOOM,
  MAX_FIT_ZOOM,
  splitPolylineWithLiveProgress,
  toLatLng,
} from './map2dGeometry';
import {
  getMascotMeta,
  useMascotStore,
} from '../../features/feedback-spike/useMascotStore';
import {
  buildFallbackSvg,
  makeEl,
  makeIcon,
  makeMascotStepPinEl,
  makePinEl,
  makeUserLocationEl,
  PixelCRS,
} from './map2dHelpers';

interface Map2DViewerProps {
  mapInfo: MapInfoResponse;
  buildings: BuildingSummary[];
  /** 보조 라벨로 표시할 랜드마크/출입구 (데이터 소스는 상위에서 결정) */
  landmarks: PlaceSummary[];
  fromPlace: PlaceSummary | null;
  toPlace: PlaceSummary | null;
  routeResult: RouteResponse | null;
  activeStepIndex: number | null;
  mapPickTarget: MapPickTarget;
  selectedBuildingId: number | null;
  userLocationPosition?: Point | null;
  userLocationAccuracyPx?: number | null;
  userLocationStatus?: UserLocationStatus;
  userLocationMessage?: string | null;
  userLocationPanSeq?: number;
  onRequestUserLocation?: () => void;
  onMapPixelClick: (x: number, y: number) => void;
  onSelectStep: (stepIndex: number) => void;
  onSelectBuilding: (buildingId: number) => void;
}

export const Map2DViewer: React.FC<Map2DViewerProps> = (props) => {
  const {
    mapInfo,
    buildings,
    landmarks,
    fromPlace,
    toPlace,
    routeResult,
    activeStepIndex,
    mapPickTarget,
    selectedBuildingId,
    userLocationPosition = null,
    userLocationAccuracyPx = null,
    userLocationStatus = 'idle',
    userLocationMessage = null,
    userLocationPanSeq = 0,
    onRequestUserLocation,
  } = props;

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseGroupRef = useRef<L.LayerGroup | null>(null);
  const floorGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const markerGroupRef = useRef<L.LayerGroup | null>(null);
  const userLocGroupRef = useRef<L.LayerGroup | null>(null);
  const lastHandledPanSeqRef = useRef<number>(0);

  // Leaflet 이벤트 핸들러는 한 번만 등록되므로 최신 props는 ref로 읽는다.
  const propsRef = useRef(props);
  propsRef.current = props;

  // 단계 이동 effect가 "방금 경로가 바뀐 실행"인지 구분하기 위한 ref
  const stepRouteRef = useRef<RouteResponse | null>(null);

  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [showPlaceLabels, setShowPlaceLabels] = useState<boolean>(true);
  const [mascotPinVariant, setMascotPinVariant] = useState<'full' | 'badge'>(
    'full'
  );
  const mascotId = useMascotStore((s) => s.mascotId);
  const mascot = getMascotMeta(mascotId);

  const isZoomedOut = zoom < LABEL_HIDE_ZOOM;

  const activeStep =
    activeStepIndex !== null && routeResult
      ? routeResult.steps.find((s) => s.index === activeStepIndex) || null
      : null;
  const activeSegment =
    activeStep && routeResult
      ? routeResult.segments.find((seg) => seg.index === activeStep.segmentIndex) ||
        null
      : null;

  // 1. 지도 인스턴스 생성 (한 번만)
  useEffect(() => {
    const el = mapElRef.current;
    if (!el) return;
    const info = propsRef.current.mapInfo;

    const clampPixel = (latlng: L.LatLng) =>
      clampMapPixel(latlng, propsRef.current.mapInfo);

    const map = L.map(el, {
      crs: PixelCRS,
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 120,
      minZoom: info.minZoom,
      maxZoom: info.maxZoom,
      center: toLatLng(info.defaultCenter),
      zoom: DEFAULT_ZOOM,
    });

    // 레이어 순서: 지도 이미지 < 층 단면도 < 경로선 < 마커
    map.createPane('basePane').style.zIndex = '200';
    map.createPane('floorPane').style.zIndex = '250';

    baseGroupRef.current = L.layerGroup().addTo(map);
    floorGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    markerGroupRef.current = L.layerGroup().addTo(map);
    userLocGroupRef.current = L.layerGroup().addTo(map);

    // 드래그와 클릭 구분은 Leaflet이 처리한다 (드래그 후에는 click이 발생하지 않는다)
    map.on('click', (e: L.LeafletMouseEvent) => {
      const pt = clampPixel(e.latlng);
      propsRef.current.onMapPixelClick(pt.x, pt.y);
    });
    map.on('zoom', () => setZoom(map.getZoom()));

    // 컨테이너 크기 변화(창 크기 조절 등)에 맞춰 지도 크기를 갱신한다.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    mapRef.current = map;
    setZoom(map.getZoom());

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      baseGroupRef.current = null;
      floorGroupRef.current = null;
      routeGroupRef.current = null;
      markerGroupRef.current = null;
      userLocGroupRef.current = null;
    };
  }, []);

  // 2. 지도 이미지 / 이동 범위 / 줌 범위 (GET /map 값 반영)
  useEffect(() => {
    const map = mapRef.current;
    const group = baseGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    map.setMinZoom(mapInfo.minZoom);
    map.setMaxZoom(mapInfo.maxZoom);

    const bounds = L.latLngBounds([0, 0], [mapInfo.height, mapInfo.width]);
    map.setMaxBounds(bounds.pad(0.05));
    map.options.maxBoundsViscosity = 1;

    // 백엔드 정적 이미지가 아직 없을 때를 위한 픽셀 좌표 그리드 배경.
    // 실제 이미지가 로드되면 제거한다.
    const fallback = L.svgOverlay(
      buildFallbackSvg(mapInfo.width, mapInfo.height),
      bounds,
      { pane: 'basePane', interactive: false }
    ).addTo(group);

    const image = L.imageOverlay(mapInfo.imageUrl, bounds, {
      pane: 'basePane',
      interactive: false,
      alt: '동국대학교 2D 캠퍼스 지도',
    });
    image.on('load', () => group.removeLayer(fallback));
    image.addTo(group);
  }, [mapInfo]);

  // 3. 실내 구간 선택 시 층 단면도(floorImageUrl) 오버레이
  const floorImageUrl =
    activeSegment?.indoor && activeSegment.floorImageUrl
      ? activeSegment.floorImageUrl
      : null;
  const floorImageBounds = activeSegment?.floorImageBounds ?? null;
  const floorBoundsX = floorImageBounds?.x ?? null;
  const floorBoundsY = floorImageBounds?.y ?? null;
  const floorBoundsW = floorImageBounds?.width ?? null;
  const floorBoundsH = floorImageBounds?.height ?? null;
  const floorLabel = formatFloorLabel(activeSegment?.floor ?? 0);
  useEffect(() => {
    const group = floorGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!floorImageUrl) return;

    const hasBounds =
      floorBoundsX !== null &&
      floorBoundsY !== null &&
      floorBoundsW !== null &&
      floorBoundsH !== null &&
      floorBoundsW > 0 &&
      floorBoundsH > 0;

    // 명세 0.4: 단면도는 건물 크기 그림이므로 floorImageBounds가 있으면 해당 영역에만 겹친다.
    const bounds = hasBounds
      ? L.latLngBounds(
          [floorBoundsY, floorBoundsX],
          [floorBoundsY + floorBoundsH, floorBoundsX + floorBoundsW]
        )
      : L.latLngBounds([0, 0], [mapInfo.height, mapInfo.width]);

    const overlay = L.imageOverlay(floorImageUrl, bounds, {
      pane: 'floorPane',
      interactive: false,
      opacity: 0.88,
      alt: `실내 층 단면도 (${floorLabel})`,
    });
    overlay.on('error', () => {
      group.removeLayer(overlay);
    });
    overlay.addTo(group);
  }, [
    floorImageUrl,
    floorBoundsX,
    floorBoundsY,
    floorBoundsW,
    floorBoundsH,
    floorLabel,
    mapInfo.width,
    mapInfo.height,
  ]);

  // 4. 경로 segments 폴리라인 + 현재 단계 링 마커
  useEffect(() => {
    const group = routeGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!routeResult) return;

    routeResult.segments.forEach((seg) => {
      const isSelectedSeg = activeSegment?.index === seg.index;
      // 현재 선택된 step이 실내 구간일 때 다른 건물·다른 층 segment는 흐리게 표시
      const dim =
        Boolean(activeSegment?.indoor) &&
        (activeSegment?.buildingId !== seg.buildingId ||
          activeSegment?.floor !== seg.floor) &&
        !isSelectedSeg;
      const passedOpacity = dim ? 0.25 : 1;
      const remainingOpacity = dim ? 0.22 : 0.72;
      const color = '#222222';
      const weight = 5;

      // 온 길(실선) vs 가야할 길(점선) 분리
      let passedPts: { x: number; y: number }[] = [];
      let remainingPts: { x: number; y: number }[] = seg.points;

      if (activeSegment && activeStep) {
        if (seg.index < activeSegment.index) {
          passedPts = seg.points;
          remainingPts = [];
        } else if (seg.index === activeSegment.index) {
          const liveTarget =
            !seg.indoor &&
            userLocationStatus === 'active' &&
            userLocationPosition
              ? userLocationPosition
              : null;
          const split = splitPolylineWithLiveProgress(
            seg.points,
            activeStep.position,
            liveTarget
          );
          passedPts = split.passed;
          remainingPts = split.remaining;
        }
      }

      if (passedPts.length >= 2) {
        L.polyline(passedPts.map(toLatLng), {
          color,
          weight,
          opacity: passedOpacity,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      }

      if (remainingPts.length >= 2) {
        L.polyline(remainingPts.map(toLatLng), {
          color,
          weight,
          opacity: remainingOpacity,
          dashArray: '6 8',
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      }

      seg.points.forEach((pt) => {
        const isPassedPt =
          passedPts.length >= 2 &&
          passedPts.some((p) => p.x === pt.x && p.y === pt.y) &&
          !(
            remainingPts.length >= 2 &&
            remainingPts.some((p) => p.x === pt.x && p.y === pt.y)
          );
        const ptOpacity = isPassedPt ? passedOpacity : remainingOpacity;
        L.circleMarker(toLatLng(pt), {
          radius: 4,
          color,
          weight: 2,
          fillColor: '#ffffff',
          fillOpacity: ptOpacity,
          opacity: ptOpacity,
          interactive: false,
        }).addTo(group);
      });
    });

    if (activeStep) {
      const center = toLatLng(activeStep.position);
      L.circleMarker(center, {
        radius: 5,
        color: '#ffffff',
        weight: 2,
        fillColor: '#ef6c26',
        fillOpacity: 1,
        interactive: false,
      }).addTo(group);
    }
    // activeStep/activeSegment는 routeResult와 activeStepIndex에서 파생된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeResult, activeStepIndex, userLocationPosition, userLocationStatus]);

  // 5. 라벨 / 핀 마커
  useEffect(() => {
    const group = markerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // (A) 보조 랜드마크/출입문 라벨 (출발·도착 핀이나 건물 칩과 겹치는 위치는 숨긴다)
    if (showPlaceLabels && !isZoomedOut) {
      landmarks
        .filter(
          (p) =>
            (p.category === 'LANDMARK' || p.category === 'ENTRANCE') &&
            p.id !== fromPlace?.id &&
            p.id !== toPlace?.id &&
            !isNearPoint(p.position, fromPlace?.position, 45) &&
            !isNearPoint(p.position, toPlace?.position, 45) &&
            !buildings.some((b) => isNearPoint(p.position, b.position, 45))
        )
        .forEach((lm) => {
          L.marker(toLatLng(lm.position), {
            icon: makeIcon(makeEl('map2d-landmark-chip', lm.name), 'center'),
            interactive: false,
            keyboard: false,
            zIndexOffset: 50,
          }).addTo(group);
        });
    }

    // (B) 건물 마커: 축소 시에는 작은 점, 확대 시에는 이름 칩 (핀과 겹치면 핀 아래로 내린다)
    if (showPlaceLabels) {
      buildings.forEach((b) => {
        const isSelected = selectedBuildingId === b.id;
        const asDot = isZoomedOut && !isSelected;
        const nearEndpoint =
          !asDot &&
          (isNearPoint(b.position, fromPlace?.position, 45) ||
            isNearPoint(b.position, toPlace?.position, 45));
        const inner = asDot
          ? makeEl('map2d-building-dot')
          : makeEl(
              `map2d-building-pin ${isSelected ? 'map-pin-active' : ''}`,
              b.name
            );
        L.marker(toLatLng(b.position), {
          icon: makeIcon(inner, nearEndpoint ? 'below' : 'center'),
          title: b.name,
          alt: `${b.name} 건물 정보 보기`,
          keyboard: true,
          zIndexOffset: isSelected ? 500 : 150,
        })
          .on('click', () => propsRef.current.onSelectBuilding(b.id))
          .addTo(group);
      });
    }

    // (C) 지름길 구간 이름 배지 (기본은 경로선 위쪽, 핀과 부딪치면 아래쪽으로 회피)
    const activeStepPos =
      activeStep &&
      activeStep.action !== 'START' &&
      activeStep.action !== 'ARRIVE'
        ? activeStep.position
        : null;
    const avoidsAbove = (
      mid: { x: number; y: number },
      ref: { x: number; y: number } | null | undefined
    ) =>
      Boolean(
        ref &&
          Math.abs(ref.x - mid.x) < 60 &&
          ref.y <= mid.y + 16 &&
          ref.y >= mid.y - 65
      );

    routeResult?.segments.forEach((seg) => {
      if (!seg.isShortcut || !seg.name || seg.points.length === 0) return;
      const midIdx = Math.floor(seg.points.length / 2);
      const midPt =
        seg.points.length === 2
          ? {
              x: (seg.points[0].x + seg.points[1].x) / 2,
              y: (seg.points[0].y + seg.points[1].y) / 2,
            }
          : seg.points[midIdx];
      const placeBelow =
        avoidsAbove(midPt, fromPlace?.position) ||
        avoidsAbove(midPt, toPlace?.position) ||
        avoidsAbove(midPt, activeStepPos);
      L.marker(toLatLng(midPt), {
        icon: makeIcon(
          makeEl('map2d-shortcut-badge', `★ ${seg.name}`),
          placeBelow ? 'below' : 'above-step'
        ),
        interactive: false,
        keyboard: false,
        zIndexOffset: 450,
      }).addTo(group);
    });

    // (D) 출발지 / 도착지 핀 (이름은 마우스를 올렸을 때 툴팁으로만 보여 준다)
    if (fromPlace) {
      L.marker(toLatLng(fromPlace.position), {
        icon: makeIcon(makePinEl('pin-from'), 'above'),
        title: `출발: ${fromPlace.name}`,
        alt: `출발: ${fromPlace.name}`,
        keyboard: false,
        zIndexOffset: 600,
      }).addTo(group);
    }
    if (toPlace) {
      L.marker(toLatLng(toPlace.position), {
        icon: makeIcon(makePinEl('pin-to'), 'above'),
        title: `도착: ${toPlace.name}`,
        alt: `도착: ${toPlace.name}`,
        keyboard: false,
        zIndexOffset: 600,
      }).addTo(group);
    }

    // (E) 현재 진행 단계 캐릭터 마커 + 중간 단계 태그
    if (activeStep) {
      const stepIndex = activeStep.index;
      const mascotImgSrc =
        mascotPinVariant === 'badge'
          ? (mascot.faceSrc ?? mascot.src)
          : (mascot.guideSrc ?? mascot.src);
      L.marker(toLatLng(activeStep.position), {
        icon: makeIcon(
          makeMascotStepPinEl(
            mascotImgSrc,
            `${mascot.name} 현재 위치 (${stepIndex + 1}단계)`,
            mascotPinVariant
          ),
          mascotPinVariant === 'full' ? 'above' : 'center'
        ),
        title: `${mascot.name} · ${stepIndex + 1}단계 지점`,
        alt: `${mascot.name} 현재 위치`,
        keyboard: false,
        zIndexOffset: 680,
      })
        .on('click', () => propsRef.current.onSelectStep(stepIndex))
        .addTo(group);

      if (activeStep.action !== 'START' && activeStep.action !== 'ARRIVE') {
        L.marker(toLatLng(activeStep.position), {
          icon: makeIcon(
            makeEl('map2d-active-step-pin', `${stepIndex + 1}단계 지점`),
            'above-step'
          ),
          alt: `${stepIndex + 1}단계 지점`,
          keyboard: false,
          zIndexOffset: 700,
        })
          .on('click', () => propsRef.current.onSelectStep(stepIndex))
          .addTo(group);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    buildings,
    landmarks,
    showPlaceLabels,
    isZoomedOut,
    selectedBuildingId,
    fromPlace,
    toPlace,
    routeResult,
    activeStepIndex,
    mascotId,
    mascotPinVariant,
  ]);

  // 6. 경로 결과가 바뀌면 전체 경로가 한눈에 들어오도록 자동 맞춤
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeResult) return;
    const pts = routeResult.segments.flatMap((s) => s.points);
    if (pts.length === 0) return;
    map.fitBounds(L.latLngBounds(pts.map(toLatLng)), {
      padding: [70, 70],
      maxZoom: Math.min(mapInfo.maxZoom, MAX_FIT_ZOOM),
      animate: false,
    });
    // 경로가 바뀔 때만 맞춘다. (mapInfo 변경으로 사용자 위치를 초기화하지 않는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeResult]);

  // 7. 단계(step) 클릭 시 해당 위치로 지도 중심 이동
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeStepIndex === null || !routeResult) return;
    // 새 경로가 도착한 직후에는 위의 "전체 경로 맞춤"이 우선이므로 건너뛴다.
    if (stepRouteRef.current !== routeResult) {
      stepRouteRef.current = routeResult;
      return;
    }
    const step = routeResult.steps.find((s) => s.index === activeStepIndex);
    if (step) map.panTo(toLatLng(step.position));
  }, [activeStepIndex, routeResult]);

  // 8. 건물 선택 시(대화 또는 마커 클릭) 해당 건물 위치로 이동
  useEffect(() => {
    const map = mapRef.current;
    if (!map || selectedBuildingId === null) return;
    const building = buildings.find((b) => b.id === selectedBuildingId);
    if (building) map.panTo(toLatLng(building.position));
  }, [selectedBuildingId, buildings]);

  // 9. 현재 위치 파란 점 + 정확도 반경 원
  useEffect(() => {
    const group = userLocGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!userLocationPosition) return;

    const center = toLatLng(userLocationPosition);
    if (userLocationAccuracyPx !== null && userLocationAccuracyPx > 4) {
      L.circle(center, {
        radius: Math.min(userLocationAccuracyPx, 240),
        color: '#2563eb',
        weight: 1.5,
        opacity: 0.4,
        fillColor: '#3b82f6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(group);
    }

    L.marker(center, {
      icon: makeIcon(makeUserLocationEl(), 'center'),
      title: '현재 위치',
      alt: '현재 위치',
      interactive: false,
      keyboard: false,
      zIndexOffset: 650,
    }).addTo(group);
  }, [userLocationPosition, userLocationAccuracyPx]);

  // 10. 내 위치 버튼 클릭 시 현재 위치로 지도 중심 이동
  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !userLocationPosition ||
      userLocationPanSeq === 0 ||
      userLocationPanSeq === lastHandledPanSeqRef.current
    ) {
      return;
    }
    lastHandledPanSeqRef.current = userLocationPanSeq;
    const targetZoom = Math.min(
      mapInfo.maxZoom,
      Math.max(map.getZoom(), -0.5)
    );
    map.setView(toLatLng(userLocationPosition), targetZoom, { animate: true });
  }, [userLocationPanSeq, userLocationPosition, mapInfo.maxZoom]);

  return (
    <section className="map2d-section" aria-label="2D 캠퍼스 픽셀 좌표 지도 뷰어">
      <div
        className={`map2d-viewport ${
          mapPickTarget ? 'map2d-viewport-picking' : ''
        }`}
      >
        <div
          ref={mapElRef}
          className="map2d-leaflet"
          role="application"
          aria-label="캠퍼스 지도 (드래그로 이동, 휠로 확대·축소)"
        />

        {/* 좌상단: 간결한 범례 + 라벨 토글 */}
        <div className="map2d-float map2d-float-legend">
          <span className="legend-item">
            <span className="legend-line legend-passed" /> 온 길
          </span>
          <span className="legend-item">
            <span className="legend-line legend-remaining" /> 가야할 길
          </span>
          <label className="checkbox-option">
            <input
              type="checkbox"
              checked={showPlaceLabels}
              onChange={() => setShowPlaceLabels((prev) => !prev)}
            />
            <span>라벨</span>
          </label>
          {routeResult && activeStep && (
            <button
              type="button"
              className="map2d-mascot-pin-toggle"
              onClick={() =>
                setMascotPinVariant((prev) =>
                  prev === 'full' ? 'badge' : 'full'
                )
              }
              title="현재 위치 캐릭터 마커 모양 전환 (전신 / 원형 배지)"
            >
              핀: {mascotPinVariant === 'full' ? '전신' : '원형 배지'}
            </button>
          )}
        </div>

        {/* 우상단: 확대 / 축소 / 초기 위치 */}
        <div className="map-controls" role="group" aria-label="지도 조작">
          <button
            type="button"
            aria-label="확대"
            title="확대"
            onClick={() => mapRef.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            aria-label="축소"
            title="축소"
            onClick={() => mapRef.current?.zoomOut()}
          >
            −
          </button>
          <button
            type="button"
            className="map-reset-btn"
            aria-label="초기 위치로 이동"
            title="초기 위치"
            onClick={() =>
              mapRef.current?.setView(toLatLng(mapInfo.defaultCenter), DEFAULT_ZOOM)
            }
          >
            ↺
          </button>
          {onRequestUserLocation && (
            <button
              type="button"
              className={`map-locate-btn ${
                userLocationStatus === 'active'
                  ? 'is-active'
                  : userLocationStatus === 'locating'
                  ? 'is-locating'
                  : ''
              }`}
              aria-label="내 위치 확인"
              title="내 위치로 이동"
              onClick={onRequestUserLocation}
            >
              <Icon name="locate" size={16} />
            </button>
          )}
        </div>

        {/* 현재 위치 상태 안내 토스트 */}
        {userLocationMessage && (
          <div className="map2d-location-toast" role="status">
            {userLocationMessage}
          </div>
        )}

        {/* 좌하단: 다크 알약 배지 */}
        {routeResult && activeStep && (
          <div className="map-label">
            <Icon name="walk" size={14} />
            <span>
              {formatDurationText(routeResult.summary.totalSeconds)} ·{' '}
              {formatFloorLabel(activeStep.floor)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};