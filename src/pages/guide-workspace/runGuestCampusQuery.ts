import {
  buildPortalReply,
  createId,
  formatBuildingReply,
} from '../../features/chat-assistant/chatReplyFormatters';
import {
  parseCampusQuery,
  resolveBuildingByQuery,
  resolvePlaceByQuery,
} from '../../features/chat-assistant/parseCampusQuery';
import { isCurrentLocationPlaceQuery } from '../../features/geolocation/chatLocation';
import {
  ApiClientError,
  fetchBuildingDetail,
  formatFloorLabel,
} from '../../shared/api/apiClient';
import type {
  BuildingDetailResponse,
  PlaceSummary,
  RouteMode,
} from '../../shared/types/api';
import type { ChatArtifactPayload } from '../../shared/types/ui';
import {
  isMobileViewport,
  LIVE_SUGGESTIONS,
  MOCK_SUGGESTIONS,
} from './constants';
import type {
  AppendAssistantMessageFn,
  MapNavigationController,
} from './useMapNavigation';

export interface RunGuestCampusQueryContext {
  text: string;
  useMock: boolean;
  fromPlace: PlaceSummary | null;
  mode: RouteMode;
  avoidRoad: boolean;
  avoidStairs: boolean;
  isStale: () => boolean;
  setIsLoading: (loading: boolean) => void;
  setArtifactError: (error: string | null) => void;
  registerArtifact: (artifact: ChatArtifactPayload) => void;
  openBuildingArtifact: (opts: { title: string; artifactId: string }) => void;
  openNoticeArtifact: (opts?: { artifactId?: string }) => void;
  appendAssistantMessage: AppendAssistantMessageFn;
  mapNav: MapNavigationController;
}

function presentBuildingDetail(
  detail: BuildingDetailResponse,
  suggestionTargetName: string,
  ctx: Pick<
    RunGuestCampusQueryContext,
    | 'registerArtifact'
    | 'openBuildingArtifact'
    | 'appendAssistantMessage'
    | 'mapNav'
  >
) {
  const artifactId = createId('artifact');
  const payload: ChatArtifactPayload = {
    id: artifactId,
    kind: 'BUILDING',
    title: `${detail.name} 정보 보기`,
    buildingDetail: detail,
  };
  ctx.registerArtifact(payload);
  ctx.mapNav.setSelectedBuilding(detail);
  if (!isMobileViewport()) {
    ctx.openBuildingArtifact({
      title: `${detail.name} 정보`,
      artifactId,
    });
  }
  ctx.appendAssistantMessage(formatBuildingReply(detail), {
    artifact: payload,
    suggestions: [`정문에서 ${suggestionTargetName} 가는 길 알려줘`],
  });
}

