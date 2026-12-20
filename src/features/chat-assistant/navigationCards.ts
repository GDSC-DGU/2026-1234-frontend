import type {
  PlaceSummary,
  Point,
  RouteMode,
  RouteRequest,
  RouteResponse,
} from '../../shared/types/api';
import type {
  ChatCard,
  NavigationBuildingCardUi,
  NavigationRouteCardUi,
} from '../../shared/types/portal';
import type { NextCourseResponse } from '../../shared/types/timetable';
import type { ChatArtifactPayload } from '../../shared/types/ui';

const DEFAULT_MAP_CENTER: Point = { x: 1100, y: 2600 };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidRouteResponse(value: unknown): value is RouteResponse {
  if (!isRecord(value)) return false;
  if (!isRecord(value.summary)) return false;
  if (!isRecord(value.summary.from) || !isRecord(value.summary.to)) {
    return false;
  }
  return (
    typeof value.summary.from.id === 'number' &&
    typeof value.summary.from.name === 'string' &&
    typeof value.summary.to.id === 'number' &&
    typeof value.summary.to.name === 'string' &&
    Array.isArray(value.segments) &&
    Array.isArray(value.steps)
  );
}

export function isNavigationRouteCardUi(
  ui: unknown
): ui is NavigationRouteCardUi {
  if (!isRecord(ui)) return false;
  return isValidRouteResponse(ui.route);
}

export function isTimetableNextCourseCardUi(
  ui: unknown
): ui is NextCourseResponse {
  if (!isRecord(ui)) return false;
  if (typeof ui.message !== 'string' || typeof ui.now !== 'string') {
    return false;
  }
  if (ui.route !== null && ui.route !== undefined && !isValidRouteResponse(ui.route)) {
    return false;
  }
  return true;
}

export function isNavigationBuildingCardUi(
  ui: unknown
): ui is NavigationBuildingCardUi {
  if (!isRecord(ui)) return false;
  return (
    typeof ui.id === 'number' &&
    typeof ui.name === 'string' &&
    isRecord(ui.position) &&
    typeof ui.position.x === 'number' &&
    typeof ui.position.y === 'number' &&
    Array.isArray(ui.floors) &&
    Array.isArray(ui.facilities)
  );
}

export function buildPlaceSummariesFromRoute(
  route: RouteResponse,
  request?: RouteRequest,
  fallbackCenter: Point = DEFAULT_MAP_CENTER
): { fromPlace: PlaceSummary; toPlace: PlaceSummary } {
  const { summary, segments } = route;
  const firstSeg = segments[0];
  const lastSeg = segments[segments.length - 1];
  const firstPt = firstSeg?.points[0];
  const lastPt = lastSeg?.points[lastSeg.points.length - 1];

  const fromPlace: PlaceSummary = {
    id: request?.from?.placeId ?? summary.from.id,
    name: summary.from.name,
    category: 'BUILDING',
    buildingId: firstSeg?.buildingId ?? null,
    buildingName: null,
    floor: firstSeg?.floor ?? 0,
    position: firstPt ? { x: firstPt.x, y: firstPt.y } : fallbackCenter,
  };

  const toPlace: PlaceSummary = {
    id: request?.to?.placeId ?? summary.to.id,
    name: summary.to.name,
    category: 'BUILDING',
    buildingId: lastSeg?.buildingId ?? null,
    buildingName: null,
    floor: lastSeg?.floor ?? 0,
    position: lastPt ? { x: lastPt.x, y: lastPt.y } : fallbackCenter,
  };

  return { fromPlace, toPlace };
}

export function getCardsArtifactTitle(cards: ChatCard[]): string {
  const first = cards[0]?.toolName;
  if (first === 'cafeteria_get_menu') return '학식 메뉴 보기';
  if (first === 'notice_search') return '학교 공지 검색 결과 보기';
  if (first === 'notice_get_detail') return '학교 공지 상세 보기';
  if (first === 'timetable_get_next_course') return '다음 수업 안내 보기';
  return '답변 상세 카드 보기';
}

