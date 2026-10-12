import type { CSSProperties } from 'react';
import { History, Settings, User } from 'lucide-react';

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@project/ui';

import type { DesktopAuthUser } from '../../../../shared/types/auth-types.js';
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
    <header className="assistant-header border-b border-border bg-card/80 backdrop-blur-sm">
      <div
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground"
            aria-hidden="true"
          >
            CT
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-foreground">
              {productName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {activeView === 'settings'
                ? 'Settings'
                : activeView === 'profile'
                  ? 'Profile'
                  : activeView === 'history'
                    ? 'History'
                    : 'Assistant'}
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1"
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          <Badge variant="outline" className="mr-1 hidden sm:inline-flex">
            {environmentLabel}
          </Badge>

          {authenticatedUser ? (
            <TooltipProvider>
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Profile"
                        disabled={controlsDisabled || signingOut}
                      >
                        <User aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Profile</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-sm font-medium text-foreground">
                      {authenticatedUser.displayName?.trim() || 'Account'}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {authenticatedUser.email}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onOpenProfile();
                    }}
                  >
                    Professional profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onOpenHistory();
                    }}
                  >
                    Conversation history
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={signingOut}
                    onSelect={() => {
                      onSignOut();
                    }}
                  >
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={activeView === 'history' ? 'secondary' : 'ghost'}
                    size="icon-sm"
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
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {activeView === 'history' ? 'Back to Assistant' : 'Conversation history'}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={activeView === 'settings' ? 'secondary' : 'ghost'}
                    size="icon-sm"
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
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {activeView === 'settings' ? 'Back to Assistant' : 'Settings'}
                </TooltipContent>
              </Tooltip>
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
      <Separator />
    </header>
  );
}
