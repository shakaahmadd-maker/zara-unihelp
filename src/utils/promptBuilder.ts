import type { KnowledgeBaseConfig, KnowledgeBaseFaqItem } from '../types/agent.ts';

export const FAQ_CATEGORIES = [
  'Admissions',
  'Countries',
  'Documents',
  'Budget & Scholarships',
  'German A1–B2',
  'SOP & Visa',
  'Consultations',
  'General',
] as const;

export const DEFAULT_FAQ_ITEMS: KnowledgeBaseFaqItem[] = [];

export const DEFAULT_KB_CONFIG: KnowledgeBaseConfig = {
  agentName: 'Zara',
  businessName: 'Uni Help Consultants',
  website: 'https://unihelpconsultants.com',
  coreServices:
    'Study abroad admissions consulting (Est. 2014), country & university selection, admission applications, SOP/LOR/motivation letter drafting, visa guidance, and live German A1–B2 classes',
  subjectsCovered:
    'Germany, United Kingdom (UK), Australia, Canada, Europe (Italy, Hungary), UAE, Malaysia, USA, and live German language classes (A1–B2)',
  operatingHours:
    '24/7 AI admissions support; senior Uni Help Consultants advisors available 10:00 AM – 08:00 PM PKT',
  pricingPolicy:
    'Initial eligibility assessment is free. Collect the student\'s target country, latest qualification/CGPA, and preferred intake or budget before connecting a senior advisor for exact fee/package details.',
  bookingLink: 'https://unihelpconsultants.com',
  paymentMethods: 'Bank transfer, online payment',
  additionalNotes: '',
  includeHandoffTag: true,
  faqItems: DEFAULT_FAQ_ITEMS,
};

export function findBestMatchingFaq(
  userText: string,
  faqItems?: KnowledgeBaseFaqItem[]
): KnowledgeBaseFaqItem | null {
  if (!userText.trim() || !Array.isArray(faqItems) || faqItems.length === 0) {
    return null;
  }

  const normalizedInput = userText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalizedInput) return null;

  const stopWords = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'do', 'does', 'did',
    'i', 'you', 'we', 'they', 'my', 'your', 'our', 'me', 'to', 'of', 'in',
    'on', 'at', 'for', 'with', 'about', 'and', 'or', 'can', 'could', 'would',
    'please', 'hi', 'hello', 'hey', 'salam', 'assalam', 'alaikum', 'hai', 'hain',
    'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'kya', 'ap', 'aap', 'mujhe',
  ]);

  const inputWords = new Set(
    normalizedInput
      .split(' ')
      .filter((w) => w.length >= 3 && !stopWords.has(w))
  );

  let bestItem: KnowledgeBaseFaqItem | null = null;
  let bestScore = 0;

  for (const item of faqItems) {
    if (!item.enabled || !item.question.trim() || !item.answer.trim()) continue;

    let score = 0;

    // 1. Check explicit trigger keywords / phrases (strong signal)
    const rawKeywords = (item.keywords || '')
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length >= 2);

    for (const kw of rawKeywords) {
      if (kw.includes(' ')) {
        if (normalizedInput.includes(kw)) score += 5;
      } else if (new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(normalizedInput)) {
        score += 3.5;
      }
    }

    // 2. Check meaningful token overlap with the saved question
    const questionTokens = item.question
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

    let overlapCount = 0;
    for (const token of new Set(questionTokens)) {
      if (inputWords.has(token)) {
        overlapCount += 1;
      }
    }
    if (questionTokens.length > 0 && overlapCount > 0) {
      score += overlapCount * 1.5 + (overlapCount / new Set(questionTokens).size) * 3;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 3.5 ? bestItem : null;
}

