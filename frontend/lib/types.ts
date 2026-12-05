export type TranscriptSegment = {
  id: string;
  speaker: string;
  timestamp: string;
  text: string;
};

export type Concept = {
  /** Stable id derived from the term (see lib/item-ids.ts); backfilled on read. */
  id?: string;
  term: string;
  description: string;
};

export type Flashcard = {
  /** Stable id derived from the question; backfilled on read. */
  id?: string;
  question: string;
  answer: string;
  confidence?: "easy" | "good" | "hard" | "again";
  lastReviewed?: string;
  nextReview?: string;
  interval?: number;
};

export type QuizItem = {
  /** Stable id derived from the question; backfilled on read. */
  id?: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
};

export type ExerciseSubmission = {
  type: "text" | "image";
  content: string;
  submittedAt: string;
};

export type ExerciseFeedback = {
  grade: "correct" | "partial" | "incorrect";
  explanation: string;
  receivedAt: string;
};

export type ActionItem = {
  id: string;
  title: string;
  owner: string;
  status: "pending" | "completed";
  dueLabel: string;
  sourceSegmentId?: string;
  exercisePrompt?: string;
  submission?: ExerciseSubmission;
  feedback?: ExerciseFeedback;
};

export type MindMapNode = {
  id: string;
  label: string;
  accent?: "violet" | "blue" | "green" | "amber";
  children?: MindMapNode[];
};

export type SessionInsight = {
  id: string;
  label: string;
  value: string;
  description: string;
  tone: "neutral" | "good" | "warning";
};

export type Bookmark = {
  id: string;
  segmentId: string;
  label: string;
  createdAt: string;
};

export type SessionComment = {
  id: string;
  text: string;
  createdAt: string;
  segmentId?: string;
};

export type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  content: string;
  createdAt: string;
};

export type QuizAttempt = {
  sessionId: string;
  timestamp: string;
  correct: number;
  total: number;
};

export type FlashcardAttempt = {
  sessionId: string;
  timestamp: string;
  reviewed: number;
};

/** One answered quiz question or graded flashcard. */
export type ItemAttempt = {
  sessionId: string;
  itemId: string;
  kind: "quiz" | "card";
  correct: boolean;
  confidence?: "sure" | "unsure" | "guess";
  at: string;
};

export type StudySession = {
  id: string;
  title: string;
  course: string;
  createdAt: string;
  starred: boolean;
  sourceFileName: string;
  sourceFileType: string;
  sourceKind: "audio" | "video" | "text";
  templateId: "class-summary" | "exam-review" | "meeting-notes";
  sourceUrl?: string;
  transcript: TranscriptSegment[];
  /**
   * True only when the transcript's timestamps come from the recording (a
   * transcription with timing). Pasted text, notes and older sessions have
   * no real times, so nothing shows or cites a minute for them.
   */
  transcriptTimed?: boolean;
  summary: string;
  keyConcepts: Concept[];
  flashcards: Flashcard[];
  quiz: QuizItem[];
  actionItems: ActionItem[];
  mindMap: MindMapNode;
  bookmarks: Bookmark[];
  comments: SessionComment[];
  insights: SessionInsight[];
  chatHistory: ChatMessage[];
  stats: {
    wordCount: number;
    segmentCount: number;
    estimatedDurationMinutes: number;
  };
  studyMetrics: {
    completionRate: number;
    quizAccuracy: number;
    reviewCount: number;
    lastReviewedAt?: string;
  };
  /**
   * Materia this class belongs to. Backfilled on read from `course` as a
   * virtual id (`course:<normalized subject>`, see `lib/materia-types.ts`);
   * `""` means "Sin materia".
   */
  materiaId?: string;
  /** Week of the materia's programme the class sits in. */
  weekId?: string;
  /** Programme topics the class covered (0-2). */
  topicIds?: string[];
  /** Local day of the class (YYYY-MM-DD); backfilled on read from `createdAt`. */
  classDate?: string;
  /** Short "de qué se habló", editable. */
  talkedAbout?: string;
  /** Who placed the class in its week: a `"user"` placement is never changed by the AI. */
  weekPlacement?: "ai" | "user";
  /** Who chose the topics: a `"user"` choice is never changed by the AI. */
  topicsPlacement?: "ai" | "user";
  /** Set on every write (ISO); a backup import keeps whichever copy is newer. */
  updatedAt?: string;
  /** Set on a deleted record (tombstone); never shown. */
  deletedAt?: string;
};

export type SessionDraftInput = {
  title: string;
  course: string;
  fileName?: string;
  fileType?: string;
  sourceUrl?: string;
  templateId?: StudySession["templateId"];
  notes?: string;
  /** Timed speech segments from a transcription; when given, the transcript keeps their real times. */
  segments?: { start: number; text: string }[];
  /**
   * Materia picked in the composer; `""` is "Sin materia". The composers
   * always send it, so the subject resolver never guesses for a new class.
   */
  materiaId?: string;
  /** Local day of the class (YYYY-MM-DD); today when absent. */
  classDate?: string;
  /** Week of the materia the class sits in. */
  weekId?: string;
  /** `"user"` when the student changed the suggested week by hand. */
  weekPlacement?: "ai" | "user";
};
