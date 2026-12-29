import { describe, expect, it } from 'vitest';
import { parseMessage } from '../../../lambda/parser/games/index';

// 10 + 30 + 60 + 85 + 100 + 0 + 30 = 315
const ANSWERS = '🫧🐟🦑🏮🌟⬛🐟';
const message = (score: number, answers: string) => `Krillion #154 🦐\n${score}\n${answers}`;

describe('krillion', () => {
    it('parses a valid game', () => {
        expect(parseMessage(message(315, ANSWERS))).toMatchObject({ game: 'krillion', puzzle: 154, score: 315, grid: ANSWERS });
    });

    it('accepts the lowest and highest scores', () => {
        expect(parseMessage(message(0, '⬛'.repeat(7)))).toMatchObject({ score: 0 });
        expect(parseMessage(message(700, '🌟'.repeat(7)))).toMatchObject({ score: 700 });
    });

    it('rejects a score that does not match the emoji', () => {
        expect(() => parseMessage(message(700, ANSWERS))).toThrow('does not match');
    });

    it('rejects the wrong number of answers', () => {
        expect(() => parseMessage(message(10, '🫧'))).toThrow('Expected 7 answers');
    });

    it('rejects an unknown emoji', () => {
        expect(() => parseMessage(message(0, '⭐'.repeat(7)))).toThrow('Unknown emoji');
    });

    it('rejects a missing score line', () => {
        expect(() => parseMessage(`Krillion #154\n${ANSWERS}`)).toThrow('No score');
    });
});
