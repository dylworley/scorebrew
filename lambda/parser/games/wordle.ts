import type { Game } from '../types';

const HEADER = /^Wordle\s+([\d,]+)\s+([1-6X])\/6(\*)?/;

//wordle has colourblind mode so they need normalising
const SQUARES: Record<string, string> = {
  '🟩': 'G', '🟧': 'G',
  '🟨': 'Y', '🟦': 'Y',
  '⬛': 'B', '⬜': 'B',
};

export const wordle: Game = {
    id: 'wordle',
    better: 'lower',

    matches: (text) => HEADER.test(text.trim()),

    parse: (text) => {
        const [headerLine, ...rest] = text.trim().split('\n');
        const header = HEADER.exec(headerLine);
        if (!header) throw new Error('Not a Wordle header');

        const puzzle = Number(header[1].replace(/,/g, ''));
        const solved = header[2] !== 'X';
        const score = solved ? Number(header[2]) : 7;

        const rows = rest
            .map((line) => line.replace(/️/g, '').trim())
            .filter(Boolean)
            .map((line) =>
                Array.from(line)
                    .map((ch) => {
                        const letter = SQUARES[ch];
                        if (!letter) throw new Error(`Unknown square: ${ch}`);
                        return letter;
                    })
                    .join('')
            );

        // sanity checks: the grid must agree with the score
        if (rows.some((r) => r.length !== 5)) throw new Error('A row is not 5 squares');
        if (rows.length !== (solved ? score : 6)) throw new Error('Row count does not match score');
        if (solved && rows[rows.length - 1] !== 'GGGGG') throw new Error('Solved, but last row not all green');

        return {
            game: 'wordle',
            puzzle,
            score,
            solved,
            hardMode: header[3] === '*',
            grid: rows.join('/'),
            raw: text,
        };
    },
};
