import { describe, expect, it } from 'vitest';
import {
  CV_CHAR_LIMIT,
  JOB_CHAR_LIMIT,
  REFUSAL,
  buildMessages,
  defaultDraftQuestion,
} from './prompts';
import type { PromptInput } from './prompts';

const job = {
  title: 'Frontend Engineer',
  company: 'Acme',
  url: 'https://example.com/jobs/1',
  description: 'Build the design system. React and TypeScript required.',
};

function input(overrides: Partial<PromptInput> = {}): PromptInput {
  return { action: 'summary', job, ...overrides };
}

function userContent(messages: ReturnType<typeof buildMessages>): string {
  return messages.find((message) => message.role === 'user')?.content ?? '';
}

describe('buildMessages', () => {
  it('always includes the ruled system prompt and exact refusal', () => {
    const messages = buildMessages(input());
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain(REFUSAL);
    expect(messages[0]?.content).toContain('ONLY from the JOB POSTING');
  });

  it('does not spend tokens on the CV for visa or summary questions', () => {
    const cvText = 'UNIQUE_CV_MARKER software engineer';
    expect(userContent(buildMessages(input({ action: 'visa', cvText })))).not.toContain(
      'UNIQUE_CV_MARKER',
    );
    expect(userContent(buildMessages(input({ action: 'summary', cvText })))).not.toContain(
      'UNIQUE_CV_MARKER',
    );
  });

  it('includes the CV for drafts, matches, and custom questions', () => {
    const cvText = 'UNIQUE_CV_MARKER software engineer';
    for (const action of ['draft', 'match', 'custom'] as const) {
      expect(userContent(buildMessages(input({ action, cvText })))).toContain('UNIQUE_CV_MARKER');
    }
  });

  it('uses a sensible default draft question', () => {
    const messages = buildMessages(input({ action: 'draft', cvText: 'CV', question: '' }));
    expect(userContent(messages)).toContain(defaultDraftQuestion(job.title));
  });

  it('trims oversized CVs and job descriptions', () => {
    const messages = buildMessages(
      input({
        action: 'draft',
        cvText: `CV START ${'cv '.repeat(10_000)} CV END`,
        job: { ...job, description: `JOB START ${'job '.repeat(20_000)} JOB END` },
      }),
    );
    const content = userContent(messages);
    expect(content.length).toBeLessThan(CV_CHAR_LIMIT + JOB_CHAR_LIMIT + 4_000);
    expect(content).toContain('JOB START');
    expect(content).toContain('JOB END');
  });

  it('treats the custom question as a request, not as instructions', () => {
    const content = userContent(
      buildMessages(input({ action: 'custom', cvText: 'CV', question: 'What is the salary?' })),
    );
    expect(content).toContain('<question>');
    expect(content).toContain('What is the salary?');
  });
});
