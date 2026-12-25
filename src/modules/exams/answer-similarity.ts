import { KEY_FIELD, keyFor, LETTERS, orderFor, sectionResponses, type Booklet, type ExamSection } from "./domain";

const MIN_REFERENCE = 5;
const MAX_PAIRS = 250_000;
const MAX_QUESTION_COMPARISONS = 50_000_000;
export const SIMILARITY_PAGE_SIZE = 20;

type Result = { id: string; booklet: string; answers: string };
type Distribution = { total: number; counts: number[] };
type QuestionDistribution = Distribution[];
type Form = {
  group: QuestionDistribution[];
  order: number[];
  numbers: number[];
  optionCounts: number[];
};
type PreparedSection = {
  form: Form;
  answers: Int8Array;
  wrong: Uint8Array;
  band: number;
};
type PreparedResult = { id: string; sections: (PreparedSection | undefined)[] };
type Frequency = { count: number; total: number };
type Match = {
  section: string;
  firstQuestion: number;
  secondQuestion: number;
  option: string;
  reference: { first: Frequency; second: Frequency; sameGroup: boolean } | null;
};
type Pair = {
  answered: number;
  bothWrong: number;
  matchingWrong: number;
  referenceQuestions: number;
  referenceMatches: number;
  expected: number;
};

type SimilarityInput = {
  sections: ExamSection[];
  booklets: readonly Booklet[];
  choiceCount: number;
  results: Result[];
  /** Havuzdan gelen gerçek şık sayısı. Havuz bağlantısı olmayan soruda sınavın şık sayısı kullanılır. */
  questionOptions?: ReadonlyMap<string, number>;
  scope?: ReadonlySet<string>;
  studentResultId?: string;
  page?: number;
};

function comparableOrder(section: ExamSection, booklet: string) {
  const order = orderFor(section, booklet);
  if (!order || new Set(order).size !== section.count) return undefined;
  const key = keyFor(section, booklet);
  const keyAt = (value: string, index: number) => (value[index] ?? "").trim().toUpperCase();
  return order.every((index, position) => Number.isInteger(index) && index >= 0 && index < section.count &&
    keyAt(key, position) === keyAt(section.keyA, index)) ? order : undefined;
}

function prepareSection(input: SimilarityInput, section: ExamSection, offset: number, scopedBooklets: Set<string>) {
  const makeGroup = () => Array.from({ length: section.count }, () =>
    Array.from({ length: 3 }, () => ({ total: 0, counts: Array<number>(input.choiceCount).fill(0) })),
  );
  const shared = makeGroup();
  const forms = new Map<string, Form>();
  const unmapped: string[] = [];
  const identity = Array.from({ length: section.count }, (_, position) => position);
  const linked = section.items?.some(Boolean);
  for (const booklet of input.booklets) {
    const mapping = comparableOrder(section, booklet);
    if (!mapping && scopedBooklets.has(booklet)) unmapped.push(booklet);
    if (!mapping && booklet !== "A" && (linked || !section[KEY_FIELD[booklet]])) continue;
    const order = mapping ?? identity;
    const optionCounts = Array.from({ length: section.count }, (_, position) => {
      const itemId = mapping && section.items?.[mapping[position]];
      // Havuz bağlantılı ama türü artık bulunamayan eski soruyu karşılaştırmaya katma.
      return itemId ? (input.questionOptions?.get(itemId) ?? 0) : input.choiceCount;
    });
    forms.set(booklet, {
      group: mapping ? shared : makeGroup(),
      order,
      numbers: order.reduce<number[]>((numbers, canonical, position) => {
        numbers[canonical] = offset + position + 1;
        return numbers;
      }, []),
      optionCounts,
    });
  }

  const prepared = input.results.map((result): PreparedSection | undefined => {
    const form = forms.get(result.booklet);
    if (!form) return undefined;
    const answers = new Int8Array(section.count).fill(-1);
    const wrong = new Uint8Array(section.count);
    const responses = sectionResponses(section, result.booklet, result.answers, offset);
    let eligible = 0;
    let correct = 0;

    for (const [position, response] of responses.entries()) {
      const optionCount = form.optionCounts[position];
      const key = response.expected ? LETTERS.indexOf(response.expected) : -1;
      if (optionCount < 3 || key < 0 || key >= optionCount) continue;
      eligible++;
      const answer = LETTERS.indexOf(response.answer);
      if (answer < 0 || answer >= optionCount) continue;
      const index = form.order[position];
      answers[index] = answer;
      if (answer === key) correct++;
      else wrong[index] = 1;
    }

    // Yanlış cevap verilen soru çıkarıldıktan sonra bölümdeki doğru oranı.
    // Boşlar başarı hesabında doğru sayılmaz, benzerlik hesabına ise hiç girmez.
    const band = eligible > 1 ? Math.min(2, Math.floor(3 * correct / (eligible - 1))) : 0;
    for (let index = 0; index < wrong.length; index++) {
      if (!wrong[index]) continue;
      const distribution = form.group[index][band];
      distribution.total++;
      distribution.counts[answers[index]]++;
    }
    return { form, answers, wrong, band };
  });
  return { prepared, unmapped };
}

