import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
	createAITextGenerator,
	generateAIText,
	getAIModelConfiguration,
	normalizeAIError,
	type AITextProvider
} from './text-generation';
import { normalizeOpenAIError, OpenAITextProvider } from './providers/openai-text-provider';

describe('AI:s textgenereringslager', () => {
	it('väljer centralt konfigurerad modell och timeout för ett känt syfte', async () => {
		const provider: AITextProvider = { generate: vi.fn().mockResolvedValue('Ett lugnt svar.') };
		const generate = createAITextGenerator(provider);

		const result = await generate({
			purpose: 'support-chat',
			messages: [{ role: 'user', content: 'Hej' }],
			temperature: 0.75
		});

		expect(result).toMatchObject({
			text: 'Ett lugnt svar.',
			model: getAIModelConfiguration('support-chat').model
		});
		expect(provider.generate).toHaveBeenCalledWith(
			expect.objectContaining({ purpose: 'support-chat', timeoutMs: 25_000, maxOutputTokens: 500 })
		);
	});

	it('kan använda en injicerad provider utan att ändra produktens generationsservice', async () => {
		const provider: AITextProvider = { generate: vi.fn().mockResolvedValue('Inspelat svar.') };

		const result = await generateAIText(
			{
				purpose: 'support-chat',
				messages: [{ role: 'user', content: 'Hej' }]
			},
			provider
		);

		expect(result.text).toBe('Inspelat svar.');
		expect(provider.generate).toHaveBeenCalledWith(
			expect.objectContaining({ purpose: 'support-chat', timeoutMs: 25_000 })
		);
	});

	it('avvisar okända AI-syften i stället för att välja en godtycklig modell', () => {
		expect(() => getAIModelConfiguration('okänt-syfte')).toThrow('Okänt AI-syfte');
	});

	it('översätter det generiska kontraktet till OpenAI-adaptern med central timeout', async () => {
		const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: 'Adapter-svar' } }] });
		const provider = new OpenAITextProvider({ chat: { completions: { create } } } as never);

		// Alla textsyften använder det moderna max_completion_tokens-fältet så att
		// samma produktkod fungerar även när OPENAI_CHAT_MODEL pekar på GPT-5-serien.
		const text = await provider.generate({
			...getAIModelConfiguration('diary-narrative'),
			purpose: 'diary-narrative',
			systemInstructions: ['Säkerhet först.'],
			messages: [{ role: 'user', content: 'Underlag' }],
			temperature: 0.7
		});

		expect(text).toBe('Adapter-svar');
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				model: getAIModelConfiguration('diary-narrative').model,
				max_completion_tokens: 900
			}),
			{ timeout: 20_000 }
		);
	});

	it('stänger av SDK-omtag för en samtyckeskontrollerad begäran', async () => {
		const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: 'Svar' } }] });
		const provider = new OpenAITextProvider({ chat: { completions: { create } } } as never);

		await provider.generate({
			...getAIModelConfiguration('support-chat'),
			purpose: 'support-chat',
			messages: [{ role: 'user', content: 'Syntetiskt underlag' }],
			maxRetries: 0
		});

		expect(create).toHaveBeenCalledWith(
			expect.not.objectContaining({ maxRetries: expect.anything() }),
			expect.objectContaining({ maxRetries: 0 })
		);
	});

	it('normaliserar timeout och providerfel utan att bära vidare rått felinnehåll', () => {
		expect(normalizeOpenAIError(Object.assign(new Error('intern detalj'), { name: 'APIConnectionTimeoutError' }))).toMatchObject({ code: 'timeout' });
		expect(normalizeAIError(new Error('intern detalj'))).toMatchObject({ code: 'provider' });
	});

	it('håller produktkärnan fri från OpenAI-SDK och OpenAI-konfiguration', () => {
		const source = readFileSync(new URL('./text-generation.ts', import.meta.url), 'utf8');

		expect(source).not.toMatch(/from\s+['"]openai['"]/);
		expect(source).not.toMatch(/OPENAI_/);
		expect(source).not.toMatch(/\bOpenAI\b/);
	});
});
