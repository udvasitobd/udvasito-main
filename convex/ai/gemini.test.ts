import { beforeEach, describe, expect, it, vi } from 'vitest';

import { generateJson } from './gemini';
import { intakePayload } from './prompts';

const generateContent = vi.fn();

vi.mock('@google/genai', () => {
  class ApiError extends Error {
    status: number;
    constructor(options: { message: string; status: number }) {
      super(options.message);
      this.status = options.status;
    }
  }
  class GoogleGenAI {
    models = { generateContent };
  }
  return { ApiError, GoogleGenAI };
});

const payload = intakePayload('B+ lagbe', '2026-12-03');

const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

beforeEach(() => {
  generateContent.mockReset();
  warn.mockClear();
});

describe('generateJson', () => {
  it('sends the payload with one attempt and a local stop timer, but no server deadline', async () => {
    generateContent.mockResolvedValue({ text: '{"bloodGroup":"B+"}' });
    await expect(generateJson('key', 'gemini-3.5-flash-lite', payload, 8000)).resolves.toEqual({
      ok: true,
      text: '{"bloodGroup":"B+"}',
    });
    const request = generateContent.mock.calls[0]![0];
    expect(request.model).toBe('gemini-3.5-flash-lite');
    expect(request.contents).toEqual(payload.contents);
    expect(request.config.systemInstruction).toBe(payload.systemInstruction);
    expect(request.config.responseJsonSchema).toBe(payload.config.responseJsonSchema);
    expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
    expect(request.config.httpOptions.retryOptions).toEqual({ attempts: 1 });
    // Gemini answers 400 to a deadline under 10 s, so a timeout here would make every call fail.
    expect(request.config.httpOptions).not.toHaveProperty('timeout');
  });

  it('an empty reply is "unavailable"', async () => {
    generateContent.mockResolvedValue({ text: '' });
    await expect(generateJson('key', 'm', payload, 8000)).resolves.toEqual({ ok: false, kind: 'unavailable' });
    expect(warn).toHaveBeenCalledWith('[ai] Gemini sent an empty reply');
  });

  it('429 is "quota"; any other API error is "unavailable"', async () => {
    const { ApiError } = await import('@google/genai');
    generateContent.mockRejectedValueOnce(new ApiError({ message: 'quota', status: 429 }));
    await expect(generateJson('key', 'm', payload, 8000)).resolves.toEqual({ ok: false, kind: 'quota' });
    generateContent.mockRejectedValueOnce(new ApiError({ message: 'bad', status: 400 }));
    await expect(generateJson('key', 'm', payload, 8000)).resolves.toEqual({ ok: false, kind: 'unavailable' });
  });

  it('logs only the status number or error type of a failure — never its message', async () => {
    const { ApiError } = await import('@google/genai');
    generateContent.mockRejectedValueOnce(new ApiError({ message: 'API key not valid B+ lagbe', status: 400 }));
    await generateJson('key', 'm', payload, 8000);
    generateContent.mockRejectedValueOnce(new TypeError('fetch failed B+ lagbe'));
    await generateJson('key', 'm', payload, 8000);
    expect(warn.mock.calls).toEqual([['[ai] Gemini call failed: HTTP 400'], ['[ai] Gemini call failed: TypeError']]);
  });

  it('a reply slower than the limit is "timeout"', async () => {
    generateContent.mockImplementation(
      ({ config }: { config: { abortSignal: AbortSignal } }) =>
        new Promise((_, reject) => config.abortSignal.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    await expect(generateJson('key', 'm', payload, 20)).resolves.toEqual({ ok: false, kind: 'timeout' });
    expect(warn).not.toHaveBeenCalled();
  });
});
