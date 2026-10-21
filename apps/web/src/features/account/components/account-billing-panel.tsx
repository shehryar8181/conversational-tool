'use client';

import { CreditCard } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { ensurePaddleCheckout } from '../../../lib/paddle/paddle-js';
import {
  billingService,
  type BillingState,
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

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'trialing':
      return 'Trialing';
    case 'past_due':
      return 'Past due — payment attention required';
    case 'paused':
      return 'Paused';
    case 'canceled':
      return 'Canceled';
    default:
      return status;
  }
}

export function AccountBillingPanel() {
  const [config, setConfig] = useState<CheckoutConfig | null>(null);
  const [billingState, setBillingState] = useState<BillingState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uiStatus, setUiStatus] = useState<UiStatus>('idle');
  const [actionError, setActionError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<CheckoutAttemptStatus | null>(null);
  const [portalPending, setPortalPending] = useState(false);
  const startingRef = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [nextConfig, nextState] = await Promise.all([
        billingService.getCheckoutConfig(signal),
        billingService.getBillingState(signal),
      ]);
      setConfig(nextConfig);
      setBillingState(nextState);
      setUiStatus(nextConfig.available ? 'idle' : 'unavailable');
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setLoadError(toUserFacingApiMessage(err));
      setConfig(null);
      setBillingState(null);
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
        setBillingState(await billingService.getBillingState());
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

        const paddle = await ensurePaddleCheckout(config.clientToken, config.environment);
        setUiStatus('overlay_open');
        paddle.Checkout.open({ transactionId: created.transactionId });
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

  const openPortal = useCallback(async () => {
    setPortalPending(true);
    setActionError(null);
    try {
      const { portalUrl } = await billingService.createPortalSession();
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(toUserFacingApiMessage(err));
    } finally {
      setPortalPending(false);
    }
  }, []);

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

  const subscription = billingState?.subscription ?? null;

  return (
    <Stack gap="md">
      <PageHeader
        icon={CreditCard}
        eyebrow="Plan"
        title="Billing"
        subtitle="Sandbox checkout and subscription status via Paddle. Browser success is not payment confirmation."
      />

      {!config.available ? (
        <Banner tone="info">
          {config.unavailableReason ??
            'Checkout is unavailable until an operator configures Paddle sandbox credentials and Price IDs.'}
        </Banner>
      ) : (
        <Banner tone="info">
          Paddle runs in sandbox mode only. Live billing validation remains a later milestone.
        </Banner>
      )}

      {actionError ? <Banner tone="error">{actionError}</Banner> : null}

      {subscription?.status === 'past_due' ? (
        <Banner tone="error">
          Your subscription is past due. Access is preserved during Paddle payment recovery — update
          payment details in the billing portal.
        </Banner>
      ) : null}

      {subscription?.scheduledChangeAction === 'cancel' ? (
        <Banner tone="info">
          Cancellation is scheduled
          {subscription.scheduledChangeEffectiveAt
            ? ` for ${new Date(subscription.scheduledChangeEffectiveAt).toLocaleString()}`
            : ''}
          . Access remains active until that change takes effect.
        </Banner>
      ) : null}

      {uiStatus === 'completed' ? (
        <Banner tone="success">
          Verified checkout completion was recorded. Subscription access updates from verified
          Paddle events, not from the browser overlay.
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
          <CardTitle className="text-base">Current subscription</CardTitle>
          <CardDescription>
            Status comes from verified server records. Query parameters are not payment proof.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          {!billingState?.hasSubscription || !subscription ? (
            <p className="text-muted-foreground">No subscription is linked to this account yet.</p>
          ) : (
            <>
              <p>
                <span className="text-muted-foreground">Plan:</span> {subscription.planId}
              </p>
              <p>
                <span className="text-muted-foreground">Status:</span>{' '}
                {formatStatusLabel(subscription.status)}
              </p>
              {subscription.nextBilledAt ? (
                <p>
                  <span className="text-muted-foreground">Next billing:</span>{' '}
                  {new Date(subscription.nextBilledAt).toLocaleString()}
                </p>
              ) : null}
              <p>
                <span className="text-muted-foreground">Entitlement policy:</span>{' '}
                {billingState.entitlementPolicyKey}
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={!billingState?.hasSubscription || portalPending}
              onClick={() => void openPortal()}
            >
              {portalPending ? 'Opening…' : 'Manage in Paddle portal'}
            </Button>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Refresh status
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Checkout options</CardTitle>
          <CardDescription>
            Plans are server-controlled. Prices come from your Paddle sandbox catalog.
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
            <CardDescription>Loaded from your account record only.</CardDescription>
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
            <Button type="button" variant="outline" onClick={() => void refreshAttempt(attempt.id)}>
              Refresh attempt
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
