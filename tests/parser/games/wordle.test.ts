import { describe, expect, it } from 'vitest';
import { parseMessage } from '../../../lambda/parser/games/index';

const MISS = '⬛⬛⬛⬛⬛';
const WIN = '🟩🟩🟩🟩🟩';

describe('wordle', () => {
    it('parses a solved game', () => {
        const result = parseMessage(`Wordle 2,006 2/6\n\n⬛🟨⬛⬛⬛\n${WIN}`);

        expect(result).toMatchObject({ game: 'wordle', puzzle: 2006, score: 2, solved: true, hardMode: false, grid: 'BYBBB/GGGGG' });
    });

    it('scores a failed game as 7', () => {
        const rows = Array(6).fill(MISS).join('\n');

        expect(parseMessage(`Wordle 2,006 X/6\n\n${rows}`)).toMatchObject({ score: 7, solved: false });
    });

    it('flags hard mode', () => {
        expect(parseMessage(`Wordle 2,006 2/6*\n\n${MISS}\n${WIN}`)).toMatchObject({ hardMode: true });
    });

    it('reads colourblind squares the same as normal ones', () => {
        expect(parseMessage(`Wordle 2,006 2/6\n\n⬜🟦⬜⬜⬜\n🟧🟧🟧🟧🟧`)).toMatchObject({ grid: 'BYBBB/GGGGG' });
    });

    it('rejects a score that does not match the grid', () => {
        expect(() => parseMessage(`Wordle 2,006 4/6\n\n${WIN}`)).toThrow('Row count does not match score');
    });

    it('rejects a solved game whose last row is not all green', () => {
        expect(() => parseMessage(`Wordle 2,006 1/6\n\n${MISS}`)).toThrow('last row not all green');
    });

    it('rejects an ordinary chat message', () => {
        expect(() => parseMessage('Merry Christmas')).toThrow('Unrecognised game');
    });
});
