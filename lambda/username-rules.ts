import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from 'obscenity';

export const VALID_USERNAME = /^[A-Za-z0-9_]{3,20}$/;

const profanity = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

export function isOffensive(name: string) {
    const words = name.replace(/_/g, ' ');
    // joins spelled-out letters (f_u_c_k) without joining whole words (push_it)
    const joined = words.replace(/\b(\w) (?=\w\b)/g, '$1');
    return [name, words, joined].some((version) => profanity.hasMatch(version));
}
