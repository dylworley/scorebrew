import type { Game, ParsedScore } from '../types';
import { wordle } from './wordle';
import { krillion } from './krillion';
import { connections } from './connections';

export const games: Game[] = [wordle, krillion, connections];

// a real score message is far shorter than this
const MAX_LENGTH = 1000;
const MAX_PUZZLE = 1_000_000;

const findGame = (text: string) => games.find((g) => g.matches(text));

// Is this a score at all? Length is checked first, so huge messages never reach a pattern
export const isGameMessage = (text: unknown): text is string =>
    typeof text === 'string' && text.length <= MAX_LENGTH && findGame(text) !== undefined;

export function parseMessage(text: string): ParsedScore {
    const game = isGameMessage(text) ? findGame(text) : undefined;
    if (!game) throw new Error('Unrecognised game');

    const result = game.parse(text);
    if (!Number.isInteger(result.puzzle) || result.puzzle < 1 || result.puzzle > MAX_PUZZLE) {
        throw new Error('Puzzle number out of range');
    }
    return result;
}