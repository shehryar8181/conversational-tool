import { CapabilityBento } from './home/capability-bento';
import { HomeHero } from './home/home-hero';
import {
  ControlSection,
  FactsStrip,
  FinalCta,
  JourneySection,
  Manifesto,
  MomentsMarquee,
} from './home/home-story';
import { ModesRail } from './home/modes-rail';
import { MomentWalkthrough } from './home/moment-walkthrough';
import { UseCaseStack } from './home/use-case-stack';

export function HomeMarketingPage() {
  return (
    <>
      <HomeHero />
      <MomentsMarquee />
      <Manifesto />
      <FactsStrip />
      <MomentWalkthrough />
      <ModesRail />
      <UseCaseStack />
      <CapabilityBento />
      <ControlSection />
      <JourneySection />
      <FinalCta />
    </>
  );
}
