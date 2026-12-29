import { describe, expect, it } from 'vitest';
import { isGameMessage, parseMessage } from '../../../lambda/parser/games/index';

const WIN = '🟩🟩🟩🟩🟩';

describe('hostile messages', () => {
    it.each([
        "'; DROP TABLE scores; --",
        '<script>alert(1)</script>',
        '{"player": {"$ne": null}}',
        '${process.env.TABLE_NAME}',
        '__proto__',
    ])('does not treat %s as a score', (text) => {
        expect(isGameMessage(text)).toBe(false);
    });

    it.each([undefined, null, 42, { text: 'Wordle 1 1/6' }])('does not accept %s as text', (value) => {
        expect(isGameMessage(value)).toBe(false);
    });

    it('rejects code where the squares should be', () => {
        expect(() => parseMessage('Wordle 2,006 1/6\n\n<script>')).toThrow('Unknown square');
        expect(() => parseMessage('Connections\nPuzzle #1\nconstructor')).toThrow('Unknown square');
        expect(() => parseMessage('Krillion #1\n0\n<img src=x>')).toThrow();
    });

    it.each(['0', ',', '1000001', '9'.repeat(400)])('rejects puzzle number %s', (puzzle) => {
        expect(() => parseMessage(`Wordle ${puzzle} 1/6\n\n${WIN}`)).toThrow('out of range');
    });

    // patterns can be made to run for a very long time by a crafted message
    it('turns away oversized messages quickly', () => {
        const start = performance.now();
        expect(isGameMessage(`Connections${'\n'.repeat(100_000)}x`)).toBe(false);
        expect(performance.now() - start).toBeLessThan(100);
    });
});
