import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AccountSessionModal } from '../features/auth/AccountSessionModal';
import { useAuthSession } from '../features/auth/useAuthSession';
import { createId } from '../features/chat-assistant/chatReplyFormatters';
import { useFreshmanChecklistStore } from '../features/feedback-spike/useFreshmanChecklistStore';
import { useMyHomeProfileStore } from '../features/feedback-spike/useMyHomeProfileStore';
import { useSavedItemsStore } from '../features/feedback-spike/useSavedItemsStore';
import { useUserSettingsSync } from '../features/feedback-spike/useUserSettingsSync';
import {
  fetchSharedRoute,
  readSharedRouteTokenFromSearch,
  SavedRouteApiError,
} from '../shared/api/savedRoutesApi';
import { useRouteUiStore } from '../shared/store/useRouteUiStore';
import { useWorkspaceUiStore } from '../shared/store/useWorkspaceUiStore';
import { Icon } from '../shared/ui/Icon';
import { ChatMessage, ChatPanel } from '../widgets/chat-panel/ChatPanel';
import { NavSidebar } from '../widgets/nav-sidebar/NavSidebar';
import { ArtifactSheetShell } from './guide-workspace/ArtifactSheetShell';
import {
  LIVE_SUGGESTIONS,
  MOCK_SUGGESTIONS,
  PORTAL_NOTICE_ITEMS,
} from './guide-workspace/constants';
import { useMapNavigation } from './guide-workspace/useMapNavigation';
import { useWorkspaceChat } from './guide-workspace/useWorkspaceChat';

const MapArtifactPanel = lazy(() =>
  import('./guide-workspace/MapArtifactPanel').then((m) => ({
    default: m.MapArtifactPanel,
  }))
);
const PortalArtifactPanel = lazy(() =>
  import('../widgets/portal-artifact/PortalArtifactPanel').then((m) => ({
    default: m.PortalArtifactPanel,
  }))
);
const TimetablePanel = lazy(() =>
  import('../widgets/timetable-panel/TimetablePanel').then((m) => ({
    default: m.TimetablePanel,
  }))
);
const SavedArchivePanel = lazy(() =>
  import('../widgets/feedback-spike/SavedArchivePanel').then((m) => ({
    default: m.SavedArchivePanel,
  }))
);
const FreshmanGuidePanel = lazy(() =>
  import('../widgets/feedback-spike/FreshmanGuidePanel').then((m) => ({
    default: m.FreshmanGuidePanel,
  }))
);
const MyPagePanel = lazy(() =>
  import('../widgets/feedback-spike/MyPagePanel').then((m) => ({
    default: m.MyPagePanel,
  }))
);

const ArtifactLoadingFallback: React.FC = () => (
  <aside className="artifact" aria-busy="true" aria-label="패널 불러오는 중">
    <header className="artifact-header">
      <div>
        <h2>불러오는 중...</h2>
      </div>
    </header>
  </aside>
);

