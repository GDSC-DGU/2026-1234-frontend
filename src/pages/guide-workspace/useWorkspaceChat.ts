import { useCallback, useEffect, useRef, useState } from 'react';
import { createId } from '../../features/chat-assistant/chatReplyFormatters';
import { buildArtifactsFromCards } from '../../features/chat-assistant/navigationCards';
import { shouldRequestLocationForChatQuery } from '../../features/geolocation/chatLocation';
import {
  createConversation,
  fetchConversationDetail,
  fetchUsageGuide,
  PortalApiError,
  sendConversationMessage,
} from '../../shared/api/portalApi';
import { fetchNextCourse } from '../../shared/api/timetableApi';
import {
  flattenConversationPages,
  invalidateConversationsCache,
  prependConversationCache,
  useConversationsQuery,
  useDeleteConversationMutation,
} from '../../shared/api/usePortalQueries';
import { useRouteUiStore } from '../../shared/store/useRouteUiStore';
import {
  DEFAULT_ARTIFACT_TITLE,
  useWorkspaceUiStore,
} from '../../shared/store/useWorkspaceUiStore';
import type { Point } from '../../shared/types/api';
import type { MessageResponse, UserResponse } from '../../shared/types/portal';
import type { NavSectionKey } from '../../shared/types/ui';
import type { ChatMessage } from '../../widgets/chat-panel/ChatPanel';
import { isMobileViewport, USAGE_GUIDE_PROMPT } from './constants';
import { runGuestCampusQuery } from './runGuestCampusQuery';
import type {
  AppendAssistantMessageFn,
  MapNavigationController,
} from './useMapNavigation';

const MESSAGES_PAGE_SIZE = 30;

function mapServerMessage(
  msg: MessageResponse,
  fallbackCenter?: Point
): ChatMessage {
  const artifacts = buildArtifactsFromCards(msg.cards, msg.id, fallbackCenter);
  return {
    id: `srv-${msg.id}`,
    role: msg.role,
    text: msg.content,
    artifact: artifacts[0],
    artifacts: artifacts.length > 1 ? artifacts : undefined,
  };
}

interface UseWorkspaceChatOptions {
  currentUser: UserResponse | null;
  updateRemainingToday: (userId: number, count: number) => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  appendAssistantMessage: AppendAssistantMessageFn;
  setIsLoading: (loading: boolean) => void;
  mapNav: MapNavigationController;
}