export async function runGuestCampusQuery(
  ctx: RunGuestCampusQueryContext
): Promise<void> {
  const {
    text,
    useMock,
    fromPlace,
    mode,
    avoidRoad,
    avoidStairs,
    isStale,
    setIsLoading,
    setArtifactError,
    registerArtifact,
    openNoticeArtifact,
    appendAssistantMessage,
    mapNav,
  } = ctx;

  const intent = parseCampusQuery(text, mapNav.buildings);

  if (intent.kind === 'PORTAL_INFO') {
    const reply = buildPortalReply(intent.topic);
    if (
      intent.topic === 'NOTICE' ||
      intent.topic === 'CAFETERIA' ||
      intent.topic === 'LIBRARY'
    ) {
      const artifactId = createId('artifact');
      const noticePayload: ChatArtifactPayload = {
        id: artifactId,
        kind: 'NOTICE',
        title: '학사 공지 · 캠퍼스 안내 보기',
      };
      registerArtifact(noticePayload);
      if (!isMobileViewport()) {
        openNoticeArtifact({ artifactId });
      }
      appendAssistantMessage(reply.text, {
        artifact: noticePayload,
        suggestions: reply.suggestions,
      });
    } else {
      appendAssistantMessage(reply.text, { suggestions: reply.suggestions });
    }
    return;
  }

  if (intent.kind === 'ROUTE') {
    const nextMode = intent.mode ?? mode;
    const nextAvoidRoad = intent.avoidRoad ?? avoidRoad;
    setIsLoading(true);
    try {
      let resolvedFrom: PlaceSummary | null = null;
      let usedDefaultOrigin = false;
      let isLiveOrigin = false;
      const wantsCurrentLocFrom = Boolean(
        intent.fromQuery && isCurrentLocationPlaceQuery(intent.fromQuery)
      );

      const resolvedToPromise = resolvePlaceByQuery(intent.toQuery);
      if (wantsCurrentLocFrom) {
        resolvedFrom = await mapNav.resolveCurrentLocationPlace({
          requestIfPrompt: true,
        });
        isLiveOrigin = Boolean(resolvedFrom);
      } else if (intent.fromQuery) {
        resolvedFrom = await resolvePlaceByQuery(intent.fromQuery);
      } else {
        // 출발지가 생략된 새 질의에서는 이전 경로의 fromPlace보다 현재 위치를 최우선으로 사용한다.
        const currentLocOrigin = await mapNav.resolveCurrentLocationPlace({
          requestIfPrompt: true,
        });
        if (currentLocOrigin) {
          resolvedFrom = currentLocOrigin;
          isLiveOrigin = true;
        } else if (fromPlace) {
          resolvedFrom = fromPlace;
        } else {
          usedDefaultOrigin = true;
          resolvedFrom = await resolvePlaceByQuery('정문');
        }
      }
      const resolvedTo = await resolvedToPromise;
      if (isStale()) return;

      if (wantsCurrentLocFrom && !resolvedFrom) {
        appendAssistantMessage(
          '현재 위치를 확인할 수 없어요. 브라우저 위치 권한을 허용하거나 출발할 장소(예: 정문)를 함께 알려주세요.',
          {
            isError: true,
            suggestions: (useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS)
              .slice(0, 2)
              .map((s) => s.label),
          }
        );
        return;
      }

      if (!resolvedFrom || !resolvedTo) {
        const missing = !resolvedFrom
          ? intent.fromQuery || '출발지'
          : intent.toQuery;
        appendAssistantMessage(
          `'${missing}'에 해당하는 장소를 찾지 못했어요. 건물 이름이나 층을 확인해서 다시 물어봐 주세요.`,
          {
            isError: true,
            suggestions: (useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS)
              .slice(0, 2)
              .map((s) => s.label),
          }
        );
        return;
      }

      await mapNav.runRouteAndAnnounce(
        resolvedFrom,
        resolvedTo,
        nextMode,
        nextAvoidRoad,
        avoidStairs,
        usedDefaultOrigin,
        !isMobileViewport(),
        isLiveOrigin
      );
    } catch (err) {
      if (isStale()) return;
      const isConnErr =
        err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
      if (isConnErr) mapNav.setRouteServerError(true);
      const msg =
        err instanceof ApiClientError
          ? err.message
          : '서버와 통신하지 못했어요. 백엔드 서버 상태를 확인해 주세요.';
      setArtifactError(msg);
      appendAssistantMessage(msg, {
        isError: true,
        canFallbackToMock: !useMock,
      });
    } finally {
      if (!isStale()) {
        setIsLoading(false);
      }
    }
    return;
  }

  setIsLoading(true);
  try {
    if (
      isCurrentLocationPlaceQuery(intent.query) ||
      /(?:현재\s*위치|현\s*위치|내\s*위치|지금\s*어디|나\s*어디|내가\s*어디|어디야)/.test(
        text
      )
    ) {
      const currentLoc = await mapNav.resolveCurrentLocationPlace({
        requestIfPrompt: true,
      });
      if (isStale()) return;
      if (currentLoc) {
        appendAssistantMessage(
          `현재 위치는 '${currentLoc.name}' 인근으로 확인돼요. 도착지를 말씀해 주시면 바로 길안내를 도와드릴게요!`,
          {
            suggestions: [
              '현재 위치에서 혜화관 가는 길 알려줘',
              '현재 위치에서 신공학관 가는 길 알려줘',
            ],
          }
        );
      } else {
        appendAssistantMessage(
          '현재 위치를 확인할 수 없어요. 브라우저 위치 권한을 허용하고 캠퍼스 안에서 다시 시도해 주세요.',
          { isError: true }
        );
      }
      return;
    }

    const matchedBuilding = resolveBuildingByQuery(
      intent.query,
      mapNav.buildings
    );
    if (matchedBuilding) {
      const detail = await fetchBuildingDetail(matchedBuilding.id);
      if (isStale()) return;
      presentBuildingDetail(detail, detail.name, ctx);
      return;
    }

    const place = await resolvePlaceByQuery(intent.query);
    if (isStale()) return;
    if (place && place.buildingId !== null) {
      const detail = await fetchBuildingDetail(place.buildingId);
      if (isStale()) return;
      presentBuildingDetail(detail, place.name, ctx);
      return;
    }

    if (place) {
      appendAssistantMessage(
        `'${place.name}'은(는) 교내 주요 지점(${formatFloorLabel(
          place.floor
        )})이에요. 어디로 이동할지 함께 말씀해 주세요!`,
        {
          suggestions: [
            `${place.name}에서 신공학관 3층 가는 길`,
            `정문에서 ${place.name} 가는 길`,
          ],
        }
      );
      return;
    }

    appendAssistantMessage(
      `'${text}'에 맞는 장소나 경로를 찾지 못했어요. 출발지·도착지나 건물 이름을 포함해 질문해 보세요.`,
      {
        suggestions: (useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS).map(
          (s) => s.label
        ),
      }
    );
  } catch (err) {
    if (isStale()) return;
    const isConnErr =
      err instanceof ApiClientError && err.code === 'INTERNAL_ERROR';
    if (isConnErr) mapNav.setRouteServerError(true);
    const msg =
      err instanceof ApiClientError
        ? err.message
        : '서버와 통신하는 중 오류가 발생했어요.';
    setArtifactError(msg);
    appendAssistantMessage(msg, {
      isError: true,
      canFallbackToMock: !useMock,
    });
  } finally {
    if (!isStale()) {
      setIsLoading(false);
    }
  }
}
