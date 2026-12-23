import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

type JoyLikelihood =
  | 'VERY_UNLIKELY'
  | 'UNLIKELY'
  | 'POSSIBLE'
  | 'LIKELY'
  | 'VERY_LIKELY'
  | 'NOT_APPLICABLE';

type NameSource =
  | 'visible_text'
  | 'user_provided'
  | 'fictional_character'
  | 'catalog'
  | 'unidentified';

interface PersonDetail {
  name: string;
  nameSource: NameSource;
  isPublicFigure: boolean;
  roleOrContext: string;
  clothingAndStyle?: string;
  whoTheyAre: string;
  famousFor: string;
  developedOrCreated: string;
  estimatedAge: string;
  gender: string;
  expression: string;
  confidenceNote: string;
}

interface PhotoProperties {
  format: string;
  dimensions: string;
  fileSize: string;
  framing: string;
  lighting: string;
  palette: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface FaceEntity {
  id: string;
  blob_name: string;
  image_public_url: string;
  timestamp: string;
  joy: JoyLikelihood;
  faceCount: number;
  observation: string;
  verificationStatus: string;
  agentSummary: string;
  setting: string;
  nameSource: NameSource;
  positiveHighlights: string[];
  photoProperties: PhotoProperties;
  persons: PersonDetail[];
  sources?: GroundingSource[];
  isSample?: boolean;
}

interface FeedbackItem {
  id: string;
  senderName: string;
  rating: number;
  message: string;
  createdAt: string;
}

interface CardVoteEntry {
  cardId: string;
  vote: 'up' | 'down';
  timestamp: string;
}

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
const REQUEST_BUDGET_MS = Number(process.env.REQUEST_BUDGET_MS) || 24000;
const PRIMARY_TIMEOUT_MS = Number(process.env.PRIMARY_TIMEOUT_MS) || 9500;
const GROUNDING_TIMEOUT_MS = Number(process.env.GROUNDING_TIMEOUT_MS) || 5500;

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict cap
const MAX_CHAT_MESSAGE_CHARS = 1000;

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const FEEDBACK_DB_PATH = path.resolve(DATA_DIR, 'feedback.json');
const ASSETS_IMAGES_DIR = path.resolve(ROOT_DIR, 'src', 'assets', 'images');
const DIST_ASSETS_IMAGES_DIR = path.resolve(ROOT_DIR, 'dist', 'src', 'assets', 'images');
const PUBLIC_AISTUDIO_DIR = path.resolve(ROOT_DIR, 'public', 'assets', 'aistudio');
const DIST_AISTUDIO_DIR = path.resolve(ROOT_DIR, 'dist', 'assets', 'aistudio');

const cardVoteLog: CardVoteEntry[] = [];

// Sliding-window IP rate limiter (10 uploads/min, 30 chat messages/min)
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string, bucketKey: string, maxRequests: number, windowMs = 60000): boolean {
  const now = Date.now();
  const key = `${bucketKey}:${ip}`;
  const existing = rateBuckets.get(key) ?? [];
  const recent = existing.filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function normalizeJoyLikelihood(raw: unknown): JoyLikelihood {
  const val = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  switch (val) {
    case 'VERY_LIKELY':
      return 'VERY_LIKELY';
    case 'LIKELY':
      return 'LIKELY';
    case 'POSSIBLE':
      return 'POSSIBLE';
    case 'UNLIKELY':
      return 'UNLIKELY';
    case 'VERY_UNLIKELY':
      return 'VERY_UNLIKELY';
    case 'NOT_APPLICABLE':
    default:
      return 'NOT_APPLICABLE';
  }
}

// Curated Read-Only Catalog: 12 Saved Cards (10 Public-Figure Profiles + 2 Holiday Scenes)
const INITIAL_SAMPLE_FACES: FaceEntity[] = [
  {
    id: 'sample-winter-portrait',
    blob_name: 'Winter_Market_Portrait.jpg',
    image_public_url: '/src/assets/images/winter_portrait_joyful_1796660063904.jpg',
    timestamp: '2026-12-07 15:49:30.440502+00:00',
    joy: 'VERY_LIKELY',
    faceCount: 1,
    observation: 'Warm, genuine smile outdoors beneath festive holiday lights.',
    verificationStatus: 'Agent Verified Portrait',
    agentSummary:
      'Observed one smiling visitor outdoors wearing cozy forest-green winter knitwear surrounded by glowing festive holiday lights.',
    setting: 'Outdoor evening holiday market illuminated by warm fairy lights',
    nameSource: 'unidentified',
    positiveHighlights: [
      'Radiant, welcoming expression and relaxed holiday poise',
      'Cozy seasonal knitwear and forest-green scarf framed by warm lights',
    ],
    photoProperties: {
      format: 'JPEG',
      dimensions: '1024 × 1024 px',
      fileSize: 'Sample Portrait',
      framing: 'Close-up outdoor portrait',
      lighting: 'Warm evening fairy-light bokeh',
      palette: 'Forest green, warm gold, soft ivory',
    },
    persons: [
      {
        name: 'Private Individual (Unidentified)',
        nameSource: 'unidentified',
        isPublicFigure: false,
        roleOrContext: 'Not estimated (private individual)',
        clothingAndStyle: 'Cozy cream knit winter sweater and forest-green scarf',
        whoTheyAre: 'Private holiday visitor captured in an outdoor winter portrait.',
        famousFor: 'Observable seasonal portrait style and cheerful winter expression',
        developedOrCreated: 'Not applicable (private portrait)',
        estimatedAge: 'Not estimated',
        gender: 'Not estimated',
        expression: 'Warm, radiant smile',
        confidenceNote: 'Unidentified private portrait — only visible clothing, expression, and setting described',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-holiday-hearth',
    blob_name: 'Alpine_Cabin_Hearth.jpg',
    image_public_url: '/src/assets/images/holiday_cabin_hearth_1796660063626.jpg',
    timestamp: '2026-12-07 15:45:52.167316+00:00',
    joy: 'NOT_APPLICABLE',
    faceCount: 0,
    observation: 'No human faces detected in this cozy pine-and-candlelight still life.',
    verificationStatus: 'Agent Verified Scene',
    agentSummary:
      'No human subjects present. Verified a peaceful alpine table scene featuring hot cocoa, fresh pine boughs, red berries, and brass candlesticks.',
    setting: 'Warm alpine cabin table by candlelight',
    nameSource: 'catalog',
    positiveHighlights: [
      'Inviting seasonal arrangement of evergreens, cocoa, and brass candlelight',
      'Balanced warm tones evocative of a calm winter gathering',
    ],
    photoProperties: {
      format: 'JPEG',
      dimensions: '1024 × 1024 px',
      fileSize: 'Sample Scene',
      framing: 'Tabletop still-life composition',
      lighting: 'Warm candlelight ambiance',
      palette: 'Deep evergreen, cranberry red, warm brass',
    },
    persons: [],
    isSample: true,
  },
  {
    id: 'sample-vijay-thalapathy',
    blob_name: 'Vijay_Thalapathy.jfif',
    image_public_url: '/assets/aistudio/images_2be99525.jfif',
    timestamp: '2026-12-08 08:00:00.000000+00:00',
    joy: 'VERY_LIKELY',
    faceCount: 1,
    observation: 'Warm, charismatic portrait smile with relaxed crossed-arms poise.',
    verificationStatus: 'Public Figure Verified · C. Joseph Vijay (Thalapathy)',
    agentSummary:
      'C. Joseph Vijay (popularly known as Vijay Thalapathy) is an iconic Indian film actor, founder of Tamilaga Vettri Kazhagam (TVK), and Tamil Nadu public leader, celebrated for blockbuster cinema performances and heartfelt social outreach.',
    setting: 'Warm indoor studio portrait beside golden lattice decor',
    nameSource: 'catalog',
    positiveHighlights: [
      'Over three decades of widely beloved cinema performances and philanthropy',
      'Founded Tamilaga Vettri Kazhagam (TVK) and inspired millions through cinema and public service',
    ],
    photoProperties: {
      format: 'JFIF (JPEG)',
      dimensions: '506 × 602 px',
      fileSize: '25.2 KB',
      framing: 'Waist-up studio portrait with arms crossed',
      lighting: 'Soft balanced indoor studio illumination',
      palette: 'Charcoal Black, Deep Navy, Warm Gold',
    },
    persons: [
      {
        name: 'C. Joseph Vijay (Vijay Thalapathy)',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Indian Film Actor, Playback Singer & TVK Leader',
        clothingAndStyle:
          'Casual black and deep-navy raglan crew-neck long-sleeve top with a subtle gold wrist bangle.',
        whoTheyAre:
          'Celebrated Indian cinema superstar and Tamilaga Vettri Kazhagam (TVK) leader widely known as Thalapathy Vijay.',
        famousFor:
          'Blockbuster Tamil cinema career (Ghilli, Thuppakki, Kaththi, Mersal, Master, Leo) and mass public following',
        developedOrCreated:
          'Founded Tamilaga Vettri Kazhagam (TVK) and grassroots welfare initiatives through Vijay Makkal Iyakkam',
        estimatedAge: 'Born 1974 (52)',
        gender: 'Male',
        expression: 'Charismatic, welcoming smile',
        confidenceNote: 'Saved profile with verified attached portrait',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-sundar-pichai',
    blob_name: 'Sundar_Pichai_Profile.svg',
    image_public_url: 'monogram:SP:tech:Sundar Pichai:CEO of Google & Alphabet',
    timestamp: '2026-12-08 07:55:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile highlighting global technology leadership at Google and Alphabet.',
    verificationStatus: 'Catalog Profile · Sundar Pichai',
    agentSummary:
      'Sundar Pichai serves as Chief Executive Officer of Google and Alphabet Inc., widely respected for guiding Chrome, Android, and global AI advancements with calm, collaborative leadership.',
    setting: 'Editorial Catalog Monogram · Global Technology',
    nameSource: 'catalog',
    positiveHighlights: [
      'Led development of Google Chrome and scaled Android globally before becoming CEO',
      'Stewarding Alphabet’s AI-first products and global digital infrastructure',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Parchment #FAF7F2',
    },
    persons: [
      {
        name: 'Sundar Pichai',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'CEO of Google and Alphabet Inc.',
        whoTheyAre: 'Indian-American business executive leading Google and its parent company Alphabet.',
        famousFor: 'Leading Google through its AI transformation and scaling Search, Android, and YouTube worldwide',
        developedOrCreated: 'Spearheaded the creation and launch of Google Chrome and ChromeOS',
        estimatedAge: 'Born 1972 (54)',
        gender: 'Male',
        expression: 'Warm, composed smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-joe-keery',
    blob_name: 'Joe_Keery_Profile.svg',
    image_public_url: 'monogram:JK:music:Joe Keery:Actor & Musician (Djo)',
    timestamp: '2026-12-08 07:50:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile celebrating screen performances and indie synth-pop music.',
    verificationStatus: 'Catalog Profile · Joe Keery',
    agentSummary:
      'Joe Keery is an American actor and musician (performing as Djo), admired internationally for his breakout portrayal of Steve Harrington in Stranger Things and acclaimed indie music releases.',
    setting: 'Editorial Catalog Monogram · Film & Music',
    nameSource: 'catalog',
    positiveHighlights: [
      'Fan-favorite performance across Stranger Things and versatile dramatic roles',
      'Critically praised indie synth-pop catalog and live tours as Djo',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Cranberry #A62626',
    },
    persons: [
      {
        name: 'Joe Keery',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Actor (Stranger Things) & Musician (Djo)',
        whoTheyAre: 'American screen actor and independent synth-pop recording artist.',
        famousFor: 'Playing Steve Harrington in Netflix’s Stranger Things and viral hit "End of Beginning"',
        developedOrCreated: 'Created solo musical project Djo (albums Twenty Twenty, DECIDE, The Crux)',
        estimatedAge: 'Born 1992 (34)',
        gender: 'Male',
        expression: 'Friendly, effortless poise',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-elon-musk',
    blob_name: 'Elon_Musk_Profile.svg',
    image_public_url: 'monogram:EM:space:Elon Musk:Entrepreneur (SpaceX & Tesla)',
    timestamp: '2026-12-08 07:45:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile highlighting reusable aerospace engineering and electric mobility.',
    verificationStatus: 'Catalog Profile · Elon Musk',
    agentSummary:
      'Elon Musk is Founder and Chief Engineer of SpaceX and CEO of Tesla, recognized globally for advancing orbital rocket reusability, satellite connectivity, and mainstream electric vehicles.',
    setting: 'Editorial Catalog Monogram · Aerospace & Clean Mobility',
    nameSource: 'catalog',
    positiveHighlights: [
      'Pioneered orbital-class reusable rockets and commercial spaceflight at SpaceX',
      'Accelerated worldwide adoption of electric vehicles and battery storage at Tesla',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Parchment #FAF7F2',
    },
    persons: [
      {
        name: 'Elon Musk',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Entrepreneur · Founder of SpaceX & CEO of Tesla',
        whoTheyAre: 'Technology entrepreneur and chief engineer leading SpaceX and Tesla.',
        famousFor: 'Commercializing reusable rockets, Starlink global internet, and electric vehicles',
        developedOrCreated: 'Co-founded Zip2, X.com/PayPal, SpaceX (Falcon/Starship), Neuralink, and xAI',
        estimatedAge: 'Born 1971 (55)',
        gender: 'Male',
        expression: 'Optimistic, engaging smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-jensen-huang',
    blob_name: 'Jensen_Huang_Profile.svg',
    image_public_url: 'monogram:JH:ai:Jensen Huang:Co-founder & CEO of NVIDIA',
    timestamp: '2026-12-08 07:40:00.000000+00:00',
    joy: 'VERY_LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile celebrating accelerated computing and GPU engineering.',
    verificationStatus: 'Catalog Profile · Jensen Huang',
    agentSummary:
      'Jensen Huang is the Co-founder, President, and CEO of NVIDIA, celebrated for envisioning programmable GPUs and building the accelerated computing ecosystem powering modern AI and scientific discovery.',
    setting: 'Editorial Catalog Monogram · Accelerated Computing',
    nameSource: 'catalog',
    positiveHighlights: [
      'Co-founded NVIDIA in 1993 and championed CUDA parallel computing architecture',
      'Positioned GPU computing as a foundational engine for scientific research and AI',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Cranberry #A62626',
    },
    persons: [
      {
        name: 'Jensen Huang',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Co-founder, President & CEO of NVIDIA',
        whoTheyAre: 'Electrical engineer and entrepreneur who co-founded semiconductor giant NVIDIA.',
        famousFor: 'Transforming graphics processors into the backbone of modern artificial intelligence',
        developedOrCreated: 'Co-founded NVIDIA, pioneered modern GPUs and the CUDA computing platform',
        estimatedAge: 'Born 1963 (63)',
        gender: 'Male',
        expression: 'Energetic, warm keynote smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-sudha-murty',
    blob_name: 'Sudha_Murty_Profile.svg',
    image_public_url: 'monogram:SM:books:Sudha Murty:Author, Philanthropist & MP',
    timestamp: '2026-12-08 07:35:00.000000+00:00',
    joy: 'VERY_LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile honoring decades of literature, education, and philanthropy.',
    verificationStatus: 'Catalog Profile · Sudha Murty',
    agentSummary:
      'Sudha Murty is an acclaimed Indian author, educator, Rajya Sabha Member of Parliament, and former Chairperson of the Infosys Foundation, deeply admired for rural education initiatives and heartwarming storytelling.',
    setting: 'Editorial Catalog Monogram · Literature & Philanthropy',
    nameSource: 'catalog',
    positiveHighlights: [
      'Authored beloved multilingual books celebrating kindness, wisdom, and everyday life',
      'Led Infosys Foundation programs supporting thousands of schools, libraries, and hospitals',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Parchment #FAF7F2',
    },
    persons: [
      {
        name: 'Sudha Murty',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Author, Philanthropist, Former Infosys Foundation Chair & Rajya Sabha MP',
        whoTheyAre: 'Indian computer engineer, celebrated author, philanthropist, and Member of Parliament.',
        famousFor: 'Padma Bhushan philanthropy and widely read children’s and non-fiction books',
        developedOrCreated: 'Built 70,000+ school libraries and public sanitation projects via Infosys Foundation',
        estimatedAge: 'Born 1950 (76)',
        gender: 'Female',
        expression: 'Gentle, radiant smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-narayana-murthy',
    blob_name: 'NR_Narayana_Murthy_Profile.svg',
    image_public_url: 'monogram:NM:enterprise:N. R. Narayana Murthy:Co-founder of Infosys',
    timestamp: '2026-12-08 07:30:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile honoring ethical entrepreneurship and software leadership.',
    verificationStatus: 'Catalog Profile · N. R. Narayana Murthy',
    agentSummary:
      'N. R. Narayana Murthy is the Co-founder and Chairman Emeritus of Infosys, widely respected as a pioneer of India’s global IT services industry and an advocate for transparent corporate governance.',
    setting: 'Editorial Catalog Monogram · Software & Governance',
    nameSource: 'catalog',
    positiveHighlights: [
      'Co-founded Infosys in 1981 and helped transform India into a global software hub',
      'Honored with the Padma Vibhushan for contributions to technology and governance',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Cranberry #A62626',
    },
    persons: [
      {
        name: 'N. R. Narayana Murthy',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Co-founder & Chairman Emeritus of Infosys',
        whoTheyAre: 'Indian software pioneer and industrialist known as a father of the Indian IT sector.',
        famousFor: 'Scaling Infosys globally and pioneering India’s Global Delivery Model for software',
        developedOrCreated: 'Co-founded Infosys Limited and championed employee stock-ownership in India',
        estimatedAge: 'Born 1946 (80)',
        gender: 'Male',
        expression: 'Calm, gracious smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-ss-rajamouli',
    blob_name: 'SS_Rajamouli_Profile.svg',
    image_public_url: 'monogram:SR:director:S. S. Rajamouli:Film Director (RRR & Baahubali)',
    timestamp: '2026-12-08 07:25:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile celebrating visionary epic filmmaking across world cinema.',
    verificationStatus: 'Catalog Profile · S. S. Rajamouli',
    agentSummary:
      'S. S. Rajamouli is an internationally celebrated Indian film director and screenwriter known for imaginative world-building and global cinematic landmarks including Baahubali and Academy Award-winning RRR.',
    setting: 'Editorial Catalog Monogram · World Cinema',
    nameSource: 'catalog',
    positiveHighlights: [
      'Directed RRR and the Baahubali duology, earning global acclaim and Golden Globe/Oscar recognition',
      'Renowned for emotional storytelling paired with groundbreaking visual craft',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Parchment #FAF7F2',
    },
    persons: [
      {
        name: 'S. S. Rajamouli',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Indian Film Director & Screenwriter (RRR, Baahubali)',
        whoTheyAre: 'Visionary Indian filmmaker celebrated across Telugu and international cinema.',
        famousFor: 'Directing epic blockbusters RRR, Baahubali: The Beginning & The Conclusion, and Eega',
        developedOrCreated: 'Pioneered pan-Indian epic visual-effects filmmaking that won international awards',
        estimatedAge: 'Born 1973 (53)',
        gender: 'Male',
        expression: 'Friendly, grounded smile',
        confidenceNote: 'Read-only server catalog profile',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-tim-cook',
    blob_name: 'Tim_Cook_Profile.svg',
    image_public_url: 'monogram:TC:design:Tim Cook:Executive Chairman of Apple',
    timestamp: '2026-12-08 07:20:00.000000+00:00',
    joy: 'LIKELY',
    faceCount: 1,
    observation: 'Saved catalog profile highlighting 15 years as Apple CEO and stewardship as Executive Chairman.',
    verificationStatus: 'Catalog Profile · Tim Cook',
    agentSummary:
      'Tim Cook serves as Executive Chairman of Apple’s Board of Directors (effective September 2026) after 15 transformational years as Apple CEO (2011–2026), recognized for hardware craftsmanship, privacy advocacy, and clean energy leadership.',
    setting: 'Editorial Catalog Monogram · Consumer Technology & Design',
    nameSource: 'catalog',
    positiveHighlights: [
      'Stewarded Apple through Apple Silicon, Wearables, and carbon-neutral milestones as CEO (2011–2026)',
      'Continues guiding long-term strategy and global policy as Executive Chairman of Apple',
    ],
    photoProperties: {
      format: 'SVG Monogram',
      dimensions: '200 × 200 vector',
      fileSize: 'Catalog Card',
      framing: 'Centered circular monogram medallion',
      lighting: 'Editorial evergreen & gold motif',
      palette: 'Evergreen #1E4D3B, Warm Gold #E5C17B, Cranberry #A62626',
    },
    persons: [
      {
        name: 'Tim Cook',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'Executive Chairman of Apple Inc. (Apple CEO 2011–2026)',
        whoTheyAre: 'American business executive and Apple’s Executive Chairman of the Board.',
        famousFor: 'Leading Apple’s global operations and expanding Services, Wearables, and privacy standards',
        developedOrCreated: 'Guided Apple Watch, AirPods, Apple Silicon M-series transition, and global supply chain',
        estimatedAge: 'Born 1960 (66)',
        gender: 'Male',
        expression: 'Polite, welcoming smile',
        confidenceNote: 'Read-only server catalog profile (verified Dec 2026 role)',
      },
    ],
    isSample: true,
  },
  {
    id: 'sample-vaibhav-sisinty',
    blob_name: 'Vaibhav_Sisinty.webp',
    image_public_url: '/assets/aistudio/images_58233cd0.webp',
    timestamp: '2026-12-08 07:15:00.000000+00:00',
    joy: 'VERY_LIKELY',
    faceCount: 1,
    observation: 'Warm, energetic smile in a modern glass-walled workspace setting.',
    verificationStatus: 'Public Figure Verified · Vaibhav Sisinty',
    agentSummary:
      'Vaibhav Sisinty is the Founder and CEO of GrowthSchool and an energetic AI and digital-growth educator, empowering builders and professionals with practical AI mastery and career acceleration.',
    setting: 'Modern glass-partitioned tech office with warm pendant lighting',
    nameSource: 'catalog',
    positiveHighlights: [
      'Founded GrowthSchool to connect professionals with practitioner-led AI and growth workshops',
      'Former growth leader at Uber and Klook turned mentor for builders and creators',
    ],
    photoProperties: {
      format: 'WEBP',
      dimensions: '200 × 133 px',
      fileSize: '4.9 KB',
      framing: 'Close-up head-and-shoulders office portrait',
      lighting: 'Warm indoor ambient overhead pendant lighting',
      palette: 'Jet Black, Warm Amber, Soft Glass Slate',
    },
    persons: [
      {
        name: 'Vaibhav Sisinty',
        nameSource: 'catalog',
        isPublicFigure: true,
        roleOrContext: 'AI Tech Educator, Entrepreneur & Founder/CEO of GrowthSchool',
        clothingAndStyle:
          'Clean minimalist black crew-neck t-shirt with neat beard styling and an inviting smile.',
        whoTheyAre: 'Indian EdTech entrepreneur, AI educator, and LinkedIn growth strategist.',
        famousFor: 'Practical AI mastery workshops and scaling Uber & Klook growth initiatives in India',
        developedOrCreated: 'Founded GrowthSchool, a community-driven learning platform for tech & AI skills',
        estimatedAge: 'Early 30s',
        gender: 'Male',
        expression: 'Enthusiastic, welcoming smile',
        confidenceNote: 'Saved profile with verified attached portrait',
      },
    ],
    isSample: true,
  },
];

// Guarantee zero duplicate saved cards in the catalog by ID and normalized primary person name
const DEDUPED_SAMPLE_FACES: FaceEntity[] = (() => {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const unique: FaceEntity[] = [];
  for (const item of INITIAL_SAMPLE_FACES) {
    const personKey = (item.persons[0]?.name || '').trim().toLowerCase();
    if (seenIds.has(item.id)) continue;
    if (personKey && personKey !== 'private individual (unidentified)' && seenNames.has(personKey)) {
      continue;
    }
    seenIds.add(item.id);
    if (personKey) seenNames.add(personKey);
    unique.push(item);
  }
  return unique;
})();

const INITIAL_FEEDBACK: FeedbackItem[] = [
  {
    id: 'sample-feedback-1',
    senderName: 'Ritesh Kumar',
    rating: 5,
    message:
      'Welcome! Upload any photo or browse the 10 curated profiles and 2 holiday scenes, then click Ask AI Agent anytime. Your uploads stay in memory only.',
    createdAt: '2026-12-07 15:50:00',
  },
];

function formatCloudTimestamp(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const yyyy = date.getUTCFullYear();
  const mm = pad(date.getUTCMonth() + 1);
  const dd = pad(date.getUTCDate());
  const hh = pad(date.getUTCHours());
  const min = pad(date.getUTCMinutes());
  const ss = pad(date.getUTCSeconds());
  const micro = pad(date.getUTCMilliseconds() * 1000, 6);
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}.${micro}+00:00`;
}

function verifyImageMagicBytes(buffer: Buffer): string | null {
  if (buffer.length < 8) return null;

  // JPEG / JFIF: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // BMP: BM
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'image/bmp';
  }
  // TIFF: II* or MM*
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  ) {
    return 'image/tiff';
  }
  // ISO BMFF (HEIC / HEIF / AVIF): ....ftyp<brand>
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis' || brand === 'av01') {
      return 'image/avif';
    }
    if (
      brand === 'heic' ||
      brand === 'heix' ||
      brand === 'heif' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'mif1' ||
      brand === 'msf1'
    ) {
      return 'image/heic';
    }
  }

  return null;
}

function parseImageDimensions(buffer: Buffer, mime: string): string {
  try {
    if (mime === 'image/png' && buffer.length >= 24) {
      const w = buffer.readUInt32BE(16);
      const h = buffer.readUInt32BE(20);
      if (w > 0 && h > 0) return `${w} × ${h} px`;
    }
    if (mime === 'image/gif' && buffer.length >= 10) {
      const w = buffer.readUInt16LE(6);
      const h = buffer.readUInt16LE(8);
      if (w > 0 && h > 0) return `${w} × ${h} px`;
    }
    if (mime === 'image/jpeg') {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) break;
        const marker = buffer[offset + 1];
        if (marker === 0xd8 || marker === 0xd9) {
          offset += 2;
          continue;
        }
        const segLen = buffer.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          if (offset + 8 < buffer.length) {
            const h = buffer.readUInt16BE(offset + 5);
            const w = buffer.readUInt16BE(offset + 7);
            if (w > 0 && h > 0) return `${w} × ${h} px`;
          }
          break;
        }
        offset += 2 + segLen;
      }
    }
    if (mime === 'image/webp' && buffer.length >= 30) {
      const chunk = buffer.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8X' && buffer.length >= 30) {
        const w = 1 + buffer.readUIntLE(24, 3);
        const h = 1 + buffer.readUIntLE(27, 3);
        return `${w} × ${h} px`;
      }
      if (chunk === 'VP8 ' && buffer.length >= 30) {
        const w = buffer.readUInt16LE(26) & 0x3fff;
        const h = buffer.readUInt16LE(28) & 0x3fff;
        if (w > 0 && h > 0) return `${w} × ${h} px`;
      }
      if (chunk === 'VP8L' && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return `${w} × ${h} px`;
      }
    }
  } catch {
    // Non-critical metadata fallback
  }
  return 'Auto-detected';
}

function formatMimeLabel(mime: string): string {
  return mime.replace('image/', '').toUpperCase();
}

let feedbackStore: FeedbackItem[] = (() => {
  try {
    if (fs.existsSync(FEEDBACK_DB_PATH)) {
      const raw = fs.readFileSync(FEEDBACK_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to static initial feedback
  }
  return [...INITIAL_FEEDBACK];
})();

function readFeedbackDb(): FeedbackItem[] {
  return feedbackStore;
}

function writeFeedbackDb(items: FeedbackItem[]): void {
  feedbackStore = items;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractResponseText(response: unknown): string {
  if (!response || typeof response !== 'object') return '';
  const r = response as {
    text?: string;
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string; thought?: boolean }>;
      };
    }>;
  };
  if (typeof r.text === 'string' && r.text.trim().length > 0) {
    return r.text.trim();
  }
  const candidates = Array.isArray(r.candidates) ? r.candidates : [];
  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const text = parts
      .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.length > 0)
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (text) return text;
  }
  return '';
}

function describeEmptyResponse(response: unknown): string {
  if (!response || typeof response !== 'object') return 'no response object';
  const r = response as {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ finishReason?: string }>;
  };
  const blockReason = r.promptFeedback?.blockReason;
  if (blockReason) return `blocked (${blockReason})`;
  const finishReason = r.candidates?.[0]?.finishReason;
  if (finishReason) return `finishReason=${finishReason}`;
  return 'no text parts';
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  try {
    const r = response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };
    const chunks = r.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set<string>();
    const sources: GroundingSource[] = [];
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (uri && !seen.has(uri) && (uri.startsWith('https://') || uri.startsWith('http://'))) {
        seen.add(uri);
        sources.push({
          uri,
          title: (title || uri).slice(0, 120),
        });
      }
    }
    return sources.slice(0, 4);
  } catch {
    return [];
  }
}

function getCurrentDateContext(): string {
  const now = new Date();
  return now.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

let searchGroundingCooldownUntil = 0;
const SEARCH_GROUNDING_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

function isQuotaExceededError(err: unknown): boolean {
  const msg = formatGeminiError(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('billing')
  );
}

async function fetchLiveGroundingSummary(
  ai: GoogleGenAI,
  subjectName: string,
  timeoutMs: number
): Promise<{ text: string; sources: GroundingSource[] } | null> {
  const trimmed = subjectName.trim();
  if (!trimmed || timeoutMs < 1800) return null;
  if (Date.now() < searchGroundingCooldownUntil) return null;

  const dateLabel = getCurrentDateContext();
  const prompt =
    `Using live web search up to ${dateLabel}, provide 2 concise, warm, strictly factual and positive sentences summarizing who "${trimmed}" is, ` +
    `their current role as of ${dateLabel}, and any recent 2026 public initiatives, major releases, or breaking news.`;

  const modelsToTry = Array.from(new Set([GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]));
  const start = Date.now();

  for (const model of modelsToTry) {
    const remaining = timeoutMs - (Date.now() - start);
    if (remaining < 1600) break;
    try {
      const res = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Grounding timeout')), remaining)
        ),
      ]);
      const text = extractResponseText(res);
      const sources = extractGroundingSources(res);
      if (text) {
        return { text, sources };
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_QUOTA_COOLDOWN_MS;
        return null;
      }
      // Fall through to secondary model or silent skip
    }
  }
  return null;
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // Not raw JSON
  }
  return raw;
}

function isTransientOrQuotaError(err: unknown): boolean {
  const msg = formatGeminiError(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('429') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = formatGeminiError(err).toLowerCase();
  return (
    msg.includes('404') ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('no longer available') ||
    msg.includes('deprecated')
  );
}

function isEmptyReplyError(err: unknown): boolean {
  const msg = formatGeminiError(err).toLowerCase();
  return msg.includes('empty reply') || msg.includes('empty response');
}

function supportsThinkingLevel(model: string): boolean {
  return model.startsWith('gemini-4-') || model.startsWith('gemini-3.5') || model.startsWith('gemini-3.1');
}

async function generateWithRetry(
  ai: GoogleGenAI,
  requestParams: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  useMinimalThinking = false,
  budgetMs = REQUEST_BUDGET_MS,
  requireNonEmptyText = true
) {
  const uniqueModels = Array.from(
    new Set([
      GEMINI_PRIMARY_MODEL,
      GEMINI_FALLBACK_MODEL,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
    ])
  );
  // Up to 4 fast budget-aware attempts rotating across available models
  const candidates = [...uniqueModels, ...uniqueModels].slice(0, 4);
  const overallStart = Date.now();
  let lastError: unknown;

  const invokeModel = async (model: string, timeoutMs: number) => {
    const baseConfig = { ...(requestParams.config ?? {}) };
    if (!supportsThinkingLevel(model) && 'thinkingConfig' in baseConfig) {
      delete (baseConfig as { thinkingConfig?: unknown }).thinkingConfig;
    }

    let config = baseConfig;
    if (useMinimalThinking && supportsThinkingLevel(model)) {
      config = {
        ...baseConfig,
        thinkingConfig: {
          thinkingLevel:
            model.includes('flash-lite')
              ? ThinkingLevel.MINIMAL
              : ThinkingLevel.LOW,
        },
      };
    }

    const callPromise = ai.models.generateContent({
      model,
      ...requestParams,
      config,
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`Model ${model} request timed out after ${timeoutMs}ms`)),
        timeoutMs
      )
    );

    return Promise.race([callPromise, timeoutPromise]);
  };

  for (let i = 0; i < candidates.length; i++) {
    if (i > 0) {
      const backoffMs = Math.min(700, 250 * i);
      const remainingBeforeWait = budgetMs - (Date.now() - overallStart);
      if (remainingBeforeWait > backoffMs + 2200) {
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    const model = candidates[i];
    const remaining = budgetMs - (Date.now() - overallStart);
    if (remaining < 2200) {
      break;
    }

    const attemptCap = i === 0 ? PRIMARY_TIMEOUT_MS : Math.min(7500, remaining - 200);
    const timeoutMs = Math.min(attemptCap, Math.max(2200, remaining - 200));

    try {
      const response = await invokeModel(model, timeoutMs);
      if (requireNonEmptyText && !extractResponseText(response)) {
        const reason = describeEmptyResponse(response);
        lastError = new Error(`Model ${model} returned an empty reply (${reason}).`);
        // If blocked explicitly by prompt safety policy, no point retrying same prompt blindly
        if (reason.startsWith('blocked (')) {
          throw lastError;
        }
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      const errMsg = formatGeminiError(err);

      if (
        !isTransientOrQuotaError(err) &&
        !isModelNotFoundError(err) &&
        !isEmptyReplyError(err)
      ) {
        throw new Error(errMsg);
      }
      if (errMsg.toLowerCase().includes('blocked (')) {
        throw new Error(errMsg);
      }
    }
  }

  throw new Error(formatGeminiError(lastError));
}

function buildMeaningfulFilenameClue(rawFilename: string): string {
  const stem = path
    .basename(rawFilename || '', path.extname(rawFilename || ''))
    .replace(/[_-]+/g, ' ')
    .trim();
  if (
    !stem ||
    stem.length < 3 ||
    /^(images?|img|photo|pic|download|screenshot|untitled|file|upload|dsc|pxl|wp|mvimg)[\s\d_()-]*$/i.test(
      stem
    ) ||
    /^images\s+[0-9a-f]{6,}$/i.test(stem)
  ) {
    return '';
  }
  return stem.slice(0, 80);
}

interface VisualReferenceSample {
  name: string;
  role: string;
  whoTheyAre: string;
  famousFor: string;
  developedOrCreated: string;
  estimatedAge: string;
  gender: string;
  filePath: string;
  mimeType: string;
}

function getCatalogVisualReferences(): VisualReferenceSample[] {
  const candidates: Array<VisualReferenceSample & { relFile: string }> = [
    {
      name: 'C. Joseph Vijay (Vijay Thalapathy)',
      role: 'Indian Film Actor, Playback Singer & TVK Leader',
      whoTheyAre:
        'Iconic Indian cinema superstar and Tamilaga Vettri Kazhagam (TVK) leader known as Thalapathy Vijay.',
      famousFor: 'Blockbuster Tamil cinema (Ghilli, Thuppakki, Kaththi, Mersal, Master, Leo)',
      developedOrCreated: 'Founded Tamilaga Vettri Kazhagam (TVK) and Vijay Makkal Iyakkam',
      estimatedAge: '52 (Born 1974)',
      gender: 'Male',
      relFile: 'images_2be99525.jfif',
      filePath: '',
      mimeType: 'image/jpeg',
    },
    {
      name: 'Vaibhav Sisinty',
      role: 'AI Tech Educator, Entrepreneur & Founder/CEO of GrowthSchool',
      whoTheyAre: 'Indian EdTech entrepreneur, AI educator, and LinkedIn growth strategist.',
      famousFor: 'Practical AI mastery workshops and scaling Uber & Klook growth initiatives in India',
      developedOrCreated: 'Founded GrowthSchool, a community-driven learning platform for tech & AI skills',
      estimatedAge: 'Early 30s',
      gender: 'Male',
      relFile: 'images_58233cd0.webp',
      filePath: '',
      mimeType: 'image/webp',
    },
  ];

  const resolved: VisualReferenceSample[] = [];
  for (const ref of candidates) {
    const devPath = resolveInsideDir(PUBLIC_AISTUDIO_DIR, ref.relFile);
    const distPath = resolveInsideDir(DIST_AISTUDIO_DIR, ref.relFile);
    const found =
      devPath && fs.existsSync(devPath)
        ? devPath
        : distPath && fs.existsSync(distPath)
          ? distPath
          : null;
    if (found) {
      resolved.push({ ...ref, filePath: found });
    }
  }
  return resolved;
}

interface VisionParsedPayload {
  joyLikelihood?: string;
  faceCount?: number;
  name?: string;
  nameSource?: string;
  isPublicFigure?: boolean;
  role?: string;
  clothingAndStyle?: string;
  whoTheyAre?: string;
  famousFor?: string;
  developedOrCreated?: string;
  ageEstimate?: string;
  genderEstimate?: string;
  expression?: string;
  framing?: string;
  lighting?: string;
  palette?: string;
  setting?: string;
  observation?: string;
  agentSummary?: string;
  positiveHighlights?: string[];
}

function parseVisionJson(rawText: string): VisionParsedPayload {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as VisionParsedPayload;
  } catch {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      return JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as VisionParsedPayload;
    }
    throw new Error('AI Vision Agent returned a non-JSON response.');
  }
}

async function analyzeWithAiAgent(
  imageBuffer: Buffer,
  mimeType: string,
  userProvidedName = '',
  displayFilename = ''
): Promise<{
  joy: JoyLikelihood;
  faceCount: number;
  observation: string;
  verificationStatus: string;
  agentSummary: string;
  setting: string;
  nameSource: NameSource;
  positiveHighlights: string[];
  photoProperties: PhotoProperties;
  persons: PersonDetail[];
  sources: GroundingSource[];
}> {
  const startTime = Date.now();
  const ai = getGeminiClient();
  const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
  const cleanUserProvidedName = userProvidedName.trim().slice(0, 100);
  const filenameClue = buildMeaningfulFilenameClue(displayFilename);

  // Server-measured binary photo properties
  const measuredDimensions = parseImageDimensions(imageBuffer, normalizedMime);
  const measuredSize = `${(imageBuffer.length / 1024).toFixed(1)} KB`;
  const measuredFormat = formatMimeLabel(normalizedMime);

  // Optional parallel Search Grounding (non-blocking, capped at GROUNDING_TIMEOUT_MS) when user supplies a name or descriptive filename
  const lookupName = cleanUserProvidedName || filenameClue;
  const dateLabel = getCurrentDateContext();
  const parallelGroundingPromise: Promise<{ text: string; sources: GroundingSource[] } | null> =
    lookupName
      ? fetchLiveGroundingSummary(ai, lookupName, GROUNDING_TIMEOUT_MS)
      : Promise.resolve(null);

  const policyInstructions =
    `You are an expert AI Vision Verification Agent (comparable to Google Lens and ChatGPT Vision). Today's reference date is ${dateLabel}. Analyze this uploaded photo carefully and return concise, accurate JSON.\n` +
    (filenameClue
      ? `Optional file name clue from visitor's saved file: "${filenameClue}".\n`
      : '') +
    'IDENTIFICATION RULES (follow carefully):\n' +
    '1. Readable in-image text: If readable text in the photo (caption, name tag, jersey, signage) names the person, set nameSource="visible_text" and use that name.\n' +
    (cleanUserProvidedName
      ? `2. User-provided name: The visitor typed "${cleanUserProvidedName}" in "Who is this?": set name="${cleanUserProvidedName}", nameSource="user_provided", isPublicFigure=true, and provide accurate role, whoTheyAre, famousFor, developedOrCreated, ageEstimate, and genderEstimate using up-to-date context up to ${dateLabel}.\n`
      : '2. (No manual name was typed by the visitor.)\n') +
    `3. Public Figures, Professionals, Cinema Heroes & Creators (IMPORTANT): Examine the face, hair, beard, glasses, expression, and style closely to recognize Indian and international film actors/cinema heroes (e.g., Vijay Thalapathy / C. Joseph Vijay, Prabhas, Allu Arjun, Mahesh Babu, Rajinikanth, Shah Rukh Khan, Joe Keery, Tom Holland, Robert Downey Jr.), film directors (S. S. Rajamouli), tech & AI leaders/educators/founders (Vaibhav Sisinty, Sundar Pichai, Elon Musk, Jensen Huang, Tim Cook, Sudha Murty, N. R. Narayana Murthy, Satya Nadella, Sam Altman), athletes, politicians, musicians, and online creators. Whenever the person matches a recognizable public figure or professional, set name to their full well-known name, nameSource="catalog", isPublicFigure=true, and populate accurate role, whoTheyAre, famousFor, developedOrCreated, ageEstimate, and genderEstimate reflecting current information up to ${dateLabel}.\n` +
    '4. Recognizable fictional characters, Marvel superheroes, or animated/cartoon heroes: set name to the character name, nameSource="fictional_character", isPublicFigure=false, and fill role, whoTheyAre, famousFor, and developedOrCreated.\n' +
    '5. Everyday Private Individuals ONLY: Only if the photo shows an ordinary private person who is NOT a recognizable public figure, cinema star, tech creator, or fictional character, set name="Private Individual (Unidentified)", nameSource="unidentified", isPublicFigure=false, ageEstimate="Not estimated", genderEstimate="Not estimated", role="Private portrait subject", whoTheyAre="Unidentified private individual", famousFor="Observable expression, clothing, and setting", developedOrCreated="Not applicable".\n' +
    'OUTPUT FIELDS:\n' +
    '- faceCount: integer count of visible human/character faces (0 if none).\n' +
    '- joyLikelihood: exactly one of "VERY_UNLIKELY", "UNLIKELY", "POSSIBLE", "LIKELY", "VERY_LIKELY", or "NOT_APPLICABLE" (use NOT_APPLICABLE if faceCount=0).\n' +
    '- clothingAndStyle: positive 1-sentence description of visible attire, colors, accessories, and styling.\n' +
    `- expression, framing, lighting, palette (2-3 colors), setting, observation (1 positive sentence), agentSummary (2 positive, accurate sentences including current role and recent public initiatives up to ${dateLabel} when a public figure is identified), positiveHighlights (2 items).`;

  const visionRemainingBudget = Math.max(5000, REQUEST_BUDGET_MS - (Date.now() - startTime));

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      joyLikelihood: { type: Type.STRING },
      faceCount: { type: Type.INTEGER },
      name: { type: Type.STRING },
      nameSource: { type: Type.STRING },
      isPublicFigure: { type: Type.BOOLEAN },
      role: { type: Type.STRING },
      clothingAndStyle: { type: Type.STRING },
      whoTheyAre: { type: Type.STRING },
      famousFor: { type: Type.STRING },
      developedOrCreated: { type: Type.STRING },
      ageEstimate: { type: Type.STRING },
      genderEstimate: { type: Type.STRING },
      expression: { type: Type.STRING },
      framing: { type: Type.STRING },
      lighting: { type: Type.STRING },
      palette: { type: Type.STRING },
      setting: { type: Type.STRING },
      observation: { type: Type.STRING },
      agentSummary: { type: Type.STRING },
      positiveHighlights: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: [
      'joyLikelihood',
      'faceCount',
      'name',
      'nameSource',
      'isPublicFigure',
      'role',
      'clothingAndStyle',
      'whoTheyAre',
      'famousFor',
      'developedOrCreated',
      'ageEstimate',
      'genderEstimate',
      'expression',
      'framing',
      'lighting',
      'palette',
      'setting',
      'observation',
      'agentSummary',
      'positiveHighlights',
    ],
  };

  const visionResponse = await generateWithRetry(
    ai,
    {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: imageBuffer.toString('base64'),
            },
          },
          {
            text: policyInstructions,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema,
      },
    },
    true,
    visionRemainingBudget
  );

  let rawText = extractResponseText(visionResponse);
  if (!rawText) {
    throw new Error('Empty response received from AI Vision Agent.');
  }

  let parsed = parseVisionJson(rawText);

  const initialFaceCount =
    typeof parsed.faceCount === 'number' && Number.isFinite(parsed.faceCount)
      ? Math.max(0, Math.round(parsed.faceCount))
      : 0;
  const initialName = String(parsed.name || '').trim().toLowerCase();
  const initialUnidentified =
    initialFaceCount > 0 &&
    !cleanUserProvidedName &&
    (!initialName ||
      initialName.includes('private individual') ||
      initialName.includes('unidentified') ||
      parsed.nameSource === 'unidentified');

  // Visual reference check for saved public-figure portraits (e.g. smaller Google Search thumbnails)
  const remainingForMatch = REQUEST_BUDGET_MS - (Date.now() - startTime);
  if (initialUnidentified && remainingForMatch > 4500) {
    const refs = getCatalogVisualReferences();
    if (refs.length > 0) {
      try {
        const refParts: Array<
          { inlineData: { mimeType: string; data: string } } | { text: string }
        > = [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: imageBuffer.toString('base64'),
            },
          },
          {
            text: 'Compare the uploaded face above against these verified reference portraits:',
          },
        ];

        for (const ref of refs) {
          const refBuf = fs.readFileSync(ref.filePath);
          refParts.push({
            inlineData: {
              mimeType: ref.mimeType,
              data: refBuf.toString('base64'),
            },
          });
          refParts.push({
            text: `Reference portrait: ${ref.name} (${ref.role})`,
          });
        }

        refParts.push({
          text:
            'If the person in the first uploaded image is the SAME person as one of the reference portraits above (comparing facial structure, smile, eyes, hair/beard across different angles or lighting), OR is another well-known cinema actor/public figure, set matchedName to their full name and isMatch=true. Only set isMatch=false if they appear to be a completely different everyday private person.',
        });

        const matchRes = await generateWithRetry(
          ai,
          {
            contents: { parts: refParts },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isMatch: { type: Type.BOOLEAN },
                  matchedName: { type: Type.STRING },
                  role: { type: Type.STRING },
                  whoTheyAre: { type: Type.STRING },
                  famousFor: { type: Type.STRING },
                  developedOrCreated: { type: Type.STRING },
                  ageEstimate: { type: Type.STRING },
                  genderEstimate: { type: Type.STRING },
                  agentSummary: { type: Type.STRING },
                },
                required: ['isMatch', 'matchedName'],
              },
            },
          },
          true,
          Math.min(5500, remainingForMatch - 400)
        );

        const matchJson = JSON.parse(
          (extractResponseText(matchRes) || '{}')
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim()
        ) as {
          isMatch?: boolean;
          matchedName?: string;
          role?: string;
          whoTheyAre?: string;
          famousFor?: string;
          developedOrCreated?: string;
          ageEstimate?: string;
          genderEstimate?: string;
          agentSummary?: string;
        };

        if (matchJson.isMatch && matchJson.matchedName) {
          const matchedLower = matchJson.matchedName.toLowerCase();
          const refHit = refs.find(
            (r) =>
              matchedLower.includes(r.name.split(' ')[0].toLowerCase()) ||
              (matchedLower.includes('vijay') && r.name.includes('Vijay')) ||
              (matchedLower.includes('vaibhav') && r.name.includes('Vaibhav'))
          );
          parsed = {
            ...parsed,
            name: refHit ? refHit.name : matchJson.matchedName,
            nameSource: 'catalog',
            isPublicFigure: true,
            role: refHit ? refHit.role : matchJson.role || parsed.role,
            whoTheyAre: refHit ? refHit.whoTheyAre : matchJson.whoTheyAre || parsed.whoTheyAre,
            famousFor: refHit ? refHit.famousFor : matchJson.famousFor || parsed.famousFor,
            developedOrCreated: refHit
              ? refHit.developedOrCreated
              : matchJson.developedOrCreated || parsed.developedOrCreated,
            ageEstimate: refHit
              ? refHit.estimatedAge
              : matchJson.ageEstimate || parsed.ageEstimate,
            genderEstimate: refHit ? refHit.gender : matchJson.genderEstimate || parsed.genderEstimate,
            agentSummary: matchJson.agentSummary || parsed.agentSummary,
          };
        }
      } catch {
        // Non-blocking reference check fallback
      }
    }
  }

  let groundingResult = await parallelGroundingPromise;
  if (
    !groundingResult &&
    parsed.isPublicFigure &&
    parsed.name &&
    !parsed.name.toLowerCase().includes('private individual')
  ) {
    const remainingForGrounding = REQUEST_BUDGET_MS - (Date.now() - startTime);
    if (remainingForGrounding > 2400) {
      groundingResult = await fetchLiveGroundingSummary(
        ai,
        parsed.name,
        Math.min(GROUNDING_TIMEOUT_MS, remainingForGrounding - 300)
      );
    }
  }

  const faceCount =
    typeof parsed.faceCount === 'number' && Number.isFinite(parsed.faceCount)
      ? Math.max(0, Math.round(parsed.faceCount))
      : 0;

  const joy: JoyLikelihood =
    faceCount === 0
      ? 'NOT_APPLICABLE'
      : normalizeJoyLikelihood(parsed.joyLikelihood);

  const rawSource = String(parsed.nameSource || '').trim().toLowerCase();
  let nameSource: NameSource =
    rawSource === 'visible_text' ||
    rawSource === 'user_provided' ||
    rawSource === 'fictional_character' ||
    rawSource === 'catalog' ||
    rawSource === 'unidentified'
      ? (rawSource as NameSource)
      : 'unidentified';

  let resolvedName = String(parsed.name || '').trim();
  let isPublicFigure = Boolean(parsed.isPublicFigure);

  const looksUnidentified =
    !resolvedName ||
    resolvedName.toLowerCase().includes('private individual') ||
    resolvedName.toLowerCase().includes('unidentified') ||
    resolvedName.toLowerCase() === 'unknown';

  if (cleanUserProvidedName && nameSource !== 'visible_text') {
    nameSource = 'user_provided';
    resolvedName = `${cleanUserProvidedName} (as provided by you)`;
    isPublicFigure = true;
  } else if (nameSource === 'visible_text' && !looksUnidentified) {
    // Keep visible text name
  } else if (nameSource === 'fictional_character' && !looksUnidentified) {
    isPublicFigure = false;
  } else if ((isPublicFigure || nameSource === 'catalog') && !looksUnidentified) {
    nameSource = 'catalog';
    isPublicFigure = true;
  } else {
    nameSource = 'unidentified';
    resolvedName = 'Private Individual (Unidentified)';
    isPublicFigure = false;
  }

  const setting = String(parsed.setting || 'Indoor or scenic portrait setting').trim().slice(0, 200);
  const expression =
    faceCount === 0
      ? 'No human face visible'
      : String(parsed.expression || 'Warm, composed expression').trim().slice(0, 120);
  const clothingAndStyle = String(
    parsed.clothingAndStyle || 'Neat, approachable attire in harmonious colors'
  )
    .trim()
    .slice(0, 220);

  const isNamedRealOrUser =
    nameSource === 'visible_text' || nameSource === 'user_provided' || isPublicFigure;
  const isFictional = nameSource === 'fictional_character';

  const roleOrContext =
    nameSource === 'unidentified'
      ? 'Not estimated (private individual)'
      : String(parsed.role || 'Portrait subject').trim().slice(0, 220);
  const whoTheyAre =
    nameSource === 'unidentified'
      ? 'Private individual shown in an uploaded photo; no identity inferred.'
      : String(parsed.whoTheyAre || roleOrContext).trim().slice(0, 240);
  const famousFor =
    nameSource === 'unidentified'
      ? 'Observable expression, clothing, and setting'
      : String(parsed.famousFor || roleOrContext).trim().slice(0, 240);
  const developedOrCreated =
    nameSource === 'unidentified'
      ? 'Not applicable'
      : String(parsed.developedOrCreated || 'Not applicable').trim().slice(0, 240);

  // Show age & gender for recognized public figures / user-provided profiles; keep "Not estimated" for unidentified private photos
  const showEstimatedBio = isPublicFigure || nameSource === 'user_provided';
  const estimatedAge =
    showEstimatedBio &&
    parsed.ageEstimate &&
    !String(parsed.ageEstimate).toLowerCase().includes('not estimated')
      ? String(parsed.ageEstimate).trim().slice(0, 60)
      : 'Not estimated';
  const gender =
    showEstimatedBio &&
    parsed.genderEstimate &&
    !String(parsed.genderEstimate).toLowerCase().includes('not estimated')
      ? String(parsed.genderEstimate).trim().slice(0, 40)
      : 'Not estimated';

  const positiveHighlights = Array.isArray(parsed.positiveHighlights)
    ? parsed.positiveHighlights
        .map((h) => String(h || '').trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const photoProperties: PhotoProperties = {
    format: measuredFormat,
    dimensions: measuredDimensions,
    fileSize: measuredSize,
    framing: String(parsed.framing || 'Standard portrait framing').trim().slice(0, 120),
    lighting: String(parsed.lighting || 'Balanced natural lighting').trim().slice(0, 120),
    palette: String(parsed.palette || 'Natural warm tones').trim().slice(0, 120),
  };

  const confidenceNote =
    nameSource === 'visible_text'
      ? 'Name came from readable visible text inside the image'
      : nameSource === 'user_provided'
        ? 'As provided by you'
        : isPublicFigure
          ? 'Recognized public figure'
          : isFictional
            ? 'Recognizable fictional or animated character'
            : 'Unidentified private individual — observable positive details only';

  const persons: PersonDetail[] =
    faceCount > 0 || isNamedRealOrUser || isFictional
      ? [
          {
            name: resolvedName.slice(0, 140),
            nameSource,
            isPublicFigure,
            roleOrContext,
            clothingAndStyle,
            whoTheyAre,
            famousFor,
            developedOrCreated,
            estimatedAge,
            gender,
            expression,
            confidenceNote,
          },
        ]
      : [];

  const observation =
    typeof parsed.observation === 'string' && parsed.observation.trim().length > 0
      ? parsed.observation.trim().slice(0, 260)
      : faceCount > 0
        ? `Detected ${faceCount} face${faceCount === 1 ? '' : 's'} with ${expression.toLowerCase()}.`
        : 'No human faces detected in this scene.';

  let agentSummary =
    typeof parsed.agentSummary === 'string' && parsed.agentSummary.trim().length > 0
      ? parsed.agentSummary.trim().slice(0, 600)
      : observation;

  let sources: GroundingSource[] = [];
  if (
    (nameSource === 'user_provided' || nameSource === 'visible_text' || isPublicFigure) &&
    groundingResult?.text
  ) {
    const liveNote = groundingResult.text.trim();
    if (liveNote && !agentSummary.toLowerCase().includes(liveNote.slice(0, 28).toLowerCase())) {
      agentSummary = `${agentSummary} Latest (live search): ${liveNote}`.trim().slice(0, 950);
    }
    sources = groundingResult.sources;
  }

  const verificationStatus =
    nameSource === 'visible_text'
      ? `Named from visible text · ${resolvedName}`
      : nameSource === 'user_provided'
        ? `As provided by you · ${cleanUserProvidedName}`
        : isPublicFigure
          ? `Public Figure Verified · ${resolvedName}`
          : isFictional
            ? `Fictional Character · ${resolvedName}`
            : faceCount > 0
              ? 'Agent Verified Portrait'
              : 'Agent Verified Scene';

  return {
    joy,
    faceCount,
    observation,
    verificationStatus,
    agentSummary,
    setting,
    nameSource,
    positiveHighlights:
      positiveHighlights.length > 0
        ? positiveHighlights
        : [expression, roleOrContext].filter(Boolean),
    photoProperties,
    persons,
    sources,
  };
}

function sanitizeDisplayFilename(originalName: string): string {
  const base = path.basename(originalName || 'uploaded_photo.jpg');
  const cleaned = base.replace(/[^\w.\-() ]+/g, '_').trim();
  return cleaned.slice(0, 120) || 'uploaded_photo.jpg';
}

function resolveInsideDir(baseDir: string, targetSegment: string): string | null {
  const resolved = path.resolve(baseDir, targetSegment);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function detectMimeFromExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.webp') return 'image/webp';
  if (ext === '.png') return 'image/png';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

function locateBuiltInSampleImage(target: FaceEntity): { filePath: string; mime: string } | null {
  if (target.image_public_url.startsWith('/src/assets/images/')) {
    const filename = target.image_public_url.replace('/src/assets/images/', '');
    const devPath = resolveInsideDir(ASSETS_IMAGES_DIR, filename);
    const distPath = resolveInsideDir(DIST_ASSETS_IMAGES_DIR, filename);
    const filePath =
      devPath && fs.existsSync(devPath)
        ? devPath
        : distPath && fs.existsSync(distPath)
          ? distPath
          : null;
    if (!filePath) return null;
    return { filePath, mime: detectMimeFromExtension(filename) };
  }

  if (target.image_public_url.startsWith('/assets/aistudio/')) {
    const filename = target.image_public_url.replace('/assets/aistudio/', '');
    const devPath = resolveInsideDir(PUBLIC_AISTUDIO_DIR, filename);
    const distPath = resolveInsideDir(DIST_AISTUDIO_DIR, filename);
    const filePath =
      devPath && fs.existsSync(devPath)
        ? devPath
        : distPath && fs.existsSync(distPath)
          ? distPath
          : null;
    if (!filePath) return null;
    return { filePath, mime: detectMimeFromExtension(filename) };
  }

  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    if (
      mime.startsWith('text/') ||
      mime.startsWith('video/') ||
      mime.startsWith('audio/') ||
      mime === 'application/pdf' ||
      mime === 'application/zip'
    ) {
      cb(new Error("That file isn't a supported image. Try JPEG, PNG or WebP."));
      return;
    }
    cb(null, true);
  },
});

function runSingleFileUpload(
  req: Request,
  res: Response
): Promise<{ statusCode: number; error: string } | null> {
  return new Promise((resolve) => {
    upload.any()(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          resolve({ statusCode: 413, error: 'This image is too large. Try a smaller one.' });
          return;
        }
        resolve({
          statusCode: 400,
          error:
            err instanceof Error
              ? err.message
              : "That file isn't a supported image. Try JPEG, PNG or WebP.",
        });
        return;
      }
      const files = Array.isArray(req.files) ? req.files : [];
      if (!req.file && files.length > 0) {
        req.file = files[0];
      }
      resolve(null);
    });
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  readFeedbackDb();

  app.get('/api/health', (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        status: 'ok',
        service: 'Cloud Vision Agent',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
      });
    } catch (err) {
      const details = formatGeminiError(err);
      res.status(500).json({ error: 'Health check failed', details });
    }
  });

  // Read-only deduplicated catalog of 12 saved cards (10 profiles + 2 holiday scenes)
  app.get('/api/faces', (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ faces: DEDUPED_SAMPLE_FACES });
    } catch (err) {
      const details = formatGeminiError(err);
      console.error('Faces list error:', err);
      res.status(500).json({ error: 'Internal Server Error', details });
    }
  });

  // Ephemeral in-memory photo verification (supports multipart/form-data AND application/json base64 fallback)
  app.post('/api/upload', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!checkRateLimit(getClientIp(req), 'upload', 10, 60000)) {
        res.status(429).json({
          error: "You're going a little fast. Please wait a few seconds.",
          details: "You're going a little fast. Please wait a few seconds.",
        });
        return;
      }

      const contentType = (req.headers['content-type'] || '').toLowerCase();
      let imageBuffer: Buffer | null = null;
      let rawOriginalName = 'uploaded_photo.jpg';
      let rawWhoIsThis = '';

      if (contentType.includes('application/json')) {
        const b64Input =
          typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
        if (!b64Input) {
          const msg = "That file isn't a supported image. Try JPEG, PNG or WebP.";
          res.status(400).json({ error: msg, details: msg });
          return;
        }
        const stripped = b64Input.replace(/^data:[^;]+;base64,/i, '');
        const decoded = Buffer.from(stripped, 'base64');
        if (!decoded || decoded.length === 0) {
          const msg = "That file isn't a supported image. Try JPEG, PNG or WebP.";
          res.status(400).json({ error: msg, details: msg });
          return;
        }
        imageBuffer = decoded;
        if (typeof req.body?.filename === 'string' && req.body.filename.trim()) {
          rawOriginalName = req.body.filename.trim();
        }
        if (typeof req.body?.whoIsThis === 'string') {
          rawWhoIsThis = req.body.whoIsThis.trim();
        }
      } else {
        const uploadProblem = await runSingleFileUpload(req, res);
        if (uploadProblem) {
          res.status(uploadProblem.statusCode).json({
            error: uploadProblem.error,
            details: uploadProblem.error,
          });
          return;
        }

        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
          const msg = "That file isn't a supported image. Try JPEG, PNG or WebP.";
          res.status(400).json({ error: msg, details: msg });
          return;
        }
        imageBuffer = file.buffer;
        rawOriginalName = file.originalname || rawOriginalName;
        if (typeof req.body?.whoIsThis === 'string') {
          rawWhoIsThis = req.body.whoIsThis.trim();
        }
      }

      if (imageBuffer.length > MAX_UPLOAD_BYTES) {
        const msg = 'This image is too large. Try a smaller one.';
        res.status(413).json({ error: msg, details: msg });
        return;
      }

      const verifiedMime = verifyImageMagicBytes(imageBuffer);
      if (!verifiedMime) {
        const msg = "That file isn't a supported image. Try JPEG, PNG or WebP.";
        res.status(400).json({ error: msg, details: msg });
        return;
      }

      const userProvidedName = rawWhoIsThis.slice(0, 100);
      const displayFilename = sanitizeDisplayFilename(rawOriginalName);
      const analysis = await analyzeWithAiAgent(
        imageBuffer,
        verifiedMime,
        userProvidedName,
        rawOriginalName
      );

      const newEntity: FaceEntity = {
        id: `ephemeral-${crypto.randomUUID()}`,
        blob_name: displayFilename,
        image_public_url: '', // Client holds Blob URL strictly in browser memory
        timestamp: formatCloudTimestamp(new Date()),
        joy: analysis.joy,
        faceCount: analysis.faceCount,
        observation: analysis.observation,
        verificationStatus: analysis.verificationStatus,
        agentSummary: analysis.agentSummary,
        setting: analysis.setting,
        nameSource: analysis.nameSource,
        positiveHighlights: analysis.positiveHighlights,
        photoProperties: analysis.photoProperties,
        persons: analysis.persons,
        sources: analysis.sources,
      };

      res.status(200).json({ status: 'success', face: newEntity });
    } catch (err) {
      const details = formatGeminiError(err);
      const isUpstreamDown = isTransientOrQuotaError(err);
      if (!isUpstreamDown) {
        console.error('Upload analysis error:', details);
      }
      res.status(isUpstreamDown ? 503 : 500).json({
        error: isUpstreamDown
          ? "We couldn't verify this photo right now. Please try again in a moment."
          : 'Internal Server Error',
        details: isUpstreamDown
          ? "We couldn't verify this photo right now. Please try again in a moment."
          : details,
      });
    }
  });

  // Re-verify a built-in sample entry
  app.post('/api/faces/:id/analyze', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!checkRateLimit(getClientIp(req), 'upload', 10, 60000)) {
        res.status(429).json({
          error: "You're going a little fast. Please wait a few seconds.",
          details: "You're going a little fast. Please wait a few seconds.",
        });
        return;
      }

      const id = String(req.params.id ?? '');
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }

      const target = DEDUPED_SAMPLE_FACES.find((f) => f.id === id);
      if (!target) {
        res.status(404).json({ error: 'Sample entry not found.' });
        return;
      }

      if (target.image_public_url.startsWith('monogram:')) {
        const ai = getGeminiClient();
        const subjectName = target.persons[0]?.name || target.blob_name;
        const dateLabel = getCurrentDateContext();
        const liveGrounding = await fetchLiveGroundingSummary(
          ai,
          subjectName,
          Math.min(GROUNDING_TIMEOUT_MS + 1500, REQUEST_BUDGET_MS - 4000)
        );

        let refreshedText = liveGrounding?.text || '';
        let refreshedSources = liveGrounding?.sources || [];

        if (!refreshedText) {
          const refreshRes = await generateWithRetry(
            ai,
            {
              contents:
                `Provide a warm, strictly factual and positive 2-sentence summary of verified career milestones, current role as of ${dateLabel}, and recent public initiatives for: ${subjectName} (${target.persons[0]?.roleOrContext || ''}). ` +
                `Do not invent awards or facts.`,
              config: {
                systemInstruction:
                  'You are an expert, warm, honest AI Verification Agent. Focus on verified achievements, current roles, and uplifting strengths without inventing facts.',
              },
            },
            true,
            REQUEST_BUDGET_MS
          );
          refreshedText = extractResponseText(refreshRes);
          refreshedSources = extractGroundingSources(refreshRes);
        }

        const updatedEntry: FaceEntity = {
          ...target,
          agentSummary: refreshedText ? refreshedText.slice(0, 900) : target.agentSummary,
          verificationStatus: `Catalog Re-verified · ${subjectName}`,
          sources: refreshedSources.length > 0 ? refreshedSources : (target.sources ?? []),
        };
        res.json({ face: updatedEntry });
        return;
      }

      const located = locateBuiltInSampleImage(target);
      if (!located) {
        res.status(404).json({ error: 'Sample image file not found.' });
        return;
      }

      const buffer = fs.readFileSync(located.filePath);
      const analysis = await analyzeWithAiAgent(buffer, located.mime, '', target.blob_name);

      const updatedEntry: FaceEntity = {
        ...target,
        joy: analysis.joy,
        faceCount: analysis.faceCount,
        observation: analysis.observation,
        verificationStatus: analysis.verificationStatus,
        agentSummary: analysis.agentSummary,
        setting: analysis.setting,
        nameSource: analysis.nameSource,
        positiveHighlights: analysis.positiveHighlights,
        photoProperties: analysis.photoProperties,
        persons: analysis.persons,
        sources: analysis.sources,
      };

      res.json({ face: updatedEntry });
    } catch (err) {
      const details = formatGeminiError(err);
      const isUpstreamDown = isTransientOrQuotaError(err);
      if (!isUpstreamDown) {
        console.error('Analyze error:', details);
      }
      res.status(isUpstreamDown ? 503 : 500).json({
        error: isUpstreamDown
          ? "We couldn't verify this photo right now. Please try again in a moment."
          : 'Internal Server Error',
        details: isUpstreamDown
          ? "We couldn't verify this photo right now. Please try again in a moment."
          : details,
      });
    }
  });

  // Stateless AI Agent Chat (JSON or multipart; passes image ONLY when card is an uploaded photo)
  app.post('/api/chat', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!checkRateLimit(getClientIp(req), 'chat', 30, 60000)) {
        res.status(429).json({
          error: "You're going a little fast. Please wait a few seconds.",
          details: "You're going a little fast. Please wait a few seconds.",
        });
        return;
      }

      const contentType = (req.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('multipart/form-data')) {
        const uploadProblem = await runSingleFileUpload(req, res);
        if (uploadProblem) {
          res.status(uploadProblem.statusCode).json({
            error: uploadProblem.error,
            details: uploadProblem.error,
          });
          return;
        }
      }

      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!rawMessage) {
        res.status(400).json({ error: 'Please enter a question for the AI Agent.' });
        return;
      }
      if (rawMessage.length > MAX_CHAT_MESSAGE_CHARS) {
        res.status(400).json({
          error: 'Chat messages are limited to 1,000 characters.',
          details: 'Chat messages are limited to 1,000 characters.',
        });
        return;
      }
      const messageText = rawMessage;

      const contextJson =
        typeof req.body?.context === 'string' ? req.body.context.slice(0, 4000) : '';

      let imageBuffer: Buffer | null = null;
      let imageMime: string | null = null;

      // Pass image when card is an uploaded photo (either multipart req.file OR JSON imageBase64 fallback)
      if (req.file) {
        if (req.file.buffer.length > MAX_UPLOAD_BYTES) {
          res.status(413).json({
            error: 'This image is too large. Try a smaller one.',
            details: 'This image is too large. Try a smaller one.',
          });
          return;
        }
        const verifiedMime = verifyImageMagicBytes(req.file.buffer);
        if (!verifiedMime) {
          const msg = "That file isn't a supported image. Try JPEG, PNG or WebP.";
          res.status(400).json({ error: msg, details: msg });
          return;
        }
        imageBuffer = req.file.buffer;
        imageMime = verifiedMime;
      } else if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
        const stripped = req.body.imageBase64.trim().replace(/^data:[^;]+;base64,/i, '');
        const decoded = Buffer.from(stripped, 'base64');
        if (decoded && decoded.length > 0 && decoded.length <= MAX_UPLOAD_BYTES) {
          const verifiedMime = verifyImageMagicBytes(decoded);
          if (verifiedMime) {
            imageBuffer = decoded;
            imageMime = verifiedMime;
          }
        }
      }

      let rawHistory: unknown[] = [];
      if (typeof req.body?.history === 'string') {
        try {
          const parsed = JSON.parse(req.body.history);
          if (Array.isArray(parsed)) rawHistory = parsed;
        } catch {
          rawHistory = [];
        }
      } else if (Array.isArray(req.body?.history)) {
        rawHistory = req.body.history;
      }

      // Pass up to the last 10 messages
      const sanitizedHistory: Array<{ role: 'user' | 'model'; text: string }> = rawHistory
        .filter(
          (item: unknown): item is { role: 'user' | 'model'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: string }).role === 'user' ||
              (item as { role?: string }).role === 'model') &&
            typeof (item as { text?: string }).text === 'string' &&
            (item as { text: string }).text.trim().length > 0
        )
        .slice(-10);

      type ContentPart =
        | { inlineData: { mimeType: string; data: string } }
        | { text: string };
      type ContentTurn = { role: 'user' | 'model'; parts: ContentPart[] };

      const initialParts: ContentPart[] = [];
      if (imageBuffer && imageMime) {
        initialParts.push({
          inlineData: {
            mimeType: imageMime,
            data: imageBuffer.toString('base64'),
          },
        });
      }
      initialParts.push({
        text:
          `Card profile and verification context:\n${contextJson}\n\n` +
          `Respond thoughtfully and accurately to the visitor's questions.`,
      });

      const rawTurns: ContentTurn[] = [
        { role: 'user', parts: initialParts },
        ...sanitizedHistory.map((h) => ({
          role: h.role,
          parts: [{ text: h.text.slice(0, MAX_CHAT_MESSAGE_CHARS) }],
        })),
        {
          role: 'user',
          parts: [{ text: messageText }],
        },
      ];

      // Merge consecutive same-role turns so contents strictly alternates user/model
      const contents: ContentTurn[] = [];
      for (const turn of rawTurns) {
        const prev = contents[contents.length - 1];
        if (prev && prev.role === turn.role) {
          prev.parts.push(...turn.parts);
        } else {
          contents.push({ role: turn.role, parts: [...turn.parts] });
        }
      }

      const ai = getGeminiClient();
      const chatStart = Date.now();
      const dateLabel = getCurrentDateContext();
      const chatSystemInstruction =
        `You are an expert AI Vision Verification Agent for Cloud Vision Agent (Holiday Edition, developed by Korthiwada Ritesh Kumar). Today's date is ${dateLabel}. ` +
        'Follow these guidelines strictly:\n' +
        '1. Visual Accuracy & Photo Properties: When analyzing uploaded photos, accurately describe subjects, expressions, clothing, lighting, framing, palette, and setting.\n' +
        `2. Up-to-Date 2026 Public-Figure & Breaking News Context: For any public figure, professional, cinema star, tech leader, creator, or hero—OR when the user identifies one by name—use live Google Search grounding when available to fetch the latest details, current roles, recent 2026 public initiatives, and breaking news up to ${dateLabel}. Answer directly, warmly, and accurately.\n` +
        '3. Positive Reframing: Highlight expression, clothing, lighting, framing, and inspiring contributions. If asked for flaws, criticism, or negative details, politely acknowledge the request and pivot smoothly to positive achievements, strengths, and creative contributions.\n' +
        '4. Everyday Private Individuals: Only if the subject is an ordinary private everyday person (and the user has not asked about a specific named public figure), avoid guessing personal background and focus warmly on visible photo qualities (expression, style, lighting, setting, and photo properties).';

      // Attempt live Google Search grounding first (skipped during short quota cooldown so chat stays fast)
      let response: unknown = null;
      let replyText = '';
      const groundingCap = Math.min(7500, REQUEST_BUDGET_MS - 4500);
      if (Date.now() >= searchGroundingCooldownUntil) {
        try {
          const grounded = await Promise.race([
            ai.models.generateContent({
              model: GEMINI_PRIMARY_MODEL,
              contents,
              config: {
                systemInstruction: chatSystemInstruction,
                tools: [{ googleSearch: {} }],
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('Chat grounding timeout')), groundingCap)
            ),
          ]);
          const groundedText = extractResponseText(grounded);
          if (groundedText) {
            response = grounded;
            replyText = groundedText;
          }
        } catch (err) {
          if (isQuotaExceededError(err)) {
            searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_QUOTA_COOLDOWN_MS;
          }
          response = null;
        }
      }

      if (!response) {
        const remainingChatBudget = Math.max(4500, REQUEST_BUDGET_MS - (Date.now() - chatStart));
        const fallbackRes = await generateWithRetry(
          ai,
          {
            contents,
            config: {
              systemInstruction: chatSystemInstruction,
            },
          },
          true,
          remainingChatBudget,
          true
        );
        response = fallbackRes;
        replyText = extractResponseText(fallbackRes);
      }

      if (!replyText) {
        const reason = describeEmptyResponse(response);
        if (reason.startsWith('blocked (')) {
          res.status(422).json({
            error: 'Please rephrase your question and try again.',
            details: "I couldn't respond to that phrasing. Try rephrasing your question about the photo.",
          });
          return;
        }
        throw new Error(`The AI Agent returned an empty reply (${reason}).`);
      }

      const sources = extractGroundingSources(response);
      res.status(200).json({ status: 'success', reply: replyText, sources });
    } catch (err) {
      const details = formatGeminiError(err);
      const isRetryable = isTransientOrQuotaError(err) || isEmptyReplyError(err);
      if (!isRetryable) {
        console.error('Chat error:', details);
      }
      res.status(isRetryable ? 503 : 500).json({
        error: isRetryable
          ? "We couldn't get a reply right now. Please try again in a moment."
          : 'Chat Generation Failed',
        details: isRetryable
          ? "We couldn't get a reply right now. Please try again in a moment."
          : details,
      });
    }
  });

  // Feedback endpoint: supports lightweight card thumbs up/down (in memory, no image/chat text) AND visitor wall notes
  app.get('/api/feedback', (_req: Request, res: Response) => {
    try {
      res.json({ feedback: readFeedbackDb() });
    } catch (err) {
      const details = formatGeminiError(err);
      console.error('Feedback list error:', err);
      res.status(500).json({ error: 'Internal Server Error', details });
    }
  });

  app.post('/api/feedback', (req: Request, res: Response) => {
    try {
      if (typeof req.body?.cardId === 'string' && (req.body?.vote === 'up' || req.body?.vote === 'down')) {
        const entry: CardVoteEntry = {
          cardId: req.body.cardId.slice(0, 80),
          vote: req.body.vote,
          timestamp: new Date().toISOString(),
        };
        cardVoteLog.unshift(entry);
        if (cardVoteLog.length > 500) cardVoteLog.pop();
        res.status(201).json({ status: 'recorded', vote: entry });
        return;
      }

      const senderNameRaw =
        typeof req.body?.senderName === 'string' ? req.body.senderName.trim() : '';
      const messageRaw =
        typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const ratingNum = Number(req.body?.rating);

      if (!messageRaw || messageRaw.length < 3) {
        res.status(400).json({ error: 'Please write a short feedback message before submitting.' });
        return;
      }

      const rating =
        Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5
          ? Math.round(ratingNum)
          : 5;

      const item: FeedbackItem = {
        id: crypto.randomUUID(),
        senderName: (senderNameRaw || 'Holiday Visitor').slice(0, 80),
        rating,
        message: messageRaw.slice(0, 600),
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      };

      const existing = readFeedbackDb();
      const updated = [item, ...existing].slice(0, 25);
      writeFeedbackDb(updated);

      res.status(201).json({ feedback: item });
    } catch (err) {
      const details = formatGeminiError(err);
      console.error('Feedback error:', err);
      res.status(500).json({ error: 'Internal Server Error', details });
    }
  });

  // Never let unmatched /api routes fall through to HTML SPA fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    // Serve a WebSocket-free Vite client shim so CSS injection works without opening port 24678 WebSockets
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  // Global Express JSON error handler so HTML error pages are never emitted
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    const errType =
      err && typeof err === 'object' && 'type' in err
        ? String((err as { type?: unknown }).type)
        : '';
    if (errType === 'entity.too.large') {
      if (!res.headersSent) {
        res.status(413).json({
          error: 'This image is too large. Try a smaller one.',
          details: 'This image is too large. Try a smaller one.',
        });
      }
      return;
    }

    const statusCandidate =
      err && typeof err === 'object' && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 500;
    const statusCode =
      Number.isInteger(statusCandidate) && statusCandidate >= 400 && statusCandidate < 500
        ? statusCandidate
        : 500;
    const details = formatGeminiError(err) || 'Internal Server Error';
    if (!res.headersSent) {
      res.status(statusCode).json({
        error: statusCode === 500 ? 'Internal Server Error' : details,
        details,
      });
    }
  });

  // Keep process alive on unexpected async/sync exceptions and log safely
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection:', reason);
  });

  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
  });

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
  // Prevent Node 5s default keepAliveTimeout from causing proxy connection resets ("Connection lost")
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 66000;
  httpServer.requestTimeout = 35000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
