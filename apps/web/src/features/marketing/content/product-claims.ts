/**
 * Public marketing copy grounded in shipped capabilities (M14–M36).
 * Do not list roadmap items as generally available.
 */

export const PRODUCT_NAME = 'Interview AI Assistant';

export const productTagline =
  'AI assistance for interviews, meetings, and professional conversations — when you choose to use it.';

export const productSummary =
  'Interview AI Assistant helps you understand what is being said and review suggested responses across interviews, workplace discussions, client conversations, and multilingual situations. It is a desktop-centered assistant with a web account portal — not an autopilot that speaks for you.';

/** Capabilities verified as implemented in this monorepo. */
export const shippedCapabilities = [
  {
    id: 'transcription',
    title: 'Live transcription',
    summary:
      'Capture microphone audio through the desktop app and receive server-side live transcription for an active session.',
    limitation: 'Requires an authenticated desktop session and an explicit microphone source.',
  },
  {
    id: 'answers',
    title: 'Context-aware reply suggestions',
    summary:
      'Receive AI-generated answer suggestions based on finalized conversational context, with optional humanization for a more natural tone.',
    limitation: 'Suggestions are for you to review — the product does not speak or send replies automatically.',
  },
  {
    id: 'interview-modes',
    title: 'Interview-oriented modes',
    summary:
      'Use specialized assistance modes for behavioral questions, technical discussion, system design, coding, and debugging contexts.',
    limitation: 'Modes shape prompting and assistance; they do not replace your judgment or guarantee interview outcomes.',
  },
  {
    id: 'screen',
    title: 'Screen-assisted reasoning',
    summary:
      'When you explicitly share a screen or window, vision-assisted help can support coding and debugging workflows.',
    limitation: 'Capture is user-initiated — not continuous background monitoring of your desktop.',
  },
  {
    id: 'multilingual',
    title: 'Multilingual assistance',
    summary:
      'Configure transcription and reply language preferences, with optional language-barrier translation and suggested replies.',
    limitation: 'Not a continuous auto-translate or text-to-speech product for every language.',
  },
  {
    id: 'meetings',
    title: 'Meeting and client conversations',
    summary:
      'Use meeting-oriented assistance and optional notes or action-item suggestions, plus client/business conversation modes.',
    limitation: 'Not a conferencing, CRM, or invoicing platform.',
  },
  {
    id: 'profile',
    title: 'Profile and resume context',
    summary:
      'Optionally save professional profile facts and import resume-derived information after your review. Personalization stays off until you enable it.',
    limitation: 'Resume files are not retained as a permanent document store; AI use of profile facts requires explicit consent.',
  },
] as const;

export const useCases = [
  {
    title: 'Job interviews',
    body: 'Follow questions as they are asked and review suggested responses in behavioral or technical interview contexts.',
  },
  {
    title: 'Workplace conversations',
    body: 'Get help clarifying points, structuring replies, and staying oriented during professional discussions.',
  },
  {
    title: 'Meetings and stakeholder discussions',
    body: 'Use meeting-oriented assistance and optional note or action-item suggestions when you want them.',
  },
  {
    title: 'Client and business conversations',
    body: 'Practice clearer professional communication without turning the product into a CRM or sales automation tool.',
  },
  {
    title: 'Language barriers',
    body: 'Apply language preferences and optional translation assistance when conversations cross languages.',
  },
  {
    title: 'Technical problem-solving',
    body: 'Combine transcript context with coding, debugging, or system-design assistance modes — including screen-assisted help when you share a window.',
  },
] as const;

export const howItWorksSteps = [
  {
    title: 'Open the desktop assistant',
    body: 'Interview AI Assistant’s live transcription and on-session assistance run in the desktop application. Package a local build with the project’s documented desktop tooling — public download hosting is not part of this release.',
  },
  {
    title: 'Sign in to your account',
    body: 'Create an account or sign in through the web portal. The same authentication protects API access used by the desktop app.',
  },
  {
    title: 'Start a session and choose your input',
    body: 'Begin an assistance session and select a microphone (and, when needed, an explicit screen or window source). Nothing is captured until you start.',
  },
  {
    title: 'Review suggestions',
    body: 'As transcript turns finalize, review AI suggestions, switch modes when appropriate, and decide what to say. The assistant does not send messages on your behalf.',
  },
  {
    title: 'Optional profile context',
    body: 'If you enable personalization and save approved profile facts, those facts may inform suggestions. Personalization remains off by default.',
  },
] as const;

export const trustPoints = [
  {
    title: 'You control capture',
    body: 'Microphone and screen input are started by you in the desktop app. Screen assistance is not continuous background surveillance.',
  },
  {
    title: 'Account authentication',
    body: 'Customer routes and API access require an authenticated session. Passwords are handled by the existing authentication service — never shown in the UI.',
  },
  {
    title: 'Personalization is opt-in',
    body: 'Professional profile personalization defaults to off. Saving profile or resume-derived facts does not silently authorize AI use of that content.',
  },
  {
    title: 'AI requests leave your device',
    body: 'When assistance runs, relevant prompts and context are processed by configured remote AI providers through the server. We do not claim that data never leaves your device.',
  },
  {
    title: 'Usage is measured, not billed here',
    body: 'AI usage can be summarized in your account portal. That measurement is not a price, invoice, or subscription charge.',
  },
  {
    title: 'No invented compliance claims',
    body: 'This site does not assert SOC 2, HIPAA, GDPR certification, end-to-end encryption of all data, or guaranteed deletion of every copy unless a verified public policy and workflow exist.',
  },
] as const;

export const faqItems = [
  {
    question: 'What does Interview AI Assistant do?',
    answer:
      'It helps you follow conversations and review AI-suggested replies during interviews, meetings, and other professional discussions you choose to run through the desktop assistant.',
  },
  {
    question: 'Is it only for interviews?',
    answer:
      'Interviews are a core use case, but the product also supports meeting, client/business, multilingual, and technical assistance modes. The long-term direction is broader communication assistance — current release support is limited to what those modes implement today.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Yes. Sign-in protects the API and account portal. You can create an account from the web registration page.',
  },
  {
    question: 'Where do I download the desktop app?',
    answer:
      'This marketing site does not host a signed public installer. Desktop packaging is documented for developers and operators; a public download distribution page is not available yet.',
  },
  {
    question: 'Does it automatically answer for me?',
    answer:
      'No. It provides suggestions for you to review. It does not send chat messages, speak aloud, or impersonate you in third-party apps.',
  },
  {
    question: 'How is my resume or profile used?',
    answer:
      'You can import and review resume-derived facts and maintain a professional profile. AI personalization stays off until you enable it. Opening account pages does not by itself send resume contents to providers.',
  },
  {
    question: 'Is pricing available?',
    answer:
      'Public pricing and subscriptions are not published on this site. Usage summaries in the account portal are measurement only — not bills.',
  },
  {
    question: 'What are the main limitations?',
    answer:
      'Accuracy is not guaranteed. Language coverage is not universal. Screen and audio capture require your explicit action. The product is not a video-conference, CRM, or job-placement service.',
  },
] as const;

export const futureDirectionNote =
  'Looking ahead, the product vision includes broader day-to-day communication assistance across industries and languages. Features that are not listed above as shipped should be treated as direction — not current guarantees.';
