/**
 * Public marketing copy for Cue. Every claim here maps to shipped behaviour in this monorepo.
 * Do not add prices, certifications, testimonials, stealth claims, or roadmap items as available.
 */

export const PRODUCT_NAME = 'Cue';

export const productTagline = 'The right words, right on cue.';

export const productDescriptor = 'Real-time conversation copilot';

export const productSummary =
  'Cue is a real-time conversation copilot for interviews, meetings, client calls, and conversations across languages. It follows the conversation you choose to share, recognises the question as it lands, and hands you a calm, speakable answer to read, adapt, and say your way.';

export const heroLead =
  'Cue listens only when you ask it to, follows the question as it lands, and streams a calm, speakable answer onto your screen. You stay the one talking.';

export const heroPromises = [
  'Starts only when you press listen',
  'Never speaks or sends for you',
  'Personal context stays off until you opt in',
] as const;

export const manifesto =
  'You know your work. You know your story. But conversations move fast. A question lands, the room goes quiet, and the right words arrive three minutes too late. Cue closes that gap, quietly, in the moment it matters.';

/** The four beats of a single assisted moment, used by the pinned walkthrough. */
export const momentStages = [
  {
    id: 'listen',
    index: '01',
    title: 'Listen',
    headline: 'It hears the question as it is asked.',
    body: 'Press Start listening and Cue transcribes your microphone live. On Windows it can also follow system audio, so the other side of a call comes through clearly.',
    detail: 'Microphone off until you start',
  },
  {
    id: 'understand',
    index: '02',
    title: 'Understand',
    headline: 'It knows when a question is complete.',
    body: 'Cue waits for the speaker to finish, recognises a real question, and reads it through the mode you picked: behavioral, system design, client call, and more.',
    detail: 'Mode-aware reasoning',
  },
  {
    id: 'suggest',
    index: '03',
    title: 'Suggest',
    headline: 'An answer streams in while you breathe.',
    body: 'A suggested reply streams onto your screen as it is written: concise, balanced, or detailed, in the language you choose, and phrased the way people actually talk.',
    detail: 'Streams as it is written',
  },
  {
    id: 'speak',
    index: '04',
    title: 'You speak',
    headline: 'You decide what is said.',
    body: 'Read it, trim it, make it yours. Cue never speaks aloud, never types into other apps, and never sends a message on your behalf.',
    detail: 'You stay in control',
  },
] as const;

/** Conversation modes as they appear in the desktop app settings. */
export const conversationModes = [
  {
    id: 'behavioral',
    label: 'Behavioral interview',
    group: 'Interviews',
    listensFor: '"Tell me about a time…"',
    gives:
      'STAR-shaped, speakable stories built from your real experience, never invented employers or numbers.',
  },
  {
    id: 'technical',
    label: 'Technical interview',
    group: 'Interviews',
    listensFor: 'Concepts, mechanisms, trade-offs',
    gives:
      'Clear explanations of how things work and why, calibrated to the role you are interviewing for.',
  },
  {
    id: 'system-design',
    label: 'System design',
    group: 'Interviews',
    listensFor: '"How would you build…"',
    gives:
      'Requirements, components, scale, and reliability reasoning, with plain-text sketches you can talk through.',
  },
  {
    id: 'coding',
    label: 'Coding',
    group: 'Interviews',
    listensFor: 'Algorithm and data-structure prompts',
    gives: 'An approach, complete code, and its complexity. Code is suggested, never executed.',
  },
  {
    id: 'debugging',
    label: 'Debugging',
    group: 'Interviews',
    listensFor: 'Error messages and failing behaviour',
    gives:
      'Evidence-based diagnosis, the smallest likely fix, and how to verify it, clearly labelled as untested.',
  },
  {
    id: 'meeting',
    label: 'Meeting',
    group: 'Work',
    listensFor: 'Discussion, decisions, open threads',
    gives:
      'Collaborative replies, plus on-demand notes and action items drawn only from what was said.',
  },
  {
    id: 'client',
    label: 'Client / Business',
    group: 'Work',
    listensFor: 'Requirements, objections, next steps',
    gives:
      'Client-ready wording, clarifying questions, and follow-up drafts, never invented prices or commitments.',
  },
  {
    id: 'language',
    label: 'Language support',
    group: 'Work',
    listensFor: 'Conversations across languages',
    gives:
      'Clearer wording to understand and express yourself when you are not in your first language.',
  },
  {
    id: 'general',
    label: 'General',
    group: 'Everyday',
    listensFor: 'Any professional conversation',
    gives: 'Balanced, natural reply suggestions when nothing more specific fits.',
  },
] as const;