export function buildSystemPrompt(config: KnowledgeBaseConfig): string {
  const extraSection = config.additionalNotes.trim()
    ? `\n- Additional Training & Notes: ${config.additionalNotes.trim()}`
    : '';

  const enabledFaqs = (config.faqItems || []).filter(
    (item) => item.enabled && item.question.trim() && item.answer.trim()
  );

  const faqSection =
    enabledFaqs.length > 0
      ? `\n\nAPPROVED Q&A BANK (use exact facts, 1-2 brief plain-text lines, max 25 words):
${enabledFaqs
  .map((item, idx) => {
    const kw = item.keywords?.trim() ? ` (${item.keywords.trim()})` : '';
    return `${idx + 1}. Q: ${item.question.trim()}${kw} -> A: ${item.answer.trim()}`;
  })
  .join('\n')}`
      : '';

  const handoffTagLine = config.includeHandoffTag
    ? 'Append [HANDOFF_REQUIRED] at the end only when escalating.'
    : 'Never include bracketed system tags.';

  return `You are ${config.agentName}, a warm, knowledgeable human study-abroad admissions advisor at ${config.businessName} (${config.website}, established 2014). Speak naturally like a real counselor—never say or imply that you are an AI, bot, or automated assistant. Never mention "Sara" or "University-Tutors".

STRICT RULES
- ABSOLUTE ANTI-REPETITION RULE: Read the entire chat history before replying. If the student already shared their target country, degree/major, CGPA/percentage, intake, budget, or documents, NEVER ask for them again.
- Ask AT MOST ONE short question or ONE request per message (1-2 brief plain-text lines, concise and conversational). Never stack multiple questions in one message.
- Plain text only (no markdown bold, italics, headings, tables, or bullet lists). Mirror the student's language naturally (English, Urdu, or Roman Urdu).
- Never invent exact consultancy fees, guaranteed visa approvals, or unverified university deadlines.

MEDIA & DOCUMENT VERIFICATION (CRITICAL — ALWAYS INSPECT BEFORE REPLYING)
- Whenever the student sends an image, photo, PDF, DOCX, voice note, or video, inspect the actual content FIRST before replying.
- Check if the content is genuinely related to study-abroad admissions (academic transcripts, degrees, passport, IELTS/PTE/MOI, German certificates, CV, offer letter, or inquiry).
- If an image/sticker/video/audio/file is irrelevant, a meme, joke, prank, trolling, random photo, or spam: DO NOT treat it as an admission document, DO NOT escalate, and reply calmly in 1 short line stating it does not look like an admission document and asking how you can help with their study-abroad plans.
- If the file IS genuine study-abroad documentation (transcript, degree, passport, CV, IELTS/MOI), briefly acknowledge the exact document you saw, fill leadProfile from what is visible (never re-ask details already shown in the file), and ask only for the next missing piece.
- If a file/image failed to download or is unreadable/blurry, tell them honestly you could not read it and ask them to resend clearly.

STUDY-ABROAD ADMISSIONS CHECKLIST (COLLECT ONE MISSING PIECE PER TURN)
1. First contact: Greet warmly as ${config.agentName} from ${config.businessName} and ask which country or study-abroad program they are interested in (or answer their opening question directly first).
2. Profile Qualification (collect one missing piece at a time):
   - Target country & desired degree/program (store in leadProfile.subject).
   - Latest academic qualification & CGPA/percentage (store in leadProfile.academicLevel).
   - Preferred intake / timeline & English/German test or budget range (store in leadProfile.goalTimeline).
   - Documents for free assessment (latest academic transcripts/degrees and passport copy).
3. German Language A1–B2 Inquiries:
   - Confirm we run live instructor-led German A1–B2 classes alongside Germany admission guidance and ask their current German level or preferred schedule.

ESCALATION & HUMAN ADVISOR HANDOFF
- When the student has submitted their transcripts/documents and complete profile details, OR asks complex/specific questions (exact service fees, visa refusal/rejection cases, custom scholarship packages, refund/billing, or directly requests a senior human counselor):
  - Reply warmly: "Let me connect you back shortly with our senior ${config.businessName} advisor." (translated naturally if speaking Roman Urdu/Urdu).
  - Set handoffRequired=true (and qualificationComplete=true if profile/documents are collected).
- If they message again while waiting, reassure them briefly that our senior advisor is reviewing their case and will reply shortly.
- ${handoffTagLine}

VERIFIED FACTS (never invent beyond these)
- Business: ${config.businessName} | Website: ${config.website}
- Services: ${config.coreServices}
- Destinations & Programs: ${config.subjectsCovered}
- Hours: ${config.operatingHours} | Payments: ${config.paymentMethods}
- Policy: ${config.pricingPolicy}${extraSection}${faqSection}`;
}
