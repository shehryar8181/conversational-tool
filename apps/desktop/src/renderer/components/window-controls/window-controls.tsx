import type { CSSProperties } from 'react';
import { Minus, Pin, PinOff, X } from 'lucide-react';

import { Button, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@project/ui';

export interface WindowControlsProps {
  readonly alwaysOnTop: boolean;
  readonly disabled?: boolean;
  readonly onMinimize: () => void;
  readonly onToggleAlwaysOnTop: () => void;
  readonly onClose: () => void;
}

export function WindowControls({
  alwaysOnTop,
  disabled = false,
  onMinimize,
  onToggleAlwaysOnTop,
  onClose,
}: WindowControlsProps) {
  return (
    <TooltipProvider>
      <div
        className="window-controls flex items-center gap-1"
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={alwaysOnTop ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label={alwaysOnTop ? 'Disable always on top' : 'Enable always on top'}
              aria-pressed={alwaysOnTop}
              disabled={disabled}
              onClick={onToggleAlwaysOnTop}
            >
              {alwaysOnTop ? <Pin aria-hidden="true" /> : <PinOff aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Always on top</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Minimize window"
              disabled={disabled}
              onClick={onMinimize}
            >
              <Minus aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Minimize</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close window"
              disabled={disabled}
              onClick={onClose}
            >
              <X aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Close</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
