import type { CSSProperties } from 'react';
import { History, LogOut, Settings, UserRound } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@project/ui';

import type { DesktopAuthUser } from '../../../../shared/types/auth-types.js';
import { CueMark } from '../../../brand/cue-mark.js';
import { WindowControls } from '../../../components/window-controls/window-controls.js';

export interface AssistantHeaderProps {
  readonly productName: string;
  readonly environmentLabel: string;
  readonly alwaysOnTop: boolean;
  readonly controlsDisabled?: boolean;
  readonly authenticatedUser: DesktopAuthUser | null;
  readonly activeView: 'assistant' | 'settings' | 'profile' | 'history';
  readonly signingOut?: boolean;
  readonly onOpenSettings: () => void;
  readonly onOpenAssistant: () => void;
  readonly onOpenProfile: () => void;
  readonly onOpenHistory: () => void;
  readonly onSignOut: () => void;
  readonly onMinimize: () => void;
  readonly onToggleAlwaysOnTop: () => void;
  readonly onClose: () => void;
}

const VIEW_LABELS: Record<AssistantHeaderProps['activeView'], string> = {
  assistant: 'Assistant',
  settings: 'Settings',
  profile: 'Profile',
  history: 'History',
};

function initialsFor(user: DesktopAuthUser): string {
  const source = user.displayName?.trim() || user.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0]![0]}${parts[1]![0]}` : source.slice(0, 2);
  return letters.toUpperCase();
}

export function AssistantHeader({
  productName,
  environmentLabel,
  alwaysOnTop,
  controlsDisabled = false,
  authenticatedUser,
  activeView,
  signingOut = false,
  onOpenSettings,
  onOpenAssistant,
  onOpenProfile,
  onOpenHistory,
  onSignOut,
  onMinimize,
  onToggleAlwaysOnTop,
  onClose,
}: AssistantHeaderProps) {
  return (
    <header className="assistant-header cue-header relative z-10">
      <div
        className="flex h-12 items-center justify-between gap-2 pr-2 pl-3"
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <CueMark className="size-[26px] shrink-0 drop-shadow-[0_4px_10px_rgba(109,91,255,0.45)]" />
          <div className="flex min-w-0 items-baseline gap-2">
            <p className="cue-wordmark truncate text-[15px] text-foreground">{productName}</p>
            {authenticatedUser ? (
              <>
                <span className="h-3 w-px shrink-0 self-center bg-border" aria-hidden="true" />
                <p className="truncate text-xs font-medium text-muted-foreground">
                  {VIEW_LABELS[activeView]}
                </p>
              </>
            ) : null}
          </div>
        </div>

        <div
          className="flex items-center gap-0.5"
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          <span className="cue-chip mr-1 hidden sm:inline-flex">{environmentLabel}</span>

          {authenticatedUser ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="cue-window-btn"
                    aria-label="Conversation history"
                    aria-pressed={activeView === 'history'}
                    disabled={controlsDisabled || signingOut}
                    data-testid="conversation-history-open"
                    onClick={() => {
                      if (activeView === 'history') {
                        onOpenAssistant();
                      } else {
                        onOpenHistory();
                      }
                    }}
                  >
                    <History aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {activeView === 'history' ? 'Back to Assistant' : 'Conversation history'}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="cue-window-btn"
                    aria-label="Settings"
                    aria-pressed={activeView === 'settings'}
                    disabled={controlsDisabled}
                    onClick={() => {
                      if (activeView === 'settings') {
                        onOpenAssistant();
                      } else {
                        onOpenSettings();
                      }
                    }}
                  >
                    <Settings aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {activeView === 'settings' ? 'Back to Assistant' : 'Settings'}
                </TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="mx-1 grid size-7 place-items-center rounded-full bg-[image:var(--brand-gradient)] p-px transition-transform hover:scale-105 disabled:opacity-50"
                        aria-label="Profile"
                        disabled={controlsDisabled || signingOut}
                      >
                        <span
                          className="grid size-full place-items-center rounded-full bg-background text-[10px] font-semibold tracking-wide text-foreground"
                          aria-hidden="true"
                        >
                          {initialsFor(authenticatedUser)}
                        </span>
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Profile</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="flex items-center gap-3 py-2 font-normal">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-[image:var(--brand-gradient)] text-xs font-semibold text-white"
                      aria-hidden="true"
                    >
                      {initialsFor(authenticatedUser)}
                    </span>
                    <span className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {authenticatedUser.displayName?.trim() || 'Account'}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {authenticatedUser.email}
                      </p>
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onOpenProfile();
                    }}
                  >
                    <UserRound aria-hidden="true" />
                    Professional profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onOpenHistory();
                    }}
                  >
                    <History aria-hidden="true" />
                    Conversation history
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onSignOut();
                    }}
                  >
                    <LogOut aria-hidden="true" />
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
            </TooltipProvider>
          ) : null}

          <WindowControls
            alwaysOnTop={alwaysOnTop}
            disabled={controlsDisabled}
            onMinimize={onMinimize}
            onToggleAlwaysOnTop={onToggleAlwaysOnTop}
            onClose={onClose}
          />
        </div>
      </div>
    </header>
  );
}