/**
 * 백엔드 MessageResponse.cards를 아티팩트 페이로드 목록으로 변환한다.
 * - navigation_find_route -> ROUTE (2D 지도 경로 패널)
 * - timetable_get_next_course (route 포함) -> ROUTE (2D 지도 경로 패널)
 * - navigation_get_building -> BUILDING (지도 + 건물 상세 패널)
 * - 그 외 포털 카드(학식·공지·경로 없는 다음 수업 안내 등) -> CARDS (포털 아티팩트 패널)
 * 우선순위(ROUTE -> BUILDING -> CARDS)로 반환해 첫 항목이 자동 오픈 대상이 된다.
 */
export function buildArtifactsFromCards(
  cards: ChatCard[] | undefined,
  messageId: number,
  fallbackCenter: Point = DEFAULT_MAP_CENTER
): ChatArtifactPayload[] {
  if (!cards || cards.length === 0) return [];

  const routeArtifacts: ChatArtifactPayload[] = [];
  const buildingArtifacts: ChatArtifactPayload[] = [];
  const portalCards: ChatCard[] = [];

  cards.forEach((card, idx) => {
    if (
      card.toolName === 'navigation_find_route' &&
      isNavigationRouteCardUi(card.ui)
    ) {
      const { fromPlace, toPlace } = buildPlaceSummariesFromRoute(
        card.ui.route,
        card.ui.request,
        fallbackCenter
      );
      const options = card.ui.request?.options;
      const mode: RouteMode =
        options?.mode === 'EASIEST' ? 'EASIEST' : 'FASTEST';

      routeArtifacts.push({
        id: `nav-route-${messageId}-${idx}`,
        kind: 'ROUTE',
        title: `${fromPlace.name} → ${toPlace.name}`,
        fromPlace,
        toPlace,
        routeResult: card.ui.route,
        mode,
        avoidRoad: Boolean(options?.avoidRoad),
        avoidStairs: Boolean(options?.avoidStairs),
      });
      return;
    }

    if (
      card.toolName === 'timetable_get_next_course' &&
      isTimetableNextCourseCardUi(card.ui) &&
      card.ui.route
    ) {
      const requestFromPlaceId = card.ui.origin?.placeId;
      const requestToPlaceId = card.ui.next?.location?.placeId ?? undefined;
      const { fromPlace, toPlace } = buildPlaceSummariesFromRoute(
        card.ui.route,
        requestFromPlaceId && requestToPlaceId
          ? {
              from: { placeId: requestFromPlaceId },
              to: { placeId: requestToPlaceId },
            }
          : undefined,
        fallbackCenter
      );
      const resolvedFromPlace: PlaceSummary = requestFromPlaceId
        ? { ...fromPlace, id: requestFromPlaceId }
        : fromPlace;
      const resolvedToPlace: PlaceSummary = requestToPlaceId
        ? { ...toPlace, id: requestToPlaceId }
        : toPlace;

      routeArtifacts.push({
        id: `timetable-next-${messageId}-${idx}`,
        kind: 'ROUTE',
        title: card.ui.next
          ? `다음 수업 · ${card.ui.next.name}`
          : `${resolvedFromPlace.name} → ${resolvedToPlace.name}`,
        fromPlace: resolvedFromPlace,
        toPlace: resolvedToPlace,
        routeResult: card.ui.route,
        mode: 'FASTEST',
        avoidRoad: false,
        avoidStairs: false,
      });
      return;
    }

    if (
      card.toolName === 'navigation_get_building' &&
      isNavigationBuildingCardUi(card.ui)
    ) {
      buildingArtifacts.push({
        id: `nav-building-${messageId}-${idx}`,
        kind: 'BUILDING',
        title: `${card.ui.name} 정보 보기`,
        buildingDetail: card.ui,
      });
      return;
    }

    portalCards.push(card);
  });

  const result: ChatArtifactPayload[] = [
    ...routeArtifacts,
    ...buildingArtifacts,
  ];

  if (portalCards.length > 0) {
    result.push({
      id: `cards-${messageId}`,
      kind: 'CARDS',
      title: getCardsArtifactTitle(portalCards),
      cards: portalCards,
    });
  }

  return result;
}
