import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Alert, AlertDescription, AlertTitle } from './alert.js';
import { Badge } from './badge.js';
import { StatusLabel } from './status-label.js';

describe('Badge, Alert, and StatusLabel', () => {
  it('exposes meaningful accessible output', () => {
    render(
      <>
        <Badge>Admin</Badge>
        <Alert variant="destructive">
          <AlertTitle>Unable to continue</AlertTitle>
          <AlertDescription>Check your credentials and try again.</AlertDescription>
        </Alert>
        <StatusLabel tone="success" label="Active" />
      </>,
    );

    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/unable to continue/i);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });
});
