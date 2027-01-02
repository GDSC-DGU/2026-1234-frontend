import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RouteMode, type SavedRouteResponse } from '../../shared/types/api';
import type { ChatArtifactPayload } from '../../shared/types/ui';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { useSavedItemsStore } from '../../features/feedback-spike/useSavedItemsStore';
import {
  getMascotMeta,
  useMascotStore,
} from '../../features/feedback-spike/useMascotStore';
import { MascotProfileSelector } from '../../features/feedback-spike/MascotProfileSelector';
import { HomeWidgetBoard } from '../../features/feedback-spike/HomeWidgetBoard';
import { useHomeWidgetsStore } from '../../features/feedback-spike/useHomeWidgetsStore';
import { ChatLoadingIndicator } from './ChatLoadingIndicator';
import { ChatMarkdown } from './ChatMarkdown';
import { ComposerMetaBar } from './ComposerMetaBar';
import { QuickPromptChips } from './QuickPromptChips';

export type { ChatArtifactPayload };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  artifact?: ChatArtifactPayload;
  artifacts?: ChatArtifactPayload[];
  suggestions?: string[];
  isError?: boolean;
  canFallbackToMock?: boolean;
}

export interface PromptSuggestionItem {
  label: string;
  icon: IconName;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  activeArtifactId: string | null;
  isArtifactOpen: boolean;
  showRouteOptions: boolean;
  isLoading: boolean;
  isLoadingConversation?: boolean;
  isDeletingActiveConversation?: boolean;
  hasMoreMessages?: boolean;
  isLoadingOlderMessages?: boolean;
  olderMessagesError?: string | null;
  useMock: boolean;
  currentUserId: number | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  remainingToday: number | null;
  mode: RouteMode;
  avoidRoad: boolean;
  avoidStairs: boolean;
  suggestions: PromptSuggestionItem[];
  onSendMessage: (text: string) => void;
  onLoadOlderMessages?: () => void;
  onOpenArtifact: (artifact: ChatArtifactPayload) => void;
  onOpenSavedRoute?: (route: SavedRouteResponse) => void;
  onChangeMode: (mode: RouteMode) => void;
  onToggleAvoidRoad: () => void;
  onToggleAvoidStairs: () => void;
  onFallbackToMock: () => void;
  onSignIn: () => void;
}

