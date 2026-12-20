import type { Game } from '../types';

const HEADER = /^Krillion\s+#(\d+)/i;

// every answer is worth points depending on its tier
const POINTS: Record<string, number> = {
    '🫧': 10,  // plankton
    '🐟': 30,  // schooler
    '🦑': 60,  // rare
    '🏮': 85,  // deep cut
    '🌟': 100, // krillion
    '⬛': 0,   // no answer
};

const ANSWERS_PER_GAME = 7;

// splits text into what a person sees as one character each
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

export const krillion: Game = {
    id: 'krillion',
    better: 'higher',

    matches: (text) => HEADER.test(text.trim()),

    parse: (text) => {
        const [headerLine, scoreLine, ...rest] = text.trim().split('\n').map((l) => l.trim());

        const header = HEADER.exec(headerLine);
        if (!header) throw new Error('Not a Krillion header');

        if (!/^\d+$/.test(scoreLine ?? '')) throw new Error('No score on the second line');
        const puzzle = Number(header[1]);
        const score = Number(scoreLine);

        // the emoji row: strip invisible characters, then split into emoji
        const row = rest.join('').replace(/️/g, '').replace(/\s/g, '');
        const answers = Array.from(segmenter.segment(row), (s) => s.segment);

        if (answers.length !== ANSWERS_PER_GAME) throw new Error(`Expected ${ANSWERS_PER_GAME} answers, got ${answers.length}`);

        let total = 0;
        for (const emoji of answers) {
            const points = POINTS[emoji];
            if (points === undefined) throw new Error(`Unknown emoji: ${emoji}`);
            total += points;
        }

        // sanity check: the emoji must add up to the score
        if (total !== score) throw new Error(`Score ${score} does not match emoji total ${total}`);

        return {
            game: 'krillion',
            puzzle,
            score,
            grid: answers.join(''),
            raw: text,
        };
    },
};