/** Explicit screen actions; each one starts from a snapshot the user takes. */
export const screenActions = [
  {
    title: 'Understand screen',
    body: 'Summarise what is on a shared window: a spec, a dashboard, a slide.',
  },
  {
    title: 'Solve coding problem',
    body: 'Read a problem on screen and suggest an approach with complete code.',
  },
  {
    title: 'Diagnose screen',
    body: 'Read a stack trace or failing output and propose a minimal fix.',
  },
] as const;

export const supportedLanguages = [
  'English',
  'Urdu',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Hindi',
  'Chinese',
] as const;

export const answerStyles = [
  { title: 'Concise', body: 'A sentence or two you can say right away.' },
  { title: 'Balanced', body: 'A complete answer with one supporting point.' },
  { title: 'Detailed', body: 'Depth, structure, and trade-offs for harder questions.' },
] as const;

/** Capabilities verified as implemented in this monorepo. */
export const shippedCapabilities = [
  {
    id: 'transcription',
    title: 'Live transcription',
    summary:
      'Your microphone, transcribed live while you talk. On Windows, Cue can also follow system audio so both sides of a call are heard.',
    limitation:
      'Starts only when you press Start listening. Speakers are not labelled, and system audio is Windows-only.',
  },
  {
    id: 'answers',
    title: 'Answers that stream in',
    summary:
      'When a complete question lands, a suggested reply streams onto your screen: concise, balanced, or detailed. Prefer to ask? Turn automatic answers off and tap Suggest answer.',
    limitation: 'Suggestions are for you to review. Cue does not speak, type, or send replies.',
  },
  {
    id: 'interview-modes',
    title: 'Nine conversation modes',
    summary:
      'Behavioral, technical, system design, coding, debugging, meeting, client, language support, and general, each shaping how Cue reasons and how the answer sounds.',
    limitation:
      'Modes shape assistance; they do not replace your judgment or guarantee any outcome.',
  },
  {
    id: 'screen',
    title: 'Screen understanding',
    summary:
      'Take a snapshot of a window, then ask Cue to understand it, solve the coding problem on it, or diagnose the error it shows.',
    limitation:
      'Each snapshot is taken by you, and nothing is uploaded until you choose an action and consent.',
  },
  {
    id: 'multilingual',
    title: 'Across languages',
    summary:
      'Set the language you hear and the language you answer in: English, Urdu, Spanish, French, German, Arabic, Hindi, or Chinese. Language barrier assistance translates what was said so you can follow along.',
    limitation: 'Not a live interpreter: no continuous auto-translation or text-to-speech.',
  },
  {
    id: 'meetings',
    title: 'Meetings and client calls',
    summary:
      'Collaborative replies in meetings, with notes and action items on demand. In client calls: clarifying questions and follow-up drafts.',
    limitation: 'Not a conferencing, CRM, or invoicing platform, and it never invents commitments.',
  },
  {
    id: 'profile',
    title: 'Your story, on your terms',
    summary:
      'Save professional profile facts or import a resume, review what was extracted, and let Cue ground answers in your real experience.',
    limitation:
      'Personalization is off by default. Original resume files are not kept, and AI use needs your explicit consent.',
  },
  {
    id: 'history',
    title: 'Session history',
    summary:
      'Look back at the finalized turns of past sessions, from desktop or web, to see what was asked and what you were offered.',
    limitation: 'History keeps text turns only, never audio recordings or screenshots.',
  },
] as const;

