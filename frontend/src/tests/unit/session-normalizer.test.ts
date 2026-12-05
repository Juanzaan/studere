import { describe, it, expect, vi, beforeEach } from 'vitest';
import { normalizeSession } from '@/lib/session-utils';
import { itemId } from '@/lib/item-ids';
import { StudySession } from '@/lib/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeMinimalSession(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 'test-1',
    title: 'Test Session',
    course: 'Test Course',
    createdAt: '2025-01-01T00:00:00Z',
    starred: false,
    sourceFileName: 'test.mp3',
    sourceFileType: 'audio/mp3',
    sourceKind: 'audio',
    templateId: 'class-summary',
    summary: '## Tema principal\n\nThis is a sufficiently long paragraph with many words that will pass all the validation checks in the normalizer code. It needs to be at least two hundred characters long to avoid the summary quality warning being triggered by length checks.',
    keyConcepts: [
      { term: 'Valid Concept A', description: 'This is a detailed description of the concept that contains more than fifteen words so it passes the filter concepts validation inside the normalizer.' },
      { term: 'Valid Concept B', description: 'Another detailed description of a concept that exceeds the minimum word count threshold and will be kept after filtering.' },
    ],
    flashcards: [
      { question: 'What is the first concept?', answer: 'The answer to the first question.' },
    ],
    quiz: [
      {
        question: 'What is the main topic?',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correct: 0,
        explanation: 'This is a detailed explanation that contains well over twenty words so that it passes the quiz validation threshold in the normalizer code.',
      },
    ],
    transcript: [
      { id: 'seg-1', text: 'This is the first segment of the transcript.', speaker: 'Profesor', timestamp: '00:00' },
    ],
    bookmarks: [],
    comments: [],
    insights: [],
    actionItems: [
      { id: 'task-1', title: 'Review the validated concept with extra depth for full understanding', owner: 'Tú', status: 'pending', dueLabel: 'Hoy' },
    ],
    mindMap: { id: 'root', label: 'Test', children: [] },
    chatHistory: [],
    stats: { wordCount: 200, segmentCount: 1, estimatedDurationMinutes: 10 },
    studyMetrics: { completionRate: 0, quizAccuracy: 0, reviewCount: 0 },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// normalizeTranscriptSegment
// ---------------------------------------------------------------------------

describe('normalizeSession — transcript normalization', () => {
  it('should generate sequential ids for segments missing id', () => {
    const session = makeMinimalSession({
      transcript: [
        { text: 'No id' } as any,
        { text: 'Also no id' } as any,
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.transcript[0].id).toBe('seg-1');
    expect(normalized.transcript[1].id).toBe('seg-2');
  });

  it('does not invent speakers when they are missing', () => {
    const session = makeMinimalSession({
      transcript: [
        { id: 's1', text: 'First' } as any,
        { id: 's2', text: 'Second' } as any,
        { id: 's3', text: 'Third' } as any,
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.transcript.map((s) => s.speaker)).toEqual(['', '', '']);
  });

  it('does not invent timestamps when they are missing', () => {
    const session = makeMinimalSession({
      transcript: [
        { id: 's1', text: 'First' } as any,
        { id: 's2', text: 'Second' } as any,
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.transcript[0].timestamp).toBe('');
    expect(normalized.transcript[1].timestamp).toBe('');
    expect(normalized.transcriptTimed).toBe(false);
  });

  it('keeps transcriptTimed only when it is true', () => {
    expect(normalizeSession(makeMinimalSession({ transcriptTimed: true } as any)).transcriptTimed).toBe(true);
    expect(normalizeSession(makeMinimalSession({ transcriptTimed: 'yes' } as any)).transcriptTimed).toBe(false);
  });

  it('should set empty text to empty string', () => {
    const session = makeMinimalSession({
      transcript: [
        { id: 's1', speaker: 'Profesor', timestamp: '00:00' } as any,
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.transcript[0].text).toBe('');
  });

  it('should preserve existing transcript fields', () => {
    const session = makeMinimalSession({
      transcript: [
        { id: 'my-id', text: 'Custom text', speaker: 'Student', timestamp: '01:23' },
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.transcript[0].id).toBe('my-id');
    expect(normalized.transcript[0].text).toBe('Custom text');
    expect(normalized.transcript[0].speaker).toBe('Student');
    expect(normalized.transcript[0].timestamp).toBe('01:23');
  });
});

// ---------------------------------------------------------------------------
// filterConcepts
// ---------------------------------------------------------------------------

describe('normalizeSession — concepts', () => {
  it('keeps short descriptions and single-word terms as saved', () => {
    const normalized = normalizeSession(makeMinimalSession({
      keyConcepts: [
        { term: 'Pago', description: 'Cumplimiento de la obligación.' },
        { term: 'Mora', description: 'Retardo imputable,' },
      ],
    }));
    expect(normalized.keyConcepts.map((c) => c.term)).toEqual(['Pago', 'Mora']);
  });

  it('drops concepts with no term or no description', () => {
    const normalized = normalizeSession(makeMinimalSession({
      keyConcepts: [
        { term: '   ', description: 'Algo.' },
        { term: 'Sin descripción', description: '' },
      ],
    }));
    expect(normalized.keyConcepts).toHaveLength(0);
  });

  it('drops the same term twice, ignoring case and accents', () => {
    const normalized = normalizeSession(makeMinimalSession({
      keyConcepts: [
        { term: 'Árbol AVL', description: 'Uno.' },
        { term: 'arbol avl', description: 'Dos.' },
        { term: 'Rotación', description: 'Tres.' },
      ],
    }));
    expect(normalized.keyConcepts.map((c) => c.term)).toEqual(['Árbol AVL', 'Rotación']);
  });

  it('does not log per item', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    normalizeSession(makeMinimalSession({ summary: 'Short.', keyConcepts: [{ term: '', description: '' }] }));
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe('normalizeSession — flashcards', () => {
  it('keeps similar questions with different answers', () => {
    const normalized = normalizeSession(makeMinimalSession({
      flashcards: [
        { question: '¿Cuál es la complejidad de insertar en un árbol AVL?', answer: 'O(log n), con rotaciones.' },
        { question: '¿Cuál es la complejidad de eliminar en un árbol AVL?', answer: 'O(log n), puede rotar en cada nivel.' },
      ],
    }));
    expect(normalized.flashcards).toHaveLength(2);
  });

  it('drops an exact repeat of a card', () => {
    const normalized = normalizeSession(makeMinimalSession({
      flashcards: [
        { question: '¿Qué es un AVL?', answer: 'Un árbol balanceado.' },
        { question: '¿Qué es un AVL? ', answer: 'Un árbol balanceado' },
      ],
    }));
    expect(normalized.flashcards).toHaveLength(1);
  });

  it('keeps every card of a large deck', () => {
    const flashcards = Array.from({ length: 120 }, (_, i) => ({ question: `Pregunta ${i}`, answer: `Respuesta ${i}` }));
    expect(normalizeSession(makeMinimalSession({ flashcards })).flashcards).toHaveLength(120);
  });

  it('should preserve valid confidence values', () => {
    const normalized = normalizeSession(makeMinimalSession({
      flashcards: [
        { question: 'Test question?', answer: 'Test answer', confidence: 'easy' },
        { question: 'Second question?', answer: 'Second answer', confidence: 'hard' },
      ],
    }));
    expect(normalized.flashcards[0].confidence).toBe('easy');
    expect(normalized.flashcards[1].confidence).toBe('hard');
  });

  it('should set invalid confidence to undefined', () => {
    const normalized = normalizeSession(makeMinimalSession({
      flashcards: [{ question: 'Test question?', answer: 'Test answer', confidence: 'unknown' as any }],
    }));
    expect(normalized.flashcards[0].confidence).toBeUndefined();
  });

  it('should handle empty flashcard array', () => {
    expect(normalizeSession(makeMinimalSession({ flashcards: [] })).flashcards).toEqual([]);
  });
});

describe('normalizeSession — quiz', () => {
  it('keeps true/false questions and short explanations', () => {
    const normalized = normalizeSession(makeMinimalSession({
      quiz: [{ question: 'Una TL de R3 en R2 puede ser inyectiva.', options: ['Verdadero', 'Falso'], correct: 1, explanation: 'Correcto.' }],
    }));
    expect(normalized.quiz).toHaveLength(1);
  });

  it('drops a question with fewer than two options', () => {
    const normalized = normalizeSession(makeMinimalSession({
      quiz: [{ question: '¿Algo?', options: ['Solo una'], correct: 0, explanation: '' }],
    }));
    expect(normalized.quiz).toHaveLength(0);
  });

  it('drops a question whose answer points nowhere', () => {
    const normalized = normalizeSession(makeMinimalSession({
      quiz: [
        { question: 'A?', options: ['A', 'B', 'C'], correct: 5, explanation: '' },
        { question: 'B?', options: ['A', 'B', 'C'], correct: -1, explanation: '' },
      ],
    }));
    expect(normalized.quiz).toHaveLength(0);
  });

  it('should keep valid quiz questions', () => {
    const normalized = normalizeSession(makeMinimalSession());
    expect(normalized.quiz).toHaveLength(1);
    expect(normalized.quiz[0].question).toBe('What is the main topic?');
  });

  it('should handle empty quiz array', () => {
    expect(normalizeSession(makeMinimalSession({ quiz: [] })).quiz).toEqual([]);
  });
});

describe('normalizeSession — tasks', () => {
  it('keeps short tasks and drops empty ones', () => {
    const normalized = normalizeSession(makeMinimalSession({
      actionItems: [
        { id: 'a', title: 'Entregar TP2', owner: 'Vos', status: 'pending', dueLabel: 'Hoy' },
        { id: 'b', title: '  ', owner: 'Vos', status: 'pending', dueLabel: 'Hoy' },
      ],
    }));
    expect(normalized.actionItems.map((t) => t.title)).toEqual(['Entregar TP2']);
  });

  it('should create default action items when none provided', () => {
    const normalized = normalizeSession(makeMinimalSession({ actionItems: undefined as any }));
    expect(normalized.actionItems.length).toBeGreaterThanOrEqual(1);
  });

  it('should preserve an intentionally emptied actionItems array', () => {
    expect(normalizeSession(makeMinimalSession({ actionItems: [] })).actionItems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// normalizeSession — summary handling
// ---------------------------------------------------------------------------

describe('normalizeSession — summary normalization', () => {
  it('should convert old array-format summary to string', () => {
    const session = makeMinimalSession({
      summary: ['Para 1', 'Para 2', 'Para 3'] as any,
    });
    const normalized = normalizeSession(session);
    expect(typeof normalized.summary).toBe('string');
    expect(normalized.summary).toBe('Para 1\n\nPara 2\n\nPara 3');
  });

  it('should keep string summary unchanged', () => {
    const summary = '## Valid summary that is long enough to pass all checks and has newlines for the quality warning to be satisfied.';
    const session = makeMinimalSession({ summary });
    const normalized = normalizeSession(session);
    expect(normalized.summary).toBe(summary);
  });

  it('should handle undefined summary', () => {
    const session = makeMinimalSession({ summary: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.summary).toBe('');
  });

  it('should handle null summary', () => {
    const session = makeMinimalSession({ summary: null as any });
    const normalized = normalizeSession(session);
    expect(normalized.summary).toBe('');
  });
});

// ---------------------------------------------------------------------------
// normalizeSession — field defaults and preservation
// ---------------------------------------------------------------------------

describe('normalizeSession — field defaults', () => {
  it('should set starred to false when undefined', () => {
    const session = makeMinimalSession({ starred: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.starred).toBe(false);
  });

  it('should backfill createdAt when missing', () => {
    const session = makeMinimalSession({ createdAt: undefined as any });
    const normalized = normalizeSession(session);
    expect(Number.isNaN(new Date(normalized.createdAt).getTime())).toBe(false);
  });

  it('should backfill createdAt when invalid', () => {
    const session = makeMinimalSession({ createdAt: 'not-a-date' });
    const normalized = normalizeSession(session);
    expect(Number.isNaN(new Date(normalized.createdAt).getTime())).toBe(false);
  });

  it('should keep a valid createdAt unchanged', () => {
    const session = makeMinimalSession({ createdAt: '2024-03-01T10:00:00Z' });
    const normalized = normalizeSession(session);
    expect(normalized.createdAt).toBe('2024-03-01T10:00:00Z');
  });

  it('should preserve starred when true', () => {
    const session = makeMinimalSession({ starred: true });
    const normalized = normalizeSession(session);
    expect(normalized.starred).toBe(true);
  });

  it('should set templateId to class-summary when missing', () => {
    const session = makeMinimalSession({ templateId: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.templateId).toBe('class-summary');
  });

  it('should create mindMap when missing', () => {
    const session = makeMinimalSession({ mindMap: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.mindMap).toBeDefined();
    expect(normalized.mindMap.label).toBe('Test Session');
  });

  it('should preserve existing mindMap', () => {
    const mindMap = { id: 'custom-root', label: 'Custom Map', children: [] };
    const session = makeMinimalSession({ mindMap });
    const normalized = normalizeSession(session);
    expect(normalized.mindMap.label).toBe('Custom Map');
  });

  it('should create welcome chat message when chatHistory is empty', () => {
    const session = makeMinimalSession({ chatHistory: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.chatHistory).toHaveLength(1);
    expect(normalized.chatHistory[0].role).toBe('assistant');
    expect(normalized.chatHistory[0].content).toContain('Soy Stude');
  });

  it('should preserve an intentionally emptied chatHistory array', () => {
    const session = makeMinimalSession({ chatHistory: [] });
    const normalized = normalizeSession(session);
    expect(normalized.chatHistory).toEqual([]);
  });

  it('should preserve existing chatHistory', () => {
    const session = makeMinimalSession({
      chatHistory: [
        { id: 'msg-1', role: 'user', content: 'Hello', createdAt: '2025-01-01T00:00:00Z' },
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.chatHistory).toHaveLength(1);
    expect(normalized.chatHistory[0].content).toBe('Hello');
  });

  it('should bookmarks default to empty array', () => {
    const session = makeMinimalSession({ bookmarks: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.bookmarks).toEqual([]);
  });

  it('should comments default to empty array', () => {
    const session = makeMinimalSession({ comments: undefined as any });
    const normalized = normalizeSession(session);
    expect(normalized.comments).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// normalizeSession — stats calculation
// ---------------------------------------------------------------------------

describe('normalizeSession — stats', () => {
  it('should calculate wordCount from transcript when missing', () => {
    const session = makeMinimalSession({
      stats: undefined as any,
      transcript: [
        { id: 's1', text: 'This sentence has exactly seven words now', speaker: 'P', timestamp: '00:00' },
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.stats.wordCount).toBe(7);
    expect(normalized.stats.segmentCount).toBe(1);
  });

  it('should preserve existing stats', () => {
    const session = makeMinimalSession({
      stats: { wordCount: 999, segmentCount: 50, estimatedDurationMinutes: 30 },
    });
    const normalized = normalizeSession(session);
    expect(normalized.stats.wordCount).toBe(999);
    expect(normalized.stats.segmentCount).toBe(50);
    expect(normalized.stats.estimatedDurationMinutes).toBe(30);
  });

  it('should calculate estimatedDurationMinutes when missing', () => {
    const session = makeMinimalSession({
      stats: undefined as any,
      transcript: [],
    });
    const normalized = normalizeSession(session);
    // When wordCount is 0 and no transcript, estimatedDurationMinutes falls to Math.max(5, ...) = 5
    expect(normalized.stats.estimatedDurationMinutes).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// normalizeSession — studyMetrics calculation
// ---------------------------------------------------------------------------

describe('normalizeSession — study metrics', () => {
  it('should calculate completionRate from action items when missing', () => {
    const session = makeMinimalSession({
      studyMetrics: undefined as any,
      actionItems: [
        { id: 'a1', title: 'Task one completed with enough words to pass validation', owner: 'Tú', status: 'completed', dueLabel: 'Hoy' },
        { id: 'a2', title: 'Task two also completed with enough words to pass validation', owner: 'Tú', status: 'completed', dueLabel: 'Hoy' },
        { id: 'a3', title: 'Task three is still pending with enough words to be valid', owner: 'Tú', status: 'pending', dueLabel: 'Hoy' },
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.studyMetrics.completionRate).toBe(67);
  });

  it('should default quizAccuracy and reviewCount to 0 when missing', () => {
    const session = makeMinimalSession({
      studyMetrics: undefined as any,
    });
    const normalized = normalizeSession(session);
    expect(normalized.studyMetrics.quizAccuracy).toBe(0);
    expect(normalized.studyMetrics.reviewCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// normalizeSession — insights
// ---------------------------------------------------------------------------

describe('normalizeSession — insights', () => {
  it('should create default insights when missing', () => {
    const session = makeMinimalSession({ insights: [] });
    const normalized = normalizeSession(session);
    expect(normalized.insights.length).toBeGreaterThanOrEqual(1);
    expect(normalized.insights[0].id).toBeDefined();
  });

  it('should preserve existing insights', () => {
    const session = makeMinimalSession({
      insights: [
        { id: 'custom', label: 'Custom', value: 'Test', description: 'A custom insight', tone: 'good' },
      ],
    });
    const normalized = normalizeSession(session);
    expect(normalized.insights).toHaveLength(1);
    expect(normalized.insights[0].id).toBe('custom');
  });
});

describe('stable item ids', () => {
  it('backfills ids on concepts, cards and quiz items and keeps existing ones', () => {
    const base = makeMinimalSession();
    const s = normalizeSession({
      ...base,
      keyConcepts: [
        { term: 'Alpha', description: 'desc' },
        { term: 'Beta', description: 'desc', id: 'keep-me' },
      ],
      flashcards: [{ question: 'Q1', answer: 'A1' }],
      quiz: [{ question: 'Q2', options: ['a', 'b'], correct: 0, explanation: '' }],
    });
    expect(s.keyConcepts[0].id).toMatch(/^c_[0-9a-f]{8}$/);
    expect(s.keyConcepts[1].id).toBe('keep-me');
    expect(s.flashcards[0].id).toMatch(/^f_[0-9a-f]{8}$/);
    expect(s.quiz[0].id).toMatch(/^q_[0-9a-f]{8}$/);
  });

  it('gives the same id to the same question in two sessions', () => {
    const quiz = [{ question: '¿Qué es V?', options: ['a', 'b'], correct: 0, explanation: '' }];
    const a = normalizeSession(makeMinimalSession({ id: 'a', quiz }));
    const b = normalizeSession(makeMinimalSession({ id: 'b', quiz }));
    expect(a.quiz[0].id).toBe(b.quiz[0].id);
  });
});

describe('materia fields', () => {
  it('backfills materiaId from the subject text, the same for spelling variants', () => {
    const a = normalizeSession(makeMinimalSession({ course: 'Álgebra Lineal' }));
    const b = normalizeSession(makeMinimalSession({ course: '  algebra   lineal ' }));
    expect(a.materiaId).toBe('course:algebra lineal');
    expect(b.materiaId).toBe(a.materiaId);
  });

  it('backfills an empty materiaId ("Sin materia") for a class with no subject', () => {
    expect(normalizeSession(makeMinimalSession({ course: '' })).materiaId).toBe('');
    expect(normalizeSession(makeMinimalSession({ course: undefined as unknown as string })).materiaId).toBe('');
  });

  it('keeps subjects in other scripts apart instead of folding them into "Sin materia"', () => {
    const a = normalizeSession(makeMinimalSession({ course: 'Физика' }));
    const b = normalizeSession(makeMinimalSession({ course: 'Химия' }));
    expect(a.materiaId).not.toBe('');
    expect(a.materiaId).not.toBe(b.materiaId);
  });

  it('backfills classDate as the local day of createdAt', () => {
    const previous = process.env.TZ;
    process.env.TZ = 'America/Montevideo';
    try {
      const s = normalizeSession(makeMinimalSession({ createdAt: '2026-03-10T23:30:00-03:00' }));
      expect(s.classDate).toBe('2026-03-10');
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  it('keeps existing materiaId and classDate', () => {
    const s = normalizeSession(makeMinimalSession({ course: 'Física', materiaId: 'm_1', classDate: '2026-04-02' }));
    expect(s.materiaId).toBe('m_1');
    expect(s.classDate).toBe('2026-04-02');
    // An explicit "" (moved to Sin materia) is respected, not backfilled.
    expect(normalizeSession(makeMinimalSession({ course: 'Física', materiaId: '' })).materiaId).toBe('');
  });
});

describe('normalizeSession — item ids within one pack', () => {
  it('gives a repeated quiz question its own id, keeping the first one stable', () => {
    const question = { options: ['A', 'B'], correct: 0, explanation: '' };
    const normalized = normalizeSession(makeMinimalSession({
      quiz: [
        { question: '¿Qué es un AVL?', ...question },
        { question: '¿Qué es un AVL?', ...question, options: ['C', 'D'] },
        { question: '¿qué es un avl', ...question, options: ['E', 'F'] },
      ],
    }));
    const ids = normalized.quiz.map((q) => q.id);
    expect(ids[0]).toBe(itemId('quiz', '¿Qué es un AVL?'));
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe(`${ids[0]}_2`);
    expect(ids[2]).toBe(`${ids[0]}_3`);
    // Stable across reads.
    expect(normalizeSession(makeMinimalSession({ quiz: normalized.quiz })).quiz.map((q) => q.id)).toEqual(ids);
  });

  it('gives a card with a repeated question but another answer its own id', () => {
    const normalized = normalizeSession(makeMinimalSession({
      flashcards: [
        { question: 'AVL', answer: 'Árbol balanceado.' },
        { question: 'AVL', answer: 'Adelson-Velsky y Landis.' },
      ],
    }));
    const ids = normalized.flashcards.map((f) => f.id);
    expect(ids[0]).toBe(itemId('card', 'AVL'));
    expect(ids[1]).toBe(`${ids[0]}_2`);
  });
});
