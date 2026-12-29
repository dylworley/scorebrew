import { describe, expect, it } from 'vitest';
import { parseMessage } from '../../../lambda/parser/games/index';

const SOLVED = ['🟨🟨🟨🟨', '🟩🟩🟩🟩', '🟦🟦🟦🟦', '🟪🟪🟪🟪'];
const MISTAKE = '🟨🟩🟦🟪';
const message = (rows: string[]) => `Connections\nPuzzle #1,284\n${rows.join('\n')}`;

describe('connections', () => {
    it('parses a perfect game', () => {
        expect(parseMessage(message(SOLVED))).toMatchObject({ game: 'connections', puzzle: 1284, score: 0, solved: true, grid: 'YYYY/GGGG/BBBB/PPPP' });
    });

    it('counts mistakes as the score', () => {
        expect(parseMessage(message([MISTAKE, ...SOLVED]))).toMatchObject({ score: 1, solved: true });
    });

    it('parses a failed game', () => {
        expect(parseMessage(message(Array(4).fill(MISTAKE)))).toMatchObject({ score: 4, solved: false });
    });

    it('rejects an unfinished grid', () => {
        expect(() => parseMessage(message(SOLVED.slice(0, 2)))).toThrow('unfinished');
    });

    it('rejects a solved colour appearing again', () => {
        expect(() => parseMessage(message([SOLVED[0], SOLVED[0]]))).toThrow('appears again');
    });

    it('rejects rows after the game has ended', () => {
        expect(() => parseMessage(message([...Array(4).fill(MISTAKE), SOLVED[0]]))).toThrow('after the game ended');
    });

    it('rejects a row that is not four squares', () => {
        expect(() => parseMessage(message(['🟨🟨🟨']))).toThrow('not 4 squares');
    });
});
