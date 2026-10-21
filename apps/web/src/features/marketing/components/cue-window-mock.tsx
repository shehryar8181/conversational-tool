'use client';

import {
  AudioLines,
  Copy,
  Eraser,
  History,
  MessageSquarePlus,
  Mic,
  Minus,
  Pin,
  Radio,
  ScreenShare,
  Settings,
  Sparkles,
  Square,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { CueMark } from '../../../brand/cue-mark';

export type MockStage = 'idle' | 'listen' | 'understand' | 'suggest' | 'speak';

type CueWindowMockProps = {
  stage: MockStage;
  heard: string;
  answer: string;
  mode: string;
  className?: string;
};

/** Reveals `text` character by character while `active`; shows it whole once `done`. */
function useTypedText(text: string, active: boolean, done: boolean, cps = 38) {
  const [count, setCount] = useState(done ? text.length : 0);

  useEffect(() => {
    if (done) {
      setCount(text.length);
      return;
    }
    if (!active) {
      setCount(0);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const next = Math.min(text.length, Math.floor(((now - start) / 1000) * cps));
      setCount(next);
      if (next < text.length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [text, active, done, cps]);

  return text.slice(0, count);
}

const ORDER: MockStage[] = ['idle', 'listen', 'understand', 'suggest', 'speak'];

function Waveform({ idle = false }: { readonly idle?: boolean }) {
  return (
    <span className="cue-replica__wave" data-idle={idle} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

/**
 * Faithful recreation of the floating Cue desktop window (420×560, frameless).
 * Chrome, labels, and controls match the assistant shell. Decorative only.
 */
export function CueWindowMock({ stage, heard, answer, mode, className }: CueWindowMockProps) {
  const at = ORDER.indexOf(stage);
  const heardText = useTypedText(heard, stage === 'listen', at > 1, 30);
  const answerText = useTypedText(answer, stage === 'suggest', at > 3, 60);
  const listening = stage === 'listen' || stage === 'understand' || stage === 'suggest';
  const generating = stage === 'understand' || stage === 'suggest';
  const showAnswer = at >= 3 && answerText.length > 0;

  return (
    <div
      className={['cue-replica', className].filter(Boolean).join(' ')}
      data-stage={stage}
      data-mode={mode}
      aria-hidden="true"
    >
      <div className="cue-replica__aurora" aria-hidden="true">
        <span />
      </div>
      <div className="cue-replica__grid" aria-hidden="true" />

      <header className="cue-replica__header">
        <div className="cue-replica__brand">
          <CueMark className="cue-replica__mark" />
          <p className="cue-replica__wordmark">Cue</p>
          <span className="cue-replica__rule" />
          <p className="cue-replica__view">Assistant</p>
        </div>
        <div className="cue-replica__header-actions">
          <span className="cue-replica__chip cue-replica__env">Development</span>
          <span className="cue-replica__win" data-pressed="false">
            <History />
          </span>
          <span className="cue-replica__win" data-pressed="false">
            <Settings />
          </span>
          <span className="cue-replica__avatar">AK</span>
          <span className="cue-replica__sep" />
          <span className="cue-replica__win" data-pressed="true">
            <Pin />
          </span>
          <span className="cue-replica__win">
            <Minus />
          </span>
          <span className="cue-replica__win" data-intent="close">
            <X />
          </span>
        </div>
      </header>

      <div className="cue-replica__body">
        <div className="cue-replica__chips">
          <span className="cue-replica__chip" data-tone={listening ? 'live' : undefined}>
            <span className="cue-replica__dot" data-pulse={listening} />
            {listening ? 'Listening' : 'Stopped'}
          </span>
          <span className="cue-replica__chip" data-tone="ok">
            <Wifi />
            Connected
          </span>
          <span className="cue-replica__chip">
            <Radio />
            Default microphone
          </span>
          {stage === 'understand' ? (
            <span className="cue-replica__chip" data-tone="brand">
              Checking question…
            </span>
          ) : null}
          {stage === 'suggest' ? (
            <span className="cue-replica__chip" data-tone="brand">
              Generating answer…
            </span>
          ) : null}
          <span className="cue-replica__chip" data-tone="brand">
            Session active
          </span>
        </div>

        <section className="cue-replica__surface" aria-label="Transcription">
          <div className="cue-replica__section-head">
            <div className="cue-replica__section-title">
              <AudioLines />
              <p>Transcription</p>
            </div>
            {stage === 'listen' ? (
              <span className="cue-replica__chip cue-replica__chip--live" data-tone="live">
                <Waveform />
                Live
              </span>
            ) : listening ? (
              <span className="cue-replica__signal">
                <Waveform idle />
              </span>
            ) : null}
          </div>
          <div className="cue-replica__copy">
            {heardText ? (
              <p data-live={stage === 'listen'}>
                {heardText}
                {stage === 'listen' ? <span className="cue-replica__caret" /> : null}
              </p>
            ) : (
              <p className="cue-replica__placeholder">
                Captured speech appears here. Long questions scroll; a new question replaces the
                previous turn after it is answered.
              </p>
            )}
          </div>
        </section>

        <section
          className="cue-replica__answer"
          data-generating={generating}
          aria-label="AI answer"
        >
          <div className="cue-replica__section-head">
            <div className="cue-replica__section-title">
              <CueMark variant="glyph" className="cue-replica__glyph" />
              <p>Answer</p>
              {generating ? (
                <span className="cue-replica__chip cue-replica__chip--live" data-tone="brand">
                  {stage === 'suggest' ? 'Generating answer…' : 'Checking question…'}
                </span>
              ) : null}
            </div>
            <span className="cue-replica__icon" data-size="sm" data-disabled={!showAnswer}>
              <Copy />
            </span>
          </div>
          <div className="cue-replica__copy">
            {showAnswer ? (
              <div className="cue-replica__answer-body">
                <p className="cue-replica__question">Q: {heard}</p>
                <p>
                  {answerText}
                  {stage === 'suggest' ? <span className="cue-replica__caret" /> : null}
                </p>
              </div>
            ) : generating ? (
              <div className="cue-replica__shimmer" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
            ) : (
              <p className="cue-replica__placeholder">
                Suggested answers appear here. A new answer replaces the previous one.
              </p>
            )}
          </div>
        </section>

        <div className="cue-replica__dock">
          <span className="cue-replica__orb" data-state={listening ? 'live' : 'idle'}>
            {listening ? (
              <>
                <span className="cue-replica__ring" />
                <span className="cue-replica__ring" />
                <Square />
              </>
            ) : (
              <Mic />
            )}
          </span>
          <span className="cue-replica__suggest" data-disabled={stage !== 'speak'}>
            <Sparkles />
            Suggest answer
          </span>
          <span className="cue-replica__icon">
            <ScreenShare />
          </span>
          <span className="cue-replica__icon" data-disabled={at < 1}>
            <Eraser />
          </span>
          <span className="cue-replica__icon">
            <MessageSquarePlus />
          </span>
        </div>
      </div>
    </div>
  );
}
