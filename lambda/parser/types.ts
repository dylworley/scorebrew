export type ParsedScore = {
    game: string; //wordle, krillion etc
    puzzle: number; //195
    score: number; // number of guesses for wordle, score for krillion
    solved?: boolean; //wordle only
    hardMode?: boolean; //wordle only
    grid?: string; //this will be the wordle grid or krillion string of emojis
    raw: string; //original message text
}

export type Game = {
    id: string;
    better: 'lower' | 'higher'; //which score is better
    matches: (text: string) => boolean; //is this message from this game?
    parse: (text: string) => ParsedScore; // throws if can't parse
}