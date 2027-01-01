// Blocks reviews that contain swear words.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

const ALLOWED = ['dickson', 'dickens', 'dickinson', 'cummings', 'pussycat', 'pussy cat'];

function buildMatcher(dataset) {
  const { blacklistedTerms, whitelistedTerms = [] } = dataset.build();
  return new RegExpMatcher({
    ...englishRecommendedTransformers, // also catches sh1t, $hit, fuuuck
    blacklistedTerms,
    whitelistedTerms: [...whitelistedTerms, ...ALLOWED],
  });
}

const textMatcher = buildMatcher(englishDataset);
// "Dick" is a real first name, so it is only blocked in the review itself.
const nameMatcher = buildMatcher(
  englishDataset.removePhrasesIf((phrase) => phrase.metadata?.originalWord === 'dick'),
);

// Words the English list misses. Add more here, separated by |
const EXTRA_WORDS = /\b(?:wtf|stfu|knn|knnb|ccb|chee ?bye|chi ?bai|ci ?bai|lan ?jiao|kan ?ni ?na|puki ?mak|puki)\b/i;
const EXTRA_CHINESE = /操你|肏|傻逼|傻屄|他妈的|你妈的|草泥马|屌你|仆街|撲街|干你娘|幹你娘/;

// Turns "f u c k" and "f.u.c.k" back into one word.
const joinSpacedLetters = (s) =>
  s.replace(/\b(?:[a-z][\s.\-_*]+){2,}[a-z]\b/gi, (run) => run.replace(/[^a-z]/gi, ''));

function hasSwearing(value, matcher) {
  return [value, joinSpacedLetters(value)].some(
    (s) => matcher.hasMatch(s) || EXTRA_WORDS.test(s) || EXTRA_CHINESE.test(s),
  );
}

export const containsSwearing = ({ name, event, text }) =>
  hasSwearing(text, textMatcher) || hasSwearing(name, nameMatcher) || hasSwearing(event, nameMatcher);