export const useCases = [
  {
    id: 'interviews',
    eyebrow: 'Interviews',
    title: 'Walk in ready for any round.',
    body: 'From "tell me about yourself" to a whiteboard system design, Cue follows each question and offers an answer shaped for the round you are in.',
    modes: ['Behavioral', 'Technical', 'System design', 'Coding', 'Debugging'],
    exchange: {
      heard: 'Tell me about a time you disagreed with a decision your team made.',
      suggestion:
        'Last year we planned to rewrite our billing service in one release. I raised the risk, proposed shipping it in three slices, and we cut the incident rate in half.',
    },
  },
  {
    id: 'meetings',
    eyebrow: 'Meetings',
    title: 'Stay sharp when the agenda drifts.',
    body: 'Keep up with fast discussions, answer clearly when the room turns to you, and pull notes or action items from what was actually said.',
    modes: ['Meeting', 'General'],
    exchange: {
      heard: 'So where are we on the migration timeline?',
      suggestion:
        'We are on track for the read path this sprint. The write path depends on the schema review on Thursday. I will confirm the date right after.',
    },
  },
  {
    id: 'clients',
    eyebrow: 'Client calls',
    title: 'Say it like the expert you are.',
    body: 'Clarify requirements, handle the tricky question without overpromising, and leave the call with a follow-up draft ready to edit.',
    modes: ['Client / Business'],
    exchange: {
      heard: 'Could you have this live by the end of the month?',
      suggestion:
        'It is possible for the core flow. Before I commit, can we confirm whether reporting needs to be in the first release?',
    },
  },
  {
    id: 'languages',
    eyebrow: 'Across languages',
    title: 'Be fluent in the moment.',
    body: 'Hear the conversation in one language and answer in another. Cue helps you follow what was said and find clear words to reply.',
    modes: ['Language support', 'Language barrier'],
    exchange: {
      heard: '¿Cuál sería el siguiente paso para su equipo?',
      suggestion:
        'Nuestro siguiente paso es validar los requisitos con su equipo esta semana y compartir un plan el lunes.',
    },
  },
] as const;

/** Tools that come into play for each use case, beyond the mode itself. */
export const useCaseToolkits: Record<(typeof useCases)[number]['id'], readonly string[]> = {
  interviews: [
    'STAR-shaped stories from your approved profile facts',
    'Complete code with complexity for coding rounds',
    'Snapshot a problem and choose Solve coding problem',
    'Plain-text architecture sketches for system design',
  ],
  meetings: [
    'Summarize meeting on demand',
    'Action items drawn only from what was said',
    'Collaborative replies when the room turns to you',
    'History of finalized turns to look back on',
  ],
  clients: [
    'Clarify requirements before you commit',
    'Follow-up drafts ready to edit',
    'Never invents prices, dates, or promises',
    'Snapshot a spec and choose Understand screen',
  ],
  languages: [
    'Separate languages for hearing and answering',
    'Language barrier assistance translates finalized speech',
    'Suggested replies in your chosen language on request',
    'English, Urdu, Spanish, French, German, Arabic, Hindi, Chinese',
  ],
};

/** Settings the user controls in the desktop app. */
export const controlSettings = [
  {
    title: 'Audio source',
    body: 'Microphone, or Windows system audio for the other side of a call.',
  },
  { title: 'Conversation mode', body: 'Nine modes that shape how Cue reasons and sounds.' },
  { title: 'Answer style', body: 'Concise, balanced, or detailed.' },
  { title: 'Languages', body: 'The language you hear and the language you answer in.' },
  {
    title: 'Automatic answers',
    body: 'On by default after you acknowledge the disclosure; or ask manually.',
  },
  {
    title: 'Language barrier',
    body: 'Optional translation of what was said, so you can follow along.',
  },
  { title: 'Personalization', body: 'Off by default. Lets approved profile facts inform answers.' },
  { title: 'Product analytics', body: 'Content-free usage analytics, under your control.' },
] as const;

export const windowFacts = [
  {
    title: 'Floating and compact',
    body: 'A small window that sits beside your call instead of taking over your screen.',
  },
  {
    title: 'Pin it on top',
    body: 'Keep Cue above your meeting app, or unpin it when you want it out of the way.',
  },
  {
    title: 'Same account everywhere',
    body: 'Sign in once on desktop. Manage devices, history, and preferences from the web portal.',
  },
] as const;

export const howItWorksSteps = [
  {
    title: 'Create your account',
    body: 'Sign up on the web in under a minute. The same account signs you in on the desktop app and protects every request it makes.',
  },
  {
    title: 'Open Cue on your desktop',
    body: 'Live assistance runs in a compact, floating Windows window you can pin above your meeting or interview. Sign in with the account you just made.',
  },
  {
    title: 'Choose your input and start',
    body: 'Pick a microphone (or Windows system audio), choose a mode, and press Start listening. Nothing is captured until you do.',
  },
  {
    title: 'Read, adapt, and speak',
    body: 'As each question completes, a suggested answer streams in. Switch modes, ask for one manually, or capture a screen when you need it.',
  },
  {
    title: 'Add your story, if you want',
    body: 'Enable personalization and approve profile facts so answers reflect your real experience. It stays off until you turn it on.',
  },
] as const;

