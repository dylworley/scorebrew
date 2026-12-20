import type { Game, ParsedScore } from '../types';
import { wordle } from './wordle';
import { krillion } from './krillion';
import { connections } from './connections';

export const games: Game[] = [wordle, krillion, connections];

export function parseMessage(text: string): ParsedScore {
    const game = games.find((g) => g.matches(text));
    if (!game) throw new Error('Unrecognised game');
    return game.parse(text);
}