import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { transcribeAudio, generateStudySession, evaluateExercise, sendStudeChat } from '@/lib/api';

// The client calls its own origin (empty BACKEND_URL); match any host.
const BACKEND_URL = '*';

const server = setupServer(
  http.post(`${BACKEND_URL}/api/transcribe-audio`, () => {
    return HttpResponse.json({
      text: 'Transcribed text from audio',
      language: 'es',
      duration: 300,
    });
  }),

  http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
    return HttpResponse.json({
      output: {
        summary: '## Test Summary\n\nMarkdown content here.',
        keyConcepts: [{ term: 'Concept', definition: 'Definition' }],
        flashcards: [{ question: 'Q?', answer: 'A', difficulty: 'medium' }],
        quiz: [{ question: 'Q', options: ['A', 'B'], correct: 0, explanation: 'Exp' }],
        mindMap: { id: 'root', label: 'Test', children: [] },
        actionItems: [],
        insights: [],
        detectedAssets: [],
      },
    });
  }),

  http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
    return HttpResponse.json({
      grade: 'correct',
      explanation: 'Well done!',
    });
  }),

  http.post(`${BACKEND_URL}/api/stude-chat`, () => {
    return HttpResponse.json({
      reply: 'AI response here',
    });
  })
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('api.ts', () => {
  describe('transcribeAudio', () => {
    it('should transcribe audio file successfully', async () => {
      const mockFile = new File(['audio data'], 'test.mp3', { type: 'audio/mp3' });
      const result = await transcribeAudio(mockFile);
      
      expect(result.text).toBe('Transcribed text from audio');
      expect(result.language).toBe('es');
      expect(result.duration).toBe(300);
    });

    it('should call onProgress during transcription for small files', async () => {
      const onProgress = vi.fn();
      const mockFile = new File(['small'], 'test.mp3', { type: 'audio/mp3' });
      
      await transcribeAudio(mockFile, undefined, onProgress);
      
      // Should have called at least the initial progress message
      expect(onProgress).toHaveBeenCalled();
      const messages = onProgress.mock.calls.map((c: string[]) => c[0]);
      expect(messages.some((m: string) => m.includes('Preparando'))).toBe(true);
    });

    it('should handle API errors gracefully', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/transcribe-audio`, () => {
          return HttpResponse.json({ error: 'Transcription failed' }, { status: 500 });
        })
      );

      const mockFile = new File(['data'], 'test.mp3', { type: 'audio/mp3' });
      await expect(transcribeAudio(mockFile, undefined, undefined, { retryDelays: [0, 0] })).rejects.toThrow();
    });

    it('retries a part the server failed on and keeps going', async () => {
      let calls = 0;
      server.use(
        http.post(`${BACKEND_URL}/api/transcribe-audio`, () => {
          calls += 1;
          if (calls === 1) return HttpResponse.json({ error: 'Gateway' }, { status: 502 });
          return HttpResponse.json({ text: 'hola', language: 'es', duration: 3, segments: [] });
        })
      );
      const progress: string[] = [];
      const mockFile = new File(['data'], 'test.mp3', { type: 'audio/mp3' });
      const result = await transcribeAudio(mockFile, 'es', (m) => progress.push(m), { retryDelays: [0, 0] });
      expect(result.text).toBe('hola');
      expect(calls).toBe(2);
      expect(progress.some((m) => m.includes('Reintentando'))).toBe(true);
    });

    it('should handle transcription error without error field in response', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/transcribe-audio`, () => {
          return new HttpResponse(null, { status: 503 });
        })
      );

      const mockFile = new File(['data'], 'test.mp3', { type: 'audio/mp3' });
      await expect(transcribeAudio(mockFile)).rejects.toThrow('Error desconocido del servidor');
    });

    it('should send the audio as multipart form data, not base64 JSON', async () => {
      let received: { file: unknown; language: unknown } | null = null;
      server.use(
        http.post(`${BACKEND_URL}/api/transcribe-audio`, async ({ request }) => {
          const form = await request.formData();
          received = { file: form.get('file'), language: form.get('language') };
          return HttpResponse.json({ text: 'ok', language: 'es', duration: 10 });
        })
      );

      const mockFile = new File(['audio bytes'], 'clase.mp3', { type: 'audio/mp3' });
      await transcribeAudio(mockFile, 'es');

      expect(received).not.toBeNull();
      expect(received!.file).toBeInstanceOf(Blob);
      expect(received!.language).toBe('es');
    });

    it('should reject files over the absolute size limit before uploading', async () => {
      const hugeFile = new File(['x'], 'huge.mp3', { type: 'audio/mp3' });
      Object.defineProperty(hugeFile, 'size', { value: 201 * 1024 * 1024 });

      await expect(transcribeAudio(hugeFile)).rejects.toThrow('200 MB');
    });
  });

  describe('generateStudySession', () => {
    it('should generate study session from transcript', async () => {
      const result = await generateStudySession({
        transcript: 'Test transcript content',
        language: 'es',
      });

      expect(result.summary).toContain('Test Summary');
      expect(result.keyConcepts).toHaveLength(1);
      expect(result.flashcards).toHaveLength(1);
      expect(result.quiz).toHaveLength(1);
    });

    it('should handle array summary format (backward compat)', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return HttpResponse.json({
            output: { summary: ['Para 1', 'Para 2'], keyConcepts: [], flashcards: [], quiz: [] },
          });
        })
      );

      const result = await generateStudySession({ transcript: 'Test' });
      expect(typeof result.summary).toBe('string');
      expect(result.summary).toContain('Para 1');
    });

    it('should handle missing fields gracefully', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return HttpResponse.json({ output: {} });
        })
      );

      const result = await generateStudySession({ transcript: 'Test' });
      expect(result.summary).toBe('');
      expect(result.keyConcepts).toEqual([]);
    });

    it('should handle API error with error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return HttpResponse.json({ error: 'AI service unavailable' }, { status: 503 });
        })
      );

      await expect(generateStudySession({ transcript: 'Test' })).rejects.toThrow('AI service unavailable');
    });

    it('should handle API error without error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return new HttpResponse(null, { status: 500 });
        })
      );

      await expect(generateStudySession({ transcript: 'Test' })).rejects.toThrow();
    });

    it('should handle string output (unparseable response)', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return HttpResponse.json({ output: 'This is a string instead of object' });
        })
      );

      await expect(generateStudySession({ transcript: 'Test' })).rejects.toThrow('unparseable response');
    });

    it('should handle missing output field (undefined)', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return HttpResponse.json({});
        })
      );

      await expect(generateStudySession({ transcript: 'Test' })).rejects.toThrow('unparseable response');
    });

    it('should handle non-JSON response from server', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/generate-study-session`, () => {
          return new HttpResponse('<html>Error</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
        })
      );

      await expect(generateStudySession({ transcript: 'Test' })).rejects.toThrow('Invalid response from server');
    });
  });

  describe('evaluateExercise', () => {
    it('should evaluate student answer', async () => {
      const result = await evaluateExercise({
        exercise: 'What is 2+2?',
        studentAnswer: '4',
      });

      expect(result.grade).toBe('correct');
      expect(result.explanation).toBe('Well done!');
    });

    it('should include timestamp', async () => {
      const result = await evaluateExercise({
        exercise: 'Test',
        studentAnswer: 'Answer',
      });

      expect(result.receivedAt).toBeDefined();
      const timestamp = new Date(result.receivedAt).getTime();
      expect(timestamp).toBeGreaterThan(Date.now() - 1000);
    });

    it('should handle evaluation error with error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return HttpResponse.json({ error: 'Evaluation service down' }, { status: 500 });
        })
      );

      await expect(evaluateExercise({ exercise: 'Test', studentAnswer: 'Answer' }))
        .rejects.toThrow('Evaluation service down');
    });

    it('should handle evaluation error without error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return new HttpResponse(null, { status: 503 });
        })
      );

      await expect(evaluateExercise({ exercise: 'Test', studentAnswer: 'Answer' }))
        .rejects.toThrow();
    });

    it('should use default grade "partial" when missing', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return HttpResponse.json({ explanation: 'Some feedback' });
        })
      );

      const result = await evaluateExercise({ exercise: 'Test', studentAnswer: 'Answer' });
      expect(result.grade).toBe('partial');
      expect(result.explanation).toBe('Some feedback');
    });

    it('should use default explanation when missing', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return HttpResponse.json({ grade: 'correct' });
        })
      );

      const result = await evaluateExercise({ exercise: 'Test', studentAnswer: 'Answer' });
      expect(result.grade).toBe('correct');
      expect(result.explanation).toBe('Sin explicación disponible.');
    });

    it('should include receivedAt timestamp in response', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return HttpResponse.json({ grade: 'incorrect', explanation: 'Wrong' });
        })
      );

      const result = await evaluateExercise({ exercise: 'Test', studentAnswer: 'Wrong' });
      expect(result.receivedAt).toBeDefined();
      expect(typeof result.receivedAt).toBe('string');
    });

    it('should handle non-JSON response', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/evaluate-exercise`, () => {
          return new HttpResponse('Not JSON', { status: 200, headers: { 'Content-Type': 'text/plain' } });
        })
      );

      await expect(evaluateExercise({ exercise: 'Test', studentAnswer: 'Answer' })).rejects.toThrow(
        'Invalid response from server'
      );
    });
  });

  describe('sendStudeChat', () => {
    it('should send chat message and receive reply', async () => {
      const result = await sendStudeChat({
        message: 'Hello AI',
      });

      expect(result).toBe('AI response here');
    });

    it('should include session context', async () => {
      const result = await sendStudeChat({
        message: 'Explain this',
        sessionContext: {
          title: 'Test Session',
          course: 'Math',
          summary: 'Summary here',
        },
      });

      expect(result).toBeTruthy();
    });

    it('should handle chat history', async () => {
      const result = await sendStudeChat({
        message: 'Follow up',
        chatHistory: [
          { role: 'user', content: 'First message' },
          { role: 'assistant', content: 'First reply' },
        ],
      });

      expect(result).toBeTruthy();
    });

    it('should handle chat error with error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/stude-chat`, () => {
          return HttpResponse.json({ error: 'Chat service unavailable' }, { status: 503 });
        })
      );

      await expect(sendStudeChat({ message: 'Test' }))
        .rejects.toThrow('Chat service unavailable');
    });

    it('should handle chat error without error field', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/stude-chat`, () => {
          return new HttpResponse(null, { status: 500 });
        })
      );

      await expect(sendStudeChat({ message: 'Test' }))
        .rejects.toThrow();
    });

    it('should provide default reply if missing', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/stude-chat`, () => {
          return HttpResponse.json({});
        })
      );

      const result = await sendStudeChat({ message: 'Test' });
      expect(result).toBe('No pude generar una respuesta.');
    });

    it('should handle non-JSON response from server', async () => {
      server.use(
        http.post(`${BACKEND_URL}/api/stude-chat`, () => {
          return new HttpResponse('Not JSON', { status: 200, headers: { 'Content-Type': 'text/plain' } });
        })
      );

      await expect(sendStudeChat({ message: 'Test' })).rejects.toThrow(
        'Invalid response from server'
      );
    });
  });
});