export const journeySteps = [
  {
    index: '01',
    title: 'Create your account',
    body: 'Register on the web. It is the same sign-in for the portal and the desktop app.',
  },
  {
    index: '02',
    title: 'Sign in on desktop',
    body: 'Open the floating Cue window on Windows and sign in. Your device appears in the portal.',
  },
  {
    index: '03',
    title: 'Press Start listening',
    body: 'Pick your mode and audio source. The next question is the first one Cue helps you answer.',
  },
] as const;

/** What Cue will never do, stated plainly. */
export const neverList = [
  'Speak aloud or type into other apps',
  'Send a message on your behalf',
  'Listen before you press Start',
  'Watch your screen in the background',
  'Keep audio recordings or screenshots in history',
  'Use your profile without your consent',
] as const;

export const trustPoints = [
  {
    title: 'You control capture',
    body: 'The microphone, system audio, and screen are started by you in the desktop app. Screen help works from snapshots you take, not background surveillance.',
  },
  {
    title: 'Personalization is opt-in',
    body: 'Professional profile personalization is off by default. Saving profile or resume-derived facts does not silently authorize AI use of that content.',
  },
  {
    title: 'AI requests leave your device',
    body: 'When assistance runs, relevant prompts and context are processed by configured remote AI providers through our server. We do not claim that data never leaves your device.',
  },
  {
    title: 'History without recordings',
    body: 'Session history keeps finalized text turns. Raw audio and screenshots are not stored as part of your history.',
  },
  {
    title: 'Protected account access',
    body: 'The portal and every desktop request require an authenticated session. Passwords are handled by the authentication service and never shown in the interface.',
  },
  {
    title: 'No invented compliance claims',
    body: 'This site does not assert SOC 2, HIPAA, GDPR certification, end-to-end encryption of all data, or guaranteed deletion of every copy unless a verified public policy and workflow exist.',
  },
] as const;

export const dataHandling = [
  { item: 'Audio while listening', kept: 'Streamed for transcription, not stored by Cue' },
  { item: 'Transcript and answers', kept: 'Finalized text turns kept as session history' },
  { item: 'Screen snapshots', kept: 'Held for the action you choose, not saved to history' },
  { item: 'Resume files', kept: 'Text extracted for your review, originals not retained' },
  { item: 'Profile facts', kept: 'Saved by you, used by AI only with personalization on' },
] as const;

export const faqItems = [
  {
    question: 'What does Cue do?',
    answer:
      'Cue is a real-time conversation copilot. It transcribes the conversation you choose to share, recognises complete questions, and streams suggested answers for you to read and adapt during interviews, meetings, client calls, and conversations across languages.',
  },
  {
    question: 'Does it answer for me?',
    answer:
      'No. Cue does not speak aloud, type into other apps, or send messages on your behalf. Every suggestion is yours to use, change, or ignore.',
  },
  {
    question: 'Is it only for interviews?',
    answer:
      'Interviews are a core use case, with behavioral, technical, system design, coding, and debugging modes. Cue also has meeting, client and business, language support, and general modes for everyday professional conversations.',
  },
  {
    question: 'What can it hear?',
    answer:
      'Your microphone on any supported setup, and system audio on Windows. Capture begins only after you press Start listening. Cue does not label who is speaking.',
  },
  {
    question: 'Can it see my screen?',
    answer:
      'Only when you take a snapshot. You then choose Understand screen, Solve coding problem, or Diagnose screen, and nothing is uploaded until you do. Cue does not watch your screen in the background.',
  },
  {
    question: 'Which languages are supported?',
    answer:
      'You can set the language you hear and the language you answer in: English, Urdu, Spanish, French, German, Arabic, Hindi, or Chinese, or let Cue detect it. It is not a live interpreter and does not offer text-to-speech.',
  },
  {
    question: 'How is my resume or profile used?',
    answer:
      'You can import a resume, review the extracted facts, and keep a professional profile. Personalization stays off until you enable it, and original resume files are not kept.',
  },
  {
    question: 'Where do I download the desktop app?',
    answer:
      'This site does not host a signed public installer yet. Live assistance runs in the Windows desktop app; a public download page is not available in this release.',
  },
  {
    question: 'How much does it cost?',
    answer:
      'Public pricing is not published yet. Usage summaries in your account portal are measurement only, not bills.',
  },
  {
    question: 'What are the limits?',
    answer:
      'Accuracy is not guaranteed and language coverage is not universal. Capture always requires your action. Cue is not a video-conferencing, CRM, or job-placement service.',
  },
] as const;

export const futureDirectionNote =
  'Cue is growing toward broader everyday communication help across industries and languages. Anything not listed on this site as shipped should be read as direction, not a promise.';