export function useWorkspaceChat({
  currentUser,
  updateRemainingToday,
  setMessages,
  appendAssistantMessage,
  setIsLoading,
  mapNav,
}: UseWorkspaceChatOptions) {
  const useMock = useRouteUiStore((s) => s.useMock);
  const fromPlace = useRouteUiStore((s) => s.fromPlace);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);

  const setActiveSection = useWorkspaceUiStore((s) => s.setActiveSection);
  const setArtifact = useWorkspaceUiStore((s) => s.setArtifact);
  const setIsStepsSheetOpen = useWorkspaceUiStore((s) => s.setIsStepsSheetOpen);
  const setIsDesktopChatCollapsed = useWorkspaceUiStore(
    (s) => s.setIsDesktopChatCollapsed
  );
  const setArtifactTitle = useWorkspaceUiStore((s) => s.setArtifactTitle);
  const setArtifactError = useWorkspaceUiStore((s) => s.setArtifactError);
  const registerArtifact = useWorkspaceUiStore((s) => s.registerArtifact);
  const openBuildingArtifact = useWorkspaceUiStore(
    (s) => s.openBuildingArtifact
  );
  const openNoticeArtifact = useWorkspaceUiStore((s) => s.openNoticeArtifact);
  const openTimetableArtifact = useWorkspaceUiStore(
    (s) => s.openTimetableArtifact
  );
  const openArchiveArtifact = useWorkspaceUiStore((s) => s.openArchiveArtifact);
  const openFreshmanArtifact = useWorkspaceUiStore(
    (s) => s.openFreshmanArtifact
  );
  const openMyPageArtifact = useWorkspaceUiStore((s) => s.openMyPageArtifact);
  const clearActiveArtifactView = useWorkspaceUiStore(
    (s) => s.clearActiveArtifactView
  );

  const [activeConversationId, setActiveConversationId] = useState<
    number | null
  >(null);
  const [isLoadingConversation, setIsLoadingConversation] =
    useState<boolean>(false);
  const [hasMoreMessages, setHasMoreMessages] = useState<boolean>(false);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] =
    useState<boolean>(false);
  const [olderMessagesError, setOlderMessagesError] = useState<string | null>(
    null
  );
  const [deletingConversationIds, setDeletingConversationIds] = useState<
    ReadonlySet<number>
  >(() => new Set());

  const currentUserId = currentUser?.id ?? null;
  const conversationsQuery = useConversationsQuery(currentUserId);
  const conversations = currentUser
    ? flattenConversationPages(conversationsQuery.data?.pages)
    : [];
  const hasMoreConversations = Boolean(
    currentUser && conversationsQuery.hasNextPage
  );
  const isLoadingMoreConversations = conversationsQuery.isFetchingNextPage;
  const loadMoreConversationsError =
    currentUser &&
    conversations.length > 0 &&
    conversationsQuery.isFetchNextPageError
      ? '이전 대화를 불러오지 못했어요.'
      : null;
  const conversationsStatus: 'idle' | 'loading' | 'error' | 'loaded' = !currentUser
    ? 'idle'
    : conversationsQuery.isError && conversations.length === 0
    ? 'error'
    : conversationsQuery.isPending
    ? 'loading'
    : 'loaded';
  const retryConversations = useCallback(() => {
    void conversationsQuery.refetch();
  }, [conversationsQuery]);
  const loadMoreConversations = useCallback(() => {
    if (
      !conversationsQuery.hasNextPage ||
      conversationsQuery.isFetchingNextPage
    ) {
      return;
    }
    void conversationsQuery.fetchNextPage();
  }, [conversationsQuery]);
  const deleteConversationMutation =
    useDeleteConversationMutation(currentUserId);

  const chatSessionVersionRef = useRef(0);
  const activeConversationIdRef = useRef<number | null>(null);
  const loadingConversationIdRef = useRef<number | null>(null);
  const oldestServerMessageIdRef = useRef<number | null>(null);
  const loadingOlderMessagesRef = useRef(false);
  const currentUserIdRef = useRef<number | null>(currentUser?.id ?? null);
  const deletingIdsRef = useRef<Set<number>>(new Set());
  const sendingSessionVerRef = useRef<number | null>(null);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    currentUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser]);

  const resetChatSession = useCallback(
    (opts?: { clearMessages?: boolean }) => {
      chatSessionVersionRef.current += 1;
      activeConversationIdRef.current = null;
      loadingConversationIdRef.current = null;
      oldestServerMessageIdRef.current = null;
      loadingOlderMessagesRef.current = false;
      sendingSessionVerRef.current = null;
      setActiveConversationId(null);
      setHasMoreMessages(false);
      setIsLoadingOlderMessages(false);
      setOlderMessagesError(null);
      if (opts?.clearMessages) {
        setIsLoading(false);
        setIsLoadingConversation(false);
        setMessages([]);
      }
    },
    [setIsLoading, setMessages]
  );

  const selectSection = (section: NavSectionKey) => {
    setActiveSection(section);

    if (section === 'chat') {
      resetChatSession({ clearMessages: true });
      mapNav.clearNavigationView();
      clearActiveArtifactView({ closeArtifactPanel: true });
      return;
    }

    if (section === 'notice') {
      openNoticeArtifact();
      return;
    }

    if (section === 'timetable') {
      openTimetableArtifact();
      return;
    }

    if (section === 'archive') {
      openArchiveArtifact();
      return;
    }

    if (section === 'freshman') {
      openFreshmanArtifact();
      return;
    }

    if (section === 'mypage') {
      openMyPageArtifact();
      return;
    }

    setIsStepsSheetOpen(false);
    // 사이드바에서 지도/건물 아이콘을 직접 눌러 진입하면 PC에서는 지도에 집중할 수 있게 대화창을 접는다
    setIsDesktopChatCollapsed(true);
    if (section === 'saved') {
      setArtifactTitle(
        mapNav.selectedBuilding
          ? `${mapNav.selectedBuilding.name} 정보`
          : '건물 · 편의시설 지도'
      );
    } else if (mapNav.routeResult) {
      const { from, to } = mapNav.routeResult.summary;
      setArtifactTitle(`${from.name} → ${to.name}`);
    } else {
      setArtifactTitle(DEFAULT_ARTIFACT_TITLE);
    }
    setArtifact('map');
  };

  const handleSelectConversation = async (convId: number) => {
    const sessionVer = ++chatSessionVersionRef.current;
    loadingConversationIdRef.current = convId;
    oldestServerMessageIdRef.current = null;
    loadingOlderMessagesRef.current = false;
    mapNav.bumpRequestId();
    setIsLoading(false);
    setIsLoadingConversation(true);
    setHasMoreMessages(false);
    setIsLoadingOlderMessages(false);
    setOlderMessagesError(null);
    setActiveSection('chat');
    setIsDesktopChatCollapsed(false);
    try {
      const detail = await fetchConversationDetail(convId, {
        limit: MESSAGES_PAGE_SIZE + 1,
      });
      if (sessionVer !== chatSessionVersionRef.current) return;
      loadingConversationIdRef.current = null;
      activeConversationIdRef.current = detail.id;
      setActiveConversationId(detail.id);
      const hasMore = detail.messages.length > MESSAGES_PAGE_SIZE;
      const pageMessages = hasMore
        ? detail.messages.slice(detail.messages.length - MESSAGES_PAGE_SIZE)
        : detail.messages;
      oldestServerMessageIdRef.current = pageMessages[0]?.id ?? null;
      setHasMoreMessages(hasMore);
      setMessages(
        pageMessages.map((m) =>
          mapServerMessage(m, mapNav.mapInfo.defaultCenter)
        )
      );
      mapNav.clearNavigationView();
      clearActiveArtifactView({
        title: detail.title,
        closeArtifactPanel: true,
      });
    } catch (err) {
      if (sessionVer !== chatSessionVersionRef.current) return;
      const msg =
        err instanceof PortalApiError
          ? err.message
          : '대화 내용을 불러오지 못했어요.';
      appendAssistantMessage(msg, { isError: true });
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        void invalidateConversationsCache(currentUserIdRef.current);
      }
    } finally {
      if (sessionVer === chatSessionVersionRef.current) {
        loadingConversationIdRef.current = null;
        setIsLoadingConversation(false);
      }
    }
  };

  const handleLoadOlderMessages = async () => {
    const convId = activeConversationIdRef.current;
    const beforeId = oldestServerMessageIdRef.current;
    if (
      convId === null ||
      beforeId === null ||
      loadingOlderMessagesRef.current ||
      isLoadingConversation
    ) {
      return;
    }
    const sessionVer = chatSessionVersionRef.current;
    loadingOlderMessagesRef.current = true;
    setIsLoadingOlderMessages(true);
    setOlderMessagesError(null);
    try {
      const detail = await fetchConversationDetail(convId, {
        limit: MESSAGES_PAGE_SIZE + 1,
        beforeId,
      });
      if (
        sessionVer !== chatSessionVersionRef.current ||
        activeConversationIdRef.current !== convId
      ) {
        return;
      }
      const hasMore = detail.messages.length > MESSAGES_PAGE_SIZE;
      const pageMessages = hasMore
        ? detail.messages.slice(detail.messages.length - MESSAGES_PAGE_SIZE)
        : detail.messages;
      if (pageMessages.length > 0) {
        oldestServerMessageIdRef.current = pageMessages[0].id;
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const mapped = pageMessages
            .map((m) => mapServerMessage(m, mapNav.mapInfo.defaultCenter))
            .filter((m) => !existingIds.has(m.id));
          return mapped.length > 0 ? [...mapped, ...prev] : prev;
        });
      }
      setHasMoreMessages(hasMore && pageMessages.length > 0);
    } catch (err) {
      if (
        sessionVer !== chatSessionVersionRef.current ||
        activeConversationIdRef.current !== convId
      ) {
        return;
      }
      setOlderMessagesError(
        err instanceof PortalApiError
          ? err.message
          : '이전 메시지를 불러오지 못했어요.'
      );
    } finally {
      if (sessionVer === chatSessionVersionRef.current) {
        loadingOlderMessagesRef.current = false;
        setIsLoadingOlderMessages(false);
      }
    }
  };

  const clearDeletedActiveConversation = (convId: number) => {
    if (
      activeConversationIdRef.current !== convId &&
      loadingConversationIdRef.current !== convId
    ) {
      return;
    }
    const currentArtifact = useWorkspaceUiStore.getState().artifact;
    resetChatSession({ clearMessages: true });
    mapNav.clearNavigationView();
    clearActiveArtifactView({
      closeArtifactPanel:
        currentArtifact === 'notice' || currentArtifact === 'map',
    });
  };

  const handleDeleteConversation = async (convId: number) => {
    if (deletingIdsRef.current.has(convId)) return;
    const ownerUserId = currentUser?.id ?? null;
    const sessionVer = chatSessionVersionRef.current;
    deletingIdsRef.current.add(convId);
    setDeletingConversationIds(new Set(deletingIdsRef.current));

    try {
      await deleteConversationMutation.mutateAsync(convId);
      if (
        ownerUserId === null ||
        currentUserIdRef.current !== ownerUserId
      ) {
        return;
      }
      clearDeletedActiveConversation(convId);
    } catch (err) {
      if (
        ownerUserId === null ||
        currentUserIdRef.current !== ownerUserId
      ) {
        return;
      }
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        clearDeletedActiveConversation(convId);
        return;
      }
      if (sessionVer !== chatSessionVersionRef.current) return;
      const msg =
        err instanceof PortalApiError
          ? err.message
          : '대화를 삭제하지 못했어요.';
      appendAssistantMessage(msg, { isError: true });
    } finally {
      deletingIdsRef.current.delete(convId);
      setDeletingConversationIds(new Set(deletingIdsRef.current));
    }
  };

  const handleSendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    // 아코봇 사용법 안내 빠른 진입 (비로그인·하루 한도와 무관, AI 호출 없음)
    if (text === USAGE_GUIDE_PROMPT && !useMock) {
      const sessionVer = chatSessionVersionRef.current;
      if (sendingSessionVerRef.current === sessionVer) return;
      sendingSessionVerRef.current = sessionVer;
      setMessages((prev) => [
        ...prev,
        { id: createId('msg-user'), role: 'user', text },
      ]);
      setIsLoading(true);
      try {
        const guide = await fetchUsageGuide('ALL');
        if (sessionVer !== chatSessionVersionRef.current) return;
        appendAssistantMessage(guide.markdown, {
          suggestions: guide.examples.length > 0 ? guide.examples : undefined,
        });
      } catch (err) {
        if (sessionVer !== chatSessionVersionRef.current) return;
        const msg =
          err instanceof PortalApiError
            ? err.message
            : '사용법 안내를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
        appendAssistantMessage(msg, { isError: true });
      } finally {
        if (sendingSessionVerRef.current === sessionVer) {
          sendingSessionVerRef.current = null;
        }
        if (sessionVer === chatSessionVersionRef.current) {
          setIsLoading(false);
        }
      }
      return;
    }

    // 다음 수업 길안내 빠른 진입 (시간표 API는 AI 없이 바로 동작)
    if (text === '다음 수업 가는 길 알려줘') {
      if (!currentUser) {
        selectSection('timetable');
        return;
      }
      const sessionVer = chatSessionVersionRef.current;
      if (sendingSessionVerRef.current === sessionVer) return;
      sendingSessionVerRef.current = sessionVer;
      setIsLoading(true);
      try {
        const currentLocOrigin = await mapNav.resolveCurrentLocationPlace();
        if (sessionVer !== chatSessionVersionRef.current) return;
        const res = await fetchNextCourse({
          fromPlaceId: currentLocOrigin?.id,
          mode,
          avoidStairs,
        });
        if (sessionVer !== chatSessionVersionRef.current) return;
        if (res.route) {
          const payload = mapNav.handleOpenNextCourseRoute(res, {
            mode,
            avoidStairs,
          });
          setMessages((prev) => [
            ...prev,
            { id: createId('msg-user'), role: 'user', text },
            {
              id: createId('msg-bot'),
              role: 'assistant',
              text: res.message,
              artifact: payload ?? undefined,
            },
          ]);
          return;
        }
      } catch {
        if (sessionVer !== chatSessionVersionRef.current) return;
        // 실패 시 시간표 패널에서 재시도·안내
      } finally {
        if (sendingSessionVerRef.current === sessionVer) {
          sendingSessionVerRef.current = null;
        }
        if (sessionVer === chatSessionVersionRef.current) {
          setIsLoading(false);
        }
      }
      selectSection('timetable');
      return;
    }

    // 로그인 사용자는 백엔드 인증·채팅 API(/conversations)로 전송
    if (currentUser) {
      if (
        activeConversationIdRef.current !== null &&
        deletingIdsRef.current.has(activeConversationIdRef.current)
      ) {
        return;
      }
      if (text.length > 2000) {
        appendAssistantMessage('메시지는 2,000자 이하로 입력해 주세요.', {
          isError: true,
        });
        return;
      }

      const sessionVer = chatSessionVersionRef.current;
      if (sendingSessionVerRef.current === sessionVer) return;
      sendingSessionVerRef.current = sessionVer;
      const optimisticId = createId('msg-user');
      setMessages((prev) => [
        ...prev,
        { id: optimisticId, role: 'user', text },
      ]);
      setIsLoading(true);

      try {
        // 사용자 클릭/엔터 제스처 안에서 바로 위치 요청을 시작해 iOS Safari 등에서도 권한 팝업이 동작하도록 한다.
        const locationPromise = mapNav.userLocation.getFreshChatLocation({
          requestIfPrompt: shouldRequestLocationForChatQuery(text),
        });

        let convId = activeConversationIdRef.current;
        if (convId === null) {
          const created = await createConversation();
          if (sessionVer !== chatSessionVersionRef.current) {
            void invalidateConversationsCache(currentUser.id);
            return;
          }
          convId = created.id;
          activeConversationIdRef.current = convId;
          setActiveConversationId(convId);
          prependConversationCache(currentUser.id, created);
        }

        const chatLocation = await locationPromise;
        if (sessionVer !== chatSessionVersionRef.current) {
          void invalidateConversationsCache(currentUser.id);
          return;
        }

        const res = await sendConversationMessage(
          convId,
          chatLocation
            ? { content: text, location: chatLocation }
            : { content: text }
        );
        if (sessionVer !== chatSessionVersionRef.current) {
          void invalidateConversationsCache(currentUser.id);
          return;
        }
        const userMsg = mapServerMessage(
          res.userMessage,
          mapNav.mapInfo.defaultCenter
        );
        const assistantMsg = mapServerMessage(
          res.assistantMessage,
          mapNav.mapInfo.defaultCenter
        );

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticId),
          userMsg,
          assistantMsg,
        ]);
        updateRemainingToday(currentUser.id, res.remainingToday);

        const responseArtifacts =
          assistantMsg.artifacts && assistantMsg.artifacts.length > 0
            ? assistantMsg.artifacts
            : assistantMsg.artifact
              ? [assistantMsg.artifact]
              : [];
        responseArtifacts.forEach((item) => registerArtifact(item));
        if (responseArtifacts[0] && !isMobileViewport()) {
          mapNav.handleOpenArtifact(responseArtifacts[0]);
        }

        void invalidateConversationsCache(currentUser.id);
      } catch (err) {
        if (sessionVer !== chatSessionVersionRef.current) return;
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        if (err instanceof PortalApiError) {
          if (err.code === 'CONVERSATION_NOT_FOUND') {
            activeConversationIdRef.current = null;
            setActiveConversationId(null);
            void invalidateConversationsCache(currentUser.id);
          }
          if (err.code === 'DAILY_LIMIT_EXCEEDED') {
            updateRemainingToday(currentUser.id, 0);
          }
          appendAssistantMessage(err.message, { isError: true });
        } else {
          appendAssistantMessage(
            '메시지를 전송하는 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.',
            { isError: true }
          );
        }
      } finally {
        if (sendingSessionVerRef.current === sessionVer) {
          sendingSessionVerRef.current = null;
        }
        if (sessionVer === chatSessionVersionRef.current) {
          setIsLoading(false);
        }
      }
      return;
    }

    setMessages((prev) => [
      ...prev,
      { id: createId('msg-user'), role: 'user', text },
    ]);

    const sessionVer = ++chatSessionVersionRef.current;
    await runGuestCampusQuery({
      text,
      useMock,
      fromPlace,
      mode,
      avoidRoad,
      avoidStairs,
      isStale: () => sessionVer !== chatSessionVersionRef.current,
      setIsLoading,
      setArtifactError,
      registerArtifact,
      openBuildingArtifact,
      openNoticeArtifact,
      appendAssistantMessage,
      mapNav,
    });
  };

  const isDeletingActiveConversation =
    activeConversationId !== null &&
    deletingConversationIds.has(activeConversationId);

  return {
    conversations,
    conversationsStatus,
    hasMoreConversations,
    isLoadingMoreConversations,
    loadMoreConversationsError,
    retryConversations,
    loadMoreConversations,
    activeConversationId,
    isLoadingConversation,
    hasMoreMessages,
    isLoadingOlderMessages,
    olderMessagesError,
    deletingConversationIds,
    isDeletingActiveConversation,
    resetChatSession,
    selectSection,
    handleSelectConversation,
    handleLoadOlderMessages,
    handleDeleteConversation,
    handleSendMessage,
  };
}
