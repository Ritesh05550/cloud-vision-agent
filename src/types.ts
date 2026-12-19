export type JoyLikelihood =
  | 'VERY_UNLIKELY'
  | 'UNLIKELY'
  | 'POSSIBLE'
  | 'LIKELY'
  | 'VERY_LIKELY'
  | 'NOT_APPLICABLE';

export type NameSource =
  | 'visible_text'
  | 'user_provided'
  | 'fictional_character'
  | 'catalog'
  | 'unidentified';

export interface PersonDetail {
  name: string;
  nameSource: NameSource;
  isPublicFigure: boolean;
  roleOrContext: string;
  clothingAndStyle?: string;
  whoTheyAre?: string;
  famousFor?: string;
  developedOrCreated?: string;
  estimatedAge: string;
  gender: string;
  expression: string;
  confidenceNote: string;
}

export interface PhotoProperties {
  format: string;
  dimensions: string;
  fileSize: string;
  framing: string;
  lighting: string;
  palette: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
  createdAt?: string;
  failedQuestion?: string;
}

export interface FaceEntity {
  id: string;
  blob_name: string;
  image_public_url: string;
  timestamp: string;
  joy: JoyLikelihood;
  faceCount: number;
  observation: string;
  verificationStatus: string;
  agentSummary: string;
  setting?: string;
  nameSource?: NameSource;
  positiveHighlights?: string[];
  photoProperties?: PhotoProperties;
  persons: PersonDetail[];
  sources?: GroundingSource[];
  isSample?: boolean;
  isEphemeral?: boolean;
  localFile?: File;
  userProvidedName?: string;
}

export interface FeedbackItem {
  id: string;
  senderName: string;
  rating: number;
  message: string;
  createdAt: string;
}

export type FilterMode = 'all' | 'joyful' | 'other';
