import type { Game } from '../types';

const HEADER = /^Connections\s*\n\s*Puzzle #([\d,]+)/;

const SQUARES: Record<string, string> = {
    '🟨': 'Y',
    '🟩': 'G',
    '🟦': 'B',
    '🟪': 'P',
};

const GROUPS = 4;
const MAX_MISTAKES = 4;

export const connections: Game = {
    id: 'connections',
    better: 'lower', // score is the number of mistakes

    matches: (text) => HEADER.test(text.trim()),

    parse: (text) => {
        const trimmed = text.trim();
        const header = HEADER.exec(trimmed);
        if (!header) throw new Error('Not a Connections header');

        // everything after the two header lines is the grid
        const rows = trimmed
            .slice(header[0].length)
            .split('\n')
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

        const solvedGroups = new Set<string>();
        let mistakes = 0;

        for (const row of rows) {
            if (row.length !== GROUPS) throw new Error('A row is not 4 squares');

            // the game ends once you solve everything or run out of mistakes
            if (solvedGroups.size === GROUPS || mistakes === MAX_MISTAKES) {
                throw new Error('There are rows after the game ended');
            }
            // a solved group leaves the board, so its colour cannot come back
            if (Array.from(row).some((c) => solvedGroups.has(c))) {
                throw new Error('A solved colour appears again');
            }

            if (new Set(row).size === 1) solvedGroups.add(row[0]);
            else mistakes++;
        }

        const solved = solvedGroups.size === GROUPS;
        if (!solved && mistakes !== MAX_MISTAKES) throw new Error('The grid is unfinished');

        return {
            game: 'connections',
            puzzle: Number(header[1].replace(/,/g, '')),
            score: mistakes,
            solved,
            grid: rows.join('/'),
            raw: text,
        };
    },
};