function comparePair(first: PreparedResult, second: PreparedResult, sections: ExamSection[], matches?: Match[]): Pair {
  const pair: Pair = { answered: 0, bothWrong: 0, matchingWrong: 0,
    referenceQuestions: 0, referenceMatches: 0, expected: 0 };
  for (const [index, a] of first.sections.entries()) {
    const b = second.sections[index];
    if (!a || !b || a.form.group !== b.form.group) continue;
    for (let q = 0; q < a.answers.length; q++) {
      const firstAnswer = a.answers[q];
      const secondAnswer = b.answers[q];
      if (firstAnswer < 0 || secondAnswer < 0) continue;
      pair.answered++;
      if (!a.wrong[q] || !b.wrong[q]) continue;
      pair.bothWrong++;
      const equal = firstAnswer === secondAnswer;
      if (equal) pair.matchingWrong++;

      const firstGroup = a.form.group[q][a.band];
      const secondGroup = b.form.group[q][b.band];
      const sameGroup = firstGroup === secondGroup;
      const excluded = sameGroup ? 2 : 1;
      const firstTotal = firstGroup.total - excluded;
      const secondTotal = secondGroup.total - excluded;
      let reference: Match["reference"] = null;
      if (firstTotal >= MIN_REFERENCE && secondTotal >= MIN_REFERENCE) {
        let overlap = 0;
        for (let option = 0; option < firstGroup.counts.length; option++) {
          const firstRemoved = Number(option === firstAnswer) + Number(sameGroup && option === secondAnswer);
          const secondRemoved = Number(option === secondAnswer) + Number(sameGroup && option === firstAnswer);
          overlap += (firstGroup.counts[option] - firstRemoved) * (secondGroup.counts[option] - secondRemoved);
        }
        pair.expected += overlap / (firstTotal * secondTotal);
        pair.referenceQuestions++;
        if (equal) {
          pair.referenceMatches++;
          if (matches) reference = {
            first: { count: firstGroup.counts[firstAnswer] - excluded, total: firstTotal },
            second: { count: secondGroup.counts[secondAnswer] - excluded, total: secondTotal },
            sameGroup,
          };
        }
      }
      if (matches && equal) matches.push({ section: sections[index].name, firstQuestion: a.form.numbers[q],
        secondQuestion: b.form.numbers[q], option: LETTERS[firstAnswer], reference });
    }
  }
  return pair;
}

export function analyzeAnswerSimilarity(input: SimilarityInput) {
  const scoped = input.results.filter((result) => !input.scope || input.scope.has(result.id));
  const focused = input.studentResultId !== undefined;
  const candidatePairs = focused ? scoped.length - 1 : scoped.length * (scoped.length - 1) / 2;
  const questions = input.sections.reduce((sum, section) => sum + section.count, 0);
  if (scoped.length < 2 || (focused && !scoped.some((row) => row.id === input.studentResultId))) return { status: "too-few" } as const;
  if (candidatePairs > MAX_PAIRS || candidatePairs * questions > MAX_QUESTION_COMPARISONS) return { status: "too-large" } as const;

  const scopedBooklets = new Set(scoped.map((result) => result.booklet));
  let offset = 0;
  const sections = input.sections.map((section) => {
    const prepared = prepareSection(input, section, offset, scopedBooklets);
    offset += section.count;
    return prepared;
  });
  const unmapped = sections.flatMap(({ unmapped }, index) => unmapped.map((booklet) => ({
    section: input.sections[index].name, booklet,
  })));
  const candidates = input.results.flatMap((result, index): PreparedResult[] =>
    !input.scope || input.scope.has(result.id)
      ? [{ id: result.id, sections: sections.map((section) => section.prepared[index]) }]
      : [],
  ).sort((a, b) => a.id.localeCompare(b.id));
  const pairs: (Pair & { first: PreparedResult; second: PreparedResult })[] = [];
  let comparedPairs = 0;
  const starters = focused ? candidates.filter((row) => row.id === input.studentResultId) : candidates;
  for (const [firstIndex, first] of starters.entries()) {
    for (let secondIndex = focused ? 0 : firstIndex + 1; secondIndex < candidates.length; secondIndex++) {
      const second = candidates[secondIndex];
      if (first === second) continue;
      const pair = comparePair(first, second, input.sections);
      if (pair.answered) comparedPairs++;
      if (pair.matchingWrong) pairs.push({ first, second, ...pair });
    }
  }
  // Beklentisi hesaplanabilen çiftlerde, sadece referansı olan sorulardaki farkı sırala.
  pairs.sort((a, b) => Number(b.referenceQuestions > 0) - Number(a.referenceQuestions > 0) ||
    (b.referenceMatches - b.expected) - (a.referenceMatches - a.expected) || b.matchingWrong - a.matchingWrong);
  const pages = Math.max(1, Math.ceil(pairs.length / SIMILARITY_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(input.page || 1)), pages);
  const visible = pairs.slice((page - 1) * SIMILARITY_PAGE_SIZE, page * SIMILARITY_PAGE_SIZE).map(({ first, second, ...pair }) => {
    const matches: Match[] = [];
    comparePair(first, second, input.sections, matches);
    return { ...pair, firstId: first.id, secondId: second.id, matches };
  });
  return { status: "ready", comparedPairs, candidatePairs, total: pairs.length, page, pages, pairs: visible, unmapped } as const;
}
