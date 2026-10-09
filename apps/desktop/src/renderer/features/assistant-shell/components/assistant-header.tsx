import type { CSSProperties } from 'react';

import { Badge, Separator } from '@project/ui';

import { WindowControls } from '../../../components/window-controls/window-controls.js';

export interface AssistantHeaderProps {
  readonly productName: string;
  readonly environmentLabel: string;
  readonly alwaysOnTop: boolean;
  readonly controlsDisabled?: boolean;
  readonly onMinimize: () => void;
  readonly onToggleAlwaysOnTop: () => void;
  readonly onClose: () => void;
}

export function AssistantHeader({
  productName,
  environmentLabel,
  alwaysOnTop,
  controlsDisabled = false,
  onMinimize,
  onToggleAlwaysOnTop,
  onClose,
}: AssistantHeaderProps) {
  return (
    <header className="assistant-header border-b border-border bg-card/80 backdrop-blur-sm">
      <div
        className="flex items-center justify-between gap-3 px-3 py-2"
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
            <p className="truncate text-xs text-muted-foreground">Assistant shell</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="hidden sm:inline-flex">
            {environmentLabel}
          </Badge>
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
