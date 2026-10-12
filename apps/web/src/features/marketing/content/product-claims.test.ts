import { describe, expect, it } from 'vitest';

import {
  faqItems,
  howItWorksSteps,
  shippedCapabilities,
  trustPoints,
} from './product-claims';

describe('marketing product claims (M46)', () => {
  it('does not invent pricing or testimonials in FAQ answers', () => {
    const text = faqItems.map((item) => `${item.question} ${item.answer}`).join(' ');
    expect(text).not.toMatch(/\$\d|SOC\s*2|HIPAA|testimonial|5-star|guaranteed job/i);
    expect(text).toMatch(/not published|not available|does not/i);
  });

  it('documents that public download hosting is not available', () => {
    const downloadFaq = faqItems.find((item) => /download/i.test(item.question));
    expect(downloadFaq?.answer).toMatch(/not host|not available/i);
  });

  it('ships only named capability themes with limitations', () => {
    expect(shippedCapabilities.length).toBeGreaterThanOrEqual(5);
    for (const capability of shippedCapabilities) {
      expect(capability.limitation.length).toBeGreaterThan(10);
    }
  });

  it('trust copy acknowledges remote AI providers', () => {
    const aiTrust = trustPoints.find((item) => /AI requests leave/i.test(item.title));
    expect(aiTrust?.body).toMatch(/remote AI providers/i);
  });

  it('how-it-works mentions explicit capture sources', () => {
    const capture = howItWorksSteps.find((step) => /input/i.test(step.title));
    expect(capture?.body).toMatch(/microphone/i);
  });
});
