'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { ensurePaddleSandbox } from '../../../lib/paddle/paddle-js';
import {
  billingService,
  type CheckoutAttemptStatus,
  type CheckoutConfig,
} from '../services/billing-service';

type UiStatus =
  | 'idle'
  | 'starting'
  | 'overlay_open'
  | 'waiting_confirmation'
  | 'completed'
  | 'canceled'
  | 'unavailable'
  | 'error';

export function AccountBillingPanel() {
  const [config, setConfig] = useState<CheckoutConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uiStatus, setUiStatus] = useState<UiStatus>('idle');
  const [actionError, setActionError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<CheckoutAttemptStatus | null>(null);
  const startingRef = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await billingService.getCheckoutConfig(signal);
      setConfig(next);
      setUiStatus(next.available ? 'idle' : 'unavailable');
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setLoadError(toUserFacingApiMessage(err));
      setConfig(null);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const refreshAttempt = useCallback(async (attemptId: string) => {
    try {
      const next = await billingService.getCheckoutAttempt(attemptId);
      setAttempt(next);
      if (next.status === 'completed') {
        setUiStatus('completed');
      }
      return next;
    } catch (err) {
      setActionError(toUserFacingApiMessage(err));
      return null;
    }
  }, []);

  const startCheckout = useCallback(
    async (planId: string) => {
      if (startingRef.current || !config?.available || !config.clientToken) {
        return;
      }
      startingRef.current = true;
      setActionError(null);
      setUiStatus('starting');
      try {
        const created = await billingService.createCheckoutTransaction(planId);
        setAttempt({
          id: created.checkoutAttemptId,
          planId,
          status: 'provider_created',
          paddleTransactionId: created.transactionId,
          failureCode: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

        const paddle = await ensurePaddleSandbox(config.clientToken);
        setUiStatus('overlay_open');
        paddle.Checkout.open({ transactionId: created.transactionId });

        // Browser overlay / return is not payment proof — poll authorized backend status.
        setUiStatus('waiting_confirmation');
        await refreshAttempt(created.checkoutAttemptId);
      } catch (err) {
        setUiStatus('error');
        setActionError(toUserFacingApiMessage(err));
      } finally {
        startingRef.current = false;
      }
    },
    [config, refreshAttempt],
  );

  if (loading) {
    return <LoadingState label="Loading billing…" />;
  }

  if (loadError || !config) {
    return (
      <Stack gap="md">
        <Banner tone="error">{loadError ?? 'Unable to load billing.'}</Banner>
        <Button type="button" variant="outline" onClick={() => void load()}>
          Retry
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <PageHeader
        title="Billing"
        subtitle="Sandbox checkout via Paddle. Browser success is not payment confirmation."
      />

      {!config.available ? (
        <Banner tone="info">
          {config.unavailableReason ??
            'Checkout is unavailable until an operator configures Paddle sandbox credentials and Price IDs.'}
        </Banner>
      ) : (
        <Banner tone="info">
          Paddle runs in sandbox mode only. Completing checkout does not grant product entitlements
          until a later billing milestone.
        </Banner>
      )}

      {actionError ? <Banner tone="error">{actionError}</Banner> : null}

      {uiStatus === 'completed' ? (
        <Banner tone="success">
          Verified checkout completion was recorded for this account. Subscription access is not
          activated in this milestone.
        </Banner>
      ) : null}

      {uiStatus === 'waiting_confirmation' ? (
        <Banner tone="info">
          Waiting for verified payment confirmation from the server. Closing the overlay is not
          proof of payment.
        </Banner>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Checkout options</CardTitle>
          <CardDescription>
            Plans are server-controlled. Prices come from your Paddle sandbox catalog — this app
            does not publish commercial pricing.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {config.plans.map((plan) => (
            <div
              key={plan.planId}
              className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">{plan.label}</p>
                <p className="text-sm text-muted-foreground">{plan.description}</p>
              </div>
              <Button
                type="button"
                disabled={!plan.available || uiStatus === 'starting' || startingRef.current}
                onClick={() => void startCheckout(plan.planId)}
              >
                {uiStatus === 'starting' ? 'Starting…' : 'Start sandbox checkout'}
              </Button>
            </div>
          ))}
          {config.plans.length === 0 ? (
            <p className="text-sm text-muted-foreground">No checkout plans are configured.</p>
          ) : null}
        </CardContent>
      </Card>

      {attempt ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Latest checkout attempt</CardTitle>
            <CardDescription>
              Status is loaded from your account record. Transaction ids are not authoritative from
              the URL.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <p>
              <span className="text-muted-foreground">Attempt:</span>{' '}
              <span className="font-mono text-xs">{attempt.id}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Plan:</span> {attempt.planId}
            </p>
            <p>
              <span className="text-muted-foreground">Status:</span> {attempt.status}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void refreshAttempt(attempt.id)}
            >
              Refresh status
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