export const GuideWorkspacePage: React.FC = () => {
  const useMock = useRouteUiStore((s) => s.useMock);
  const mode = useRouteUiStore((s) => s.mode);
  const avoidRoad = useRouteUiStore((s) => s.avoidRoad);
  const avoidStairs = useRouteUiStore((s) => s.avoidStairs);
  const setMapPickTarget = useRouteUiStore((s) => s.setMapPickTarget);
  const resetRouteUi = useRouteUiStore((s) => s.resetRouteUi);

  const activeSection = useWorkspaceUiStore((s) => s.activeSection);
  const artifact = useWorkspaceUiStore((s) => s.artifact);
  const activeArtifactId = useWorkspaceUiStore((s) => s.activeArtifactId);
  const mobileMenuOpen = useWorkspaceUiStore((s) => s.mobileMenuOpen);
  const artifactHistory = useWorkspaceUiStore((s) => s.artifactHistory);
  const activeCards = useWorkspaceUiStore((s) => s.activeCards);
  const activeCardsTitle = useWorkspaceUiStore((s) => s.activeCardsTitle);
  const isLogoutConfirmOpen = useWorkspaceUiStore((s) => s.isLogoutConfirmOpen);
  const isDesktopChatCollapsed = useWorkspaceUiStore(
    (s) => s.isDesktopChatCollapsed
  );
  const setMobileMenuOpen = useWorkspaceUiStore((s) => s.setMobileMenuOpen);
  const setIsLogoutConfirmOpen = useWorkspaceUiStore(
    (s) => s.setIsLogoutConfirmOpen
  );
  const toggleDesktopChatCollapsed = useWorkspaceUiStore(
    (s) => s.toggleDesktopChatCollapsed
  );
  const closeWorkspaceArtifact = useWorkspaceUiStore((s) => s.closeArtifact);
  const resetWorkspaceUi = useWorkspaceUiStore((s) => s.resetWorkspaceUi);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);

  const appendAssistantMessage = useCallback(
    (
      text: string,
      extra?: Partial<Omit<ChatMessage, 'id' | 'role' | 'text'>>
    ) => {
      setMessages((prev) => [
        ...prev,
        {
          id: createId('msg-ai'),
          role: 'assistant',
          text,
          ...extra,
        },
      ]);
    },
    []
  );

  const mapNav = useMapNavigation({
    hasMessages: messages.length > 0,
    appendAssistantMessage,
  });

  const resetChatSessionRef = useRef<
    (opts?: { clearMessages?: boolean }) => void
  >(() => {});

  const auth = useAuthSession({
    onSignedIn: () => mapNav.setRouteServerError(false),
    onSignedOut: () => resetChatSessionRef.current(),
    onSessionReset: () => {
      resetChatSessionRef.current({ clearMessages: true });
      mapNav.clearNavigationView();
      resetRouteUi();
      resetWorkspaceUi();
    },
    onAccountDeleted: (deletedUserId) => {
      useSavedItemsStore.getState().clearOwnerStorage(deletedUserId);
      useFreshmanChecklistStore.getState().clearOwnerStorage(deletedUserId);
      useMyHomeProfileStore.getState().clearOwnerStorage(deletedUserId);
    },
  });

  useUserSettingsSync(auth.currentUser?.id ?? null);

  const chat = useWorkspaceChat({
    currentUser: auth.currentUser,
    updateRemainingToday: auth.updateRemainingToday,
    setMessages,
    appendAssistantMessage,
    setIsLoading: setIsChatLoading,
    mapNav,
  });

  useEffect(() => {
    resetChatSessionRef.current = chat.resetChatSession;
  }, [chat.resetChatSession]);

  // 공유 링크(?sharedRoute=<token>)로 진입 시 비로그인 상태에서도 해당 경로를 지도에 연다
  const openSharedRouteRef = useRef(mapNav.handleOpenSharedRoute);
  const setMapArtifactErrorRef = useRef(mapNav.setArtifactError);
  const hasMessagesRef = useRef(messages.length > 0);
  useEffect(() => {
    openSharedRouteRef.current = mapNav.handleOpenSharedRoute;
    setMapArtifactErrorRef.current = mapNav.setArtifactError;
  }, [mapNav.handleOpenSharedRoute, mapNav.setArtifactError]);
  useEffect(() => {
    hasMessagesRef.current = messages.length > 0;
  }, [messages.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = readSharedRouteTokenFromSearch(window.location.search);
    if (!token) return;
    let cancelled = false;
    const isStaleNavigation = () =>
      cancelled ||
      hasMessagesRef.current ||
      useWorkspaceUiStore.getState().artifact !== null;

    void fetchSharedRoute(token)
      .then((shared) => {
        if (isStaleNavigation()) return;
        openSharedRouteRef.current(shared);
      })
      .catch((err) => {
        if (isStaleNavigation()) return;
        const ui = useWorkspaceUiStore.getState();
        ui.setArtifactTitle('공유받은 경로');
        ui.setArtifactSubtitle('');
        ui.setArtifact('map');
        setMapArtifactErrorRef.current(
          err instanceof SavedRouteApiError
            ? err.message
            : '공유받은 경로를 불러오지 못했어요.'
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeArtifact = () => {
    closeWorkspaceArtifact();
    setMapPickTarget(null);
  };

  const recentItems = artifactHistory.map((item) => ({
    id: item.id,
    label: item.title,
  }));

  const handleSelectRecent = (id: string) => {
    const found = artifactHistory.find((a) => a.id === id);
    if (found) mapNav.handleOpenArtifact(found);
  };

  const appShellClassName = [
    'app-shell',
    artifact ? 'artifact-open' : '',
    artifact && isDesktopChatCollapsed ? 'chat-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={appShellClassName}>
      <div className={artifact ? 'desktop-sidebar collapsed' : 'desktop-sidebar'}>
        <NavSidebar
          active={activeSection}
          recentItems={recentItems}
          conversations={chat.conversations}
          conversationsStatus={chat.conversationsStatus}
          hasMoreConversations={chat.hasMoreConversations}
          isLoadingMoreConversations={chat.isLoadingMoreConversations}
          loadMoreConversationsError={chat.loadMoreConversationsError}
          activeConversationId={chat.activeConversationId}
          deletingConversationIds={chat.deletingConversationIds}
          user={auth.currentUser}
          authLoading={auth.authLoading}
          useMock={useMock}
          hasServerError={mapNav.hasServerError}
          onSelectSection={chat.selectSection}
          onSelectRecent={handleSelectRecent}
          onSelectConversation={(id) => void chat.handleSelectConversation(id)}
          onDeleteConversation={(id) => void chat.handleDeleteConversation(id)}
          onRetryConversations={chat.retryConversations}
          onLoadMoreConversations={chat.loadMoreConversations}
          onSignIn={() => void auth.handleSignIn()}
          onSignOut={() => setIsLogoutConfirmOpen(true)}
          onRetryLiveServer={mapNav.handleRetryLiveServer}
        />
      </div>

      <header className="mobile-header">
        <button
          type="button"
          className="icon-button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="메뉴 열기"
        >
          <Icon name="menu" />
        </button>
        <button
          type="button"
          className="brand"
          onClick={() => chat.selectSection('chat')}
        >
          <span>아코봇</span>
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => chat.selectSection('chat')}
          aria-label="새 대화"
        >
          <Icon name="plus" />
        </button>
      </header>

      {mobileMenuOpen && (
        <div className="mobile-drawer">
          <div
            className="drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
          />
          <NavSidebar
            active={activeSection}
            recentItems={recentItems}
            conversations={chat.conversations}
            conversationsStatus={chat.conversationsStatus}
            hasMoreConversations={chat.hasMoreConversations}
            isLoadingMoreConversations={chat.isLoadingMoreConversations}
            loadMoreConversationsError={chat.loadMoreConversationsError}
            activeConversationId={chat.activeConversationId}
            deletingConversationIds={chat.deletingConversationIds}
            user={auth.currentUser}
            authLoading={auth.authLoading}
            useMock={useMock}
            hasServerError={mapNav.hasServerError}
            onSelectSection={chat.selectSection}
            onSelectRecent={handleSelectRecent}
            onSelectConversation={(id) =>
              void chat.handleSelectConversation(id)
            }
            onDeleteConversation={(id) =>
              void chat.handleDeleteConversation(id)
            }
            onRetryConversations={chat.retryConversations}
            onLoadMoreConversations={chat.loadMoreConversations}
            onSignIn={() => void auth.handleSignIn()}
            onSignOut={() => {
              setMobileMenuOpen(false);
              setIsLogoutConfirmOpen(true);
            }}
            onRetryLiveServer={mapNav.handleRetryLiveServer}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      <ChatPanel
        messages={messages}
        activeArtifactId={activeArtifactId}
        isArtifactOpen={artifact !== null}
        showRouteOptions={artifact === 'map'}
        isLoading={isChatLoading}
        isLoadingConversation={chat.isLoadingConversation}
        isDeletingActiveConversation={chat.isDeletingActiveConversation}
        hasMoreMessages={chat.hasMoreMessages}
        isLoadingOlderMessages={chat.isLoadingOlderMessages}
        olderMessagesError={chat.olderMessagesError}
        useMock={useMock}
        currentUserId={auth.currentUser?.id ?? null}
        isAuthenticated={auth.currentUser !== null}
        authLoading={auth.authLoading}
        authError={auth.authError}
        remainingToday={auth.remainingToday}
        mode={mode}
        avoidRoad={avoidRoad}
        avoidStairs={avoidStairs}
        suggestions={useMock ? MOCK_SUGGESTIONS : LIVE_SUGGESTIONS}
        onSendMessage={chat.handleSendMessage}
        onLoadOlderMessages={() => void chat.handleLoadOlderMessages()}
        onOpenArtifact={mapNav.handleOpenArtifact}
        onOpenSavedRoute={(route) => void mapNav.handleOpenSavedRoute(route)}
        onChangeMode={(m) =>
          mapNav.recalculateActiveRouteIfNeeded(m, avoidRoad, avoidStairs)
        }
        onToggleAvoidRoad={() =>
          mapNav.recalculateActiveRouteIfNeeded(mode, !avoidRoad, avoidStairs)
        }
        onToggleAvoidStairs={() =>
          mapNav.recalculateActiveRouteIfNeeded(mode, avoidRoad, !avoidStairs)
        }
        onFallbackToMock={mapNav.handleFallbackToMock}
        onSignIn={() => void auth.handleSignIn()}
      />

      {artifact !== null && (
        <ArtifactSheetShell artifactKey={artifact} onClose={closeArtifact}>
          {(requestClose) => (
            <Suspense fallback={<ArtifactLoadingFallback />}>
              {artifact === 'map' && (
                <MapArtifactPanel
                  currentUserId={auth.currentUser?.id ?? null}
                  mapInfo={mapNav.mapInfo}
                  buildings={mapNav.buildings}
                  landmarks={mapNav.landmarks}
                  userLocation={mapNav.userLocation}
                  liveTrackingNotice={mapNav.liveTrackingNotice}
                  currentLocationPlace={mapNav.currentLocationPlace}
                  routeResult={mapNav.routeResult}
                  selectedBuilding={mapNav.selectedBuilding}
                  hasServerError={mapNav.hasServerError}
                  displayedArtifactError={mapNav.displayedArtifactError}
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onClose={requestClose}
                  onCloseBuildingDetail={mapNav.handleCloseBuildingDetail}
                  onSelectFrom={(place) =>
                    void mapNav.applyEndpointSelection(place, 'FROM')
                  }
                  onSelectTo={(place) =>
                    void mapNav.applyEndpointSelection(place, 'TO')
                  }
                  onUseCurrentLocationAsFrom={() =>
                    void mapNav.handleUseCurrentLocationAsFrom()
                  }
                  onSwapPlaces={() => void mapNav.handleSwapPlaces()}
                  onRetryConnection={() => void mapNav.loadMapAndBuildings()}
                  onFallbackToMock={mapNav.handleFallbackToMock}
                  onMapPixelClick={mapNav.handleMapPixelClick}
                  onSelectBuilding={mapNav.handleSelectBuildingOnMap}
                  onSetBuildingAsEndpoint={(id, name, target) =>
                    void mapNav.handleSetBuildingAsEndpoint(id, name, target)
                  }
                />
              )}

              {artifact === 'notice' && (
                <PortalArtifactPanel
                  items={PORTAL_NOTICE_ITEMS}
                  cards={activeCards}
                  title={activeCardsTitle}
                  disabled={
                    isChatLoading ||
                    chat.isLoadingConversation ||
                    chat.isDeletingActiveConversation
                  }
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onClose={requestClose}
                  onSelectPrompt={(prompt) =>
                    void chat.handleSendMessage(prompt)
                  }
                />
              )}

              {artifact === 'timetable' && (
                <TimetablePanel
                  currentUserId={auth.currentUser?.id ?? null}
                  isAuthenticated={auth.currentUser !== null}
                  authLoading={auth.authLoading}
                  buildings={mapNav.buildings}
                  currentLocationPlace={mapNav.currentLocationPlace}
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onSignIn={() => void auth.handleSignIn()}
                  onClose={requestClose}
                  onOpenRouteOnMap={mapNav.handleOpenNextCourseRoute}
                  onOpenTransferRoute={(transfer, avoidStairsOption) =>
                    void mapNav.handleOpenTransferRoute(
                      transfer,
                      avoidStairsOption
                    )
                  }
                />
              )}

              {artifact === 'archive' && (
                <SavedArchivePanel
                  currentUserId={auth.currentUser?.id ?? null}
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onClose={requestClose}
                  onSelectPrompt={(prompt) =>
                    void chat.handleSendMessage(prompt)
                  }
                  onOpenSavedRoute={(route) =>
                    void mapNav.handleOpenSavedRoute(route)
                  }
                />
              )}

              {artifact === 'freshman' && (
                <FreshmanGuidePanel
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onClose={requestClose}
                  onSelectPrompt={(prompt) =>
                    void chat.handleSendMessage(prompt)
                  }
                />
              )}

              {artifact === 'mypage' && (
                <MyPagePanel
                  currentUserId={auth.currentUser?.id ?? null}
                  isAuthenticated={auth.currentUser !== null}
                  displayName={
                    auth.currentUser?.name ||
                    auth.currentUser?.email.split('@')[0] ||
                    '새내기'
                  }
                  isChatCollapsed={isDesktopChatCollapsed}
                  onToggleChatCollapsed={toggleDesktopChatCollapsed}
                  onClose={requestClose}
                  onNavigateSection={chat.selectSection}
                  onSelectPrompt={(prompt) =>
                    void chat.handleSendMessage(prompt)
                  }
                  onOpenSavedRoute={(route) =>
                    void mapNav.handleOpenSavedRoute(route)
                  }
                />
              )}
            </Suspense>
          )}
        </ArtifactSheetShell>
      )}

      {isLogoutConfirmOpen && auth.currentUser && (
        <AccountSessionModal
          user={auth.currentUser}
          isDeletingAccount={auth.isDeletingAccount}
          deleteAccountError={auth.deleteAccountError}
          onClose={() => setIsLogoutConfirmOpen(false)}
          onSignOut={() => void auth.handleSignOut()}
          onDeleteAccount={() => void auth.handleDeleteAccount()}
          onClearDeleteError={auth.clearDeleteAccountError}
        />
      )}
    </div>
  );
};