const Composer: React.FC<{
  compact?: boolean;
  disabled?: boolean;
  placeholder?: string;
  onSubmit: (text: string) => void;
}> = ({
  compact = false,
  disabled = false,
  placeholder = '어디로 가볼까요?',
  onSubmit,
}) => {
  const [value, setValue] = useState('');

  const handleSend = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    setValue('');
    onSubmit(trimmed);
  };

  return (
    <div className={compact ? 'composer compact' : 'composer'}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            handleSend();
          }
        }}
        placeholder={placeholder}
        aria-label="메시지 입력"
        maxLength={2000}
        disabled={disabled}
      />
      <button
        type="button"
        onClick={handleSend}
        aria-label="메시지 보내기"
        disabled={disabled || !value.trim()}
      >
        <Icon name="send" size={19} />
      </button>
    </div>
  );
};

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  activeArtifactId,
  isArtifactOpen,
  showRouteOptions,
  isLoading,
  isLoadingConversation = false,
  isDeletingActiveConversation = false,
  hasMoreMessages = false,
  isLoadingOlderMessages = false,
  olderMessagesError = null,
  useMock,
  currentUserId,
  isAuthenticated,
  authLoading,
  authError,
  remainingToday,
  mode,
  avoidRoad,
  avoidStairs,
  suggestions,
  onSendMessage,
  onLoadOlderMessages,
  onOpenArtifact,
  onOpenSavedRoute,
  onChangeMode,
  onToggleAvoidRoad,
  onToggleAvoidStairs,
  onFallbackToMock,
  onSignIn,
}) => {
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const latestTurnRef = useRef<HTMLDivElement | null>(null);
  const prevLastUserIdRef = useRef<string | null>(null);
  const prevLoadingConversationRef = useRef(isLoadingConversation);
  const pendingScrollHeightRef = useRef<number | null>(null);
  const [anchorLatestTurn, setAnchorLatestTurn] = useState(false);
  const savedItems = useSavedItemsStore((s) => s.items);
  const saveArchiveItem = useSavedItemsStore((s) => s.saveItem);
  const mascotId = useMascotStore((s) => s.mascotId);
  const cycleMascot = useMascotStore((s) => s.cycleMascot);
  const mascot = getMascotMeta(mascotId);
  const homeLayoutMode = useHomeWidgetsStore((s) => s.layoutMode);
  const setHomeLayoutMode = useHomeWidgetsStore((s) => s.setLayoutMode);

  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      lastUserIndex = i;
      break;
    }
  }
  const lastUserMessageId =
    lastUserIndex >= 0 ? messages[lastUserIndex].id : null;

  const handleRequestOlderMessages = () => {
    if (!onLoadOlderMessages || isLoadingOlderMessages) return;
    pendingScrollHeightRef.current =
      messagesContainerRef.current?.scrollHeight ?? null;
    onLoadOlderMessages();
  };

  useLayoutEffect(() => {
    if (pendingScrollHeightRef.current === null || isLoadingOlderMessages) {
      return;
    }
    const container = messagesContainerRef.current;
    const prevHeight = pendingScrollHeightRef.current;
    pendingScrollHeightRef.current = null;
    if (!container) return;
    const delta = container.scrollHeight - prevHeight;
    if (delta > 0) {
      container.scrollTop += delta;
    }
  }, [isLoadingOlderMessages, messages.length]);

  useEffect(() => {
    if (messages.length === 0) {
      prevLastUserIdRef.current = null;
      pendingScrollHeightRef.current = null;
      setAnchorLatestTurn(false);
      return;
    }

    if (isLoadingConversation) {
      prevLoadingConversationRef.current = true;
      pendingScrollHeightRef.current = null;
      setAnchorLatestTurn(false);
      return;
    }

    if (prevLoadingConversationRef.current) {
      prevLoadingConversationRef.current = false;
      prevLastUserIdRef.current = lastUserMessageId;
      setAnchorLatestTurn(false);
      messagesEndRef.current?.scrollIntoView({ block: 'end' });
      return;
    }

    if (
      lastUserMessageId !== null &&
      lastUserMessageId !== prevLastUserIdRef.current
    ) {
      prevLastUserIdRef.current = lastUserMessageId;
      setAnchorLatestTurn(true);
      requestAnimationFrame(() => {
        latestTurnRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    } else if (lastUserMessageId === null) {
      prevLastUserIdRef.current = null;
    }
  }, [isLoadingConversation, lastUserMessageId, messages.length]);

  const latestUserPrompt =
    lastUserIndex >= 0 ? messages[lastUserIndex].text : '';

  const isInputBusy =
    isLoading || isLoadingConversation || isDeletingActiveConversation;

  const composerPlaceholder = isAuthenticated
    ? '학식, 공지, 캠퍼스 생활 무엇이든 물어보세요'
    : '어디로 가볼까요? (AI 채팅·저장은 Google 로그인)';

  if (messages.length === 0) {
    return (
      <main className="chat-main empty-chat flex-col justify-start">
        {isLoadingConversation && (
          <div className="conversation-loading-bar" role="status">
            대화 내용을 불러오고 있어요...
          </div>
        )}

        <div className="flex w-full shrink-0 justify-center pt-3 pb-1">
          <div
            className="inline-flex items-center gap-1 rounded-full bg-sidebar p-1"
            role="tablist"
            aria-label="홈 화면 구성 전환"
          >
            <button
              type="button"
              role="tab"
              aria-selected={homeLayoutMode === 'classic'}
              onClick={() => setHomeLayoutMode('classic')}
              className={`rounded-full border-0 px-3 py-1 text-xs font-semibold transition-colors ${
                homeLayoutMode === 'classic'
                  ? 'bg-paper text-ink shadow-xs'
                  : 'bg-transparent text-muted hover:text-ink'
              }`}
            >
              기본 홈
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={homeLayoutMode === 'widgets'}
              onClick={() => setHomeLayoutMode('widgets')}
              className={`rounded-full border-0 px-3 py-1 text-xs font-semibold transition-colors ${
                homeLayoutMode === 'widgets'
                  ? 'bg-orange text-paper shadow-xs'
                  : 'bg-transparent text-muted hover:text-ink'
              }`}
            >
              위젯 홈
            </button>
          </div>
        </div>

        {homeLayoutMode === 'widgets' ? (
          <div className="w-full flex-1 overflow-y-auto">
            <HomeWidgetBoard
              currentUserId={currentUserId}
              isAuthenticated={isAuthenticated}
              authLoading={authLoading}
              authError={authError}
              isInputBusy={isInputBusy}
              composerPlaceholder={composerPlaceholder}
              suggestions={suggestions}
              onSendMessage={onSendMessage}
              onOpenSavedRoute={onOpenSavedRoute}
              onSignIn={onSignIn}
            />
          </div>
        ) : (
          <div className="flex w-full flex-1 items-center justify-center overflow-y-auto py-4">
            <div className="empty-content">
              <MascotProfileSelector />
              <h1>
                캠퍼스에서 무엇을
                <br />
                도와드릴까요?
              </h1>
              <p className="lead">
                길안내부터 학식과 학사 일정까지,
                <br className="desktop-only" /> 아코봇이 빠르게 찾아드릴게요.
              </p>

              {!isAuthenticated && (
                <div className="auth-cta-bar">
                  <button
                    type="button"
                    className="google-login-btn"
                    disabled={authLoading}
                    onClick={onSignIn}
                  >
                    <span>
                      {authLoading
                        ? '로그인 상태 확인 중...'
                        : 'Google 계정으로 로그인하고 AI 채팅 시작'}
                    </span>
                    <Icon name="arrow" size={16} />
                  </button>
                  {authError && (
                    <p className="auth-error-text" role="alert">
                      {authError}
                    </p>
                  )}
                </div>
              )}

              <Composer
                disabled={isInputBusy}
                placeholder={composerPlaceholder}
                onSubmit={onSendMessage}
              />
              <div className="suggestions">
                {suggestions.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onSendMessage(item.label)}
                    disabled={isInputBusy}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                    <Icon name="arrow" size={16} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="w-full shrink-0 bg-paper px-5 pb-3 pt-1">
          <ComposerMetaBar remainingToday={remainingToday} compact />
        </div>
      </main>
    );
  }

  const renderMessage = (msg: ChatMessage, index: number) => {
    const isLatestAssistant =
      msg.role === 'assistant' && index === messages.length - 1;
    const shouldGlowActions =
      isLatestAssistant &&
      anchorLatestTurn &&
      !isLoading &&
      !isLoadingConversation &&
      !isArtifactOpen;

    if (msg.role === 'user') {
      return (
        <div key={msg.id} className="message user">
          {msg.text}
        </div>
      );
    }

    return (
      <div
        key={msg.id}
        className={`assistant-message ${
          msg.isError ? 'assistant-message-error' : ''
        }`}
      >
        <button
          type="button"
          className="assistant-avatar spike-avatar-btn"
          onClick={cycleMascot}
          title={`${mascot.name} · 클릭해서 캐릭터 바꾸기`}
          aria-label={`캐릭터 ${mascot.name}, 클릭해서 바꾸기`}
        >
          <img
            src={mascot.src}
            alt={mascot.name}
            className="spike-avatar-img"
          />
        </button>
        <div className="assistant-body">
          <ChatMarkdown text={msg.text} isError={msg.isError} />

          {msg.canFallbackToMock && !useMock && (
            <div className="assistant-fallback-row">
              <button
                type="button"
                className="fallback-mock-btn"
                onClick={onFallbackToMock}
              >
                Mock 데이터로 대신 보기
              </button>
            </div>
          )}

          {(() => {
            const actionArtifacts =
              msg.artifacts && msg.artifacts.length > 0
                ? msg.artifacts
                : msg.artifact
                  ? [msg.artifact]
                  : [];
            if (actionArtifacts.length === 0) return null;
            const renderButton = (item: ChatArtifactPayload) => {
              const isActive = isArtifactOpen && activeArtifactId === item.id;
              const btnClass = isActive
                ? 'inline-action active'
                : shouldGlowActions
                  ? 'inline-action fresh'
                  : 'inline-action';
              return (
                <button
                  key={item.id}
                  type="button"
                  className={btnClass}
                  onClick={() => onOpenArtifact(item)}
                >
                  <Icon
                    name={
                      item.kind === 'NOTICE' || item.kind === 'CARDS'
                        ? 'notice'
                        : 'map'
                    }
                    size={17}
                  />
                  <span>
                    {item.kind === 'ROUTE'
                      ? `지도에서 코스 보기 (${item.title})`
                      : item.title}
                  </span>
                  <Icon name="arrow" size={16} />
                </button>
              );
            };
            if (actionArtifacts.length === 1) {
              return renderButton(actionArtifacts[0]);
            }
            return (
              <div className="inline-actions">
                {actionArtifacts.map(renderButton)}
              </div>
            );
          })()}

          {msg.suggestions && msg.suggestions.length > 0 && (
            <div className="assistant-suggestions">
              {msg.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="assistant-suggestion-chip"
                  onClick={() => onSendMessage(s)}
                  disabled={isInputBusy}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {!msg.isError && msg.text.trim().length > 0 && (
            <div style={{ marginTop: 8 }}>
              {(() => {
                const snippetTitle = msg.text.trim().split('\n')[0].slice(0, 36);
                const alreadySaved = savedItems.some(
                  (it) => it.category === 'chat' && it.title === snippetTitle
                );
                return (
                  <button
                    type="button"
                    className="assistant-suggestion-chip"
                    onClick={() =>
                      saveArchiveItem({
                        category: 'chat',
                        title: snippetTitle,
                        summary: msg.text.trim().slice(0, 120),
                        prompt: snippetTitle,
                      })
                    }
                  >
                    {alreadySaved ? '★ 저장됨' : '☆ 대화 저장'}
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    );
  };

  const earlierMessages =
    lastUserIndex > 0 ? messages.slice(0, lastUserIndex) : [];
  const latestTurnMessages =
    lastUserIndex >= 0 ? messages.slice(lastUserIndex) : messages;

  return (
    <main className="chat-main conversation">
      {isLoadingConversation && (
        <div className="conversation-loading-bar" role="status">
          대화 내용을 불러오고 있어요...
        </div>
      )}
      <div
        ref={messagesContainerRef}
        className="messages"
        role="log"
        aria-live="polite"
      >
        {hasMoreMessages && onLoadOlderMessages && (
          <div className="load-older-messages-row">
            <button
              type="button"
              className="load-older-messages-btn"
              disabled={isLoadingOlderMessages || isLoadingConversation}
              onClick={handleRequestOlderMessages}
            >
              {isLoadingOlderMessages
                ? '이전 메시지 불러오는 중...'
                : '이전 메시지 더 보기'}
            </button>
            {olderMessagesError && (
              <p className="load-older-messages-error" role="alert">
                {olderMessagesError}
              </p>
            )}
          </div>
        )}
        {earlierMessages.map((msg, idx) => renderMessage(msg, idx))}

        <div
          ref={latestTurnRef}
          className={
            anchorLatestTurn
              ? 'chat-latest-turn chat-latest-turn-anchored'
              : 'chat-latest-turn'
          }
        >
          {latestTurnMessages.map((msg, offset) =>
            renderMessage(
              msg,
              lastUserIndex >= 0 ? lastUserIndex + offset : offset
            )
          )}

          {isLoading && !isLoadingConversation && (
            <ChatLoadingIndicator
              latestUserPrompt={latestUserPrompt}
              isAuthenticated={isAuthenticated}
            />
          )}
        </div>

        <div ref={messagesEndRef} />
      </div>

      <div className="conversation-composer">
        {showRouteOptions ? (
          <div className="composer-route-options" role="group" aria-label="경로 옵션">
            <button
              type="button"
              className={mode === 'FASTEST' ? 'option-chip active' : 'option-chip'}
              onClick={() => onChangeMode('FASTEST')}
            >
              빠른 길
            </button>
            <button
              type="button"
              className={mode === 'EASIEST' ? 'option-chip active' : 'option-chip'}
              onClick={() => onChangeMode('EASIEST')}
            >
              편한 길
            </button>
            <button
              type="button"
              className={avoidRoad ? 'option-chip active' : 'option-chip'}
              aria-pressed={avoidRoad}
              onClick={onToggleAvoidRoad}
            >
              차도 피하기
            </button>
            <button
              type="button"
              className={avoidStairs ? 'option-chip active' : 'option-chip'}
              aria-pressed={avoidStairs}
              onClick={onToggleAvoidStairs}
            >
              계단 피하기
            </button>
          </div>
        ) : (
          <QuickPromptChips
            useMock={useMock}
            disabled={isInputBusy}
            onSelectPrompt={onSendMessage}
          />
        )}
        <Composer
          compact
          disabled={isInputBusy}
          placeholder={composerPlaceholder}
          onSubmit={onSendMessage}
        />
        <ComposerMetaBar remainingToday={remainingToday} compact />
      </div>
    </main>
  );
};
