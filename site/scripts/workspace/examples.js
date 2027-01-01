// The searches of the WORKSPACE's two example buttons, in the syntax of the chosen database: the same subject each time
// (handing over patients with SBAR), with the subject headings and field codes of that database. No DOM.
//
//   pico(databaseId)       "Show example": the four parts of a PICO
//   multiline(databaseId)  "Show a multiline search example": a search line by line; the last lines combine the others
//
// Both return [title, query] per item, with references as #1 (workspace.js writes them as the database does). Without a
// database they are PubMed's. Every example passes our own checks of its database (unit/examples.test.js).
//
// Only a heading that a published search strategy or the thesaurus confirms is written as one; the others are searched as
// text. See "headings of the example searches" in product-development/BACKLOG.md.

/** @typedef {[title: string, query: string]} ExampleItem */
/**
 * The subjects of the examples. Of a search: its words, a phrase in quotes. Of a thesaurus: its heading.
 * @typedef {'handoff' | 'communication' | 'interdisciplinary' | 'safety'} Subject
 */
/** @typedef {Record<Subject | 'method' | 'teamwork', string[]>} Words */
/**
 * The subject headings of a database: what they are called in the titles of the items, those that are confirmed, and how
 * it searches for one.
 * @typedef {{name: string, terms: Partial<Record<Subject, string>>, search: (term: string) => string}} Headings
 */
/**
 * How a database writes the examples.
 * @typedef {object} ExampleSyntax
 * @property {(words: string[]) => string} search A search for any of these words.
 * @property {Headings} [headings]
 * @property {(words: string[]) => string} [title] A search in the title only, for a database without headings here.
 * @property {Words} [words] Without it, the English ones.
 */

export const MedsyntaxExamples = (() => {
    /** @type {Words} */
    const englishWords = {
        handoff: ['handover', 'handoff', '"patient transfer"'],
        method: ['SBAR', 'ISBAR', 'SBAR-R', 'ISBARR', 'ISOBAR'],
        teamwork: ['teamwork', '"inter-professional communication"'],
        communication: ['communication'],
        interdisciplinary: ['"interdisciplinary communication"'],
        safety: ['"patient safety"', '"safety culture"'],
    };
    /** @type {Words} */
    const japaneseWords = {
        handoff: ['申し送り', '引き継ぎ', '患者移送'],
        method: ['SBAR', 'ISBAR', '"SBAR-R"', 'ISBARR', 'ISOBAR'],
        teamwork: ['チームワーク', '多職種チーム'],
        communication: ['コミュニケーション'],
        interdisciplinary: ['多職種連携'],
        safety: ['患者安全', '安全文化'],
    };

    const mesh = {
        handoff: 'Patient Handoff', communication: 'Communication',
        interdisciplinary: 'Interdisciplinary Communication', safety: 'Patient Safety',
    };
    /** @type {(search: Headings['search']) => Headings} */
    const meshTerms = (search) => ({name: 'MeSH terms', terms: mesh, search});

    /** @param {string[]} parts */
    const anyOf = (parts) => parts.join(' OR ');
    /** @param {string[]} words */
    const inTitleOrAbstract = (words) => `TI (${anyOf(words)}) OR AB (${anyOf(words)})`;

    /** @type {ExampleSyntax} */
    const pubmed = {search: anyOf, headings: meshTerms((term) => `"${term}"[Mesh]`)};
    /** @type {Record<string, ExampleSyntax>} */
    const syntaxes = {
        pubmed,
        embase: {
            search: (words) => `(${anyOf(words).replaceAll('"', "'")}):ti,ab,kw`,
            headings: {
                name: 'Emtree terms', terms: {handoff: 'clinical handover', safety: 'patient safety'},
                search: (term) => `'${term}'/exp`,
            },
        },
        ovid: {search: (words) => `(${anyOf(words)}).ti,ab.`, headings: meshTerms((term) => `exp ${term}/`)},
        ebsco: {
            search: inTitleOrAbstract,
            headings: {
                name: 'CINAHL headings', terms: {handoff: 'Hand Off (Patient Safety)', safety: 'Patient Safety'},
                search: (term) => `(MH "${term}+")`,
            },
        },
        medlineebsco: {search: inTitleOrAbstract, headings: meshTerms((term) => `(MH "${term}+")`)},
        psycovid: {
            search: (words) => `(${anyOf(words)}).ti,ab,id.`,
            title: (words) => `(${anyOf(words)}).ti.`,
        },
        psycebsco: {search: inTitleOrAbstract, title: (words) => `TI (${anyOf(words)})`},
        cochrane: {
            search: (words) => `(${anyOf(words)}):ti,ab,kw`,
            headings: meshTerms((term) => `[mh "${term}"]`),
        },
        wos: {search: (words) => `TS=(${anyOf(words)})`, title: (words) => `TI=(${anyOf(words)})`},
        scopus: {
            search: (words) => `TITLE-ABS-KEY(${anyOf(words)})`,
            headings: {...meshTerms((term) => `INDEXTERMS("${term.toLowerCase()}")`), name: 'index terms'},
        },
        europepmc: {
            search: (words) => `TITLE_ABS:(${anyOf(words)})`,
            headings: meshTerms((term) => `MESH_HEADING:"${term}"`),
        },
        ichushi: {
            search: (words) => anyOf(words.map((word) => word + '/TA')),
            title: (words) => anyOf(words.map((word) => word + '/TI')),
            words: japaneseWords,
        },
    };

    // The queries of the demo in https://tedgrm.github.io/picomedsyntax/, as they are there.
    /** @type {ExampleItem[]} */
    const pubmedPico = [
        ['P (Population/Problem)', 'handover OR "Patient Handoff"[Mesh] OR handoff OR "patient transfer"'],
        ['I (Intervention)', 'SBAR OR ISBAR OR SBAR-R OR ISBARR OR ISOBAR'],
        ['C (Comparison/Control)', ''],
        ['O (Outcome)', 'teamwork OR "inter-professional communication" OR ("communication"[Mesh] OR communication'
            + ' OR ("Interdisciplinary Communication"[Mesh] AND ("Patient Safety"[Mesh] OR "patient safety"'
            + ' OR "safety culture")))'],
    ];

    /**
     * @param {string | null} databaseId
     * @returns {ExampleSyntax}
     */
    const syntaxOf = (databaseId) => syntaxes[databaseId ?? ''] ?? pubmed;

    /**
     * The searches for the headings of these subjects, as far as there is one.
     * @param {ExampleSyntax} syntax
     * @param {Subject[]} subjects
     * @returns {string[]}
     */
    const headingSearches = ({headings}, subjects) => subjects.flatMap((subject) => {
        const term = headings?.terms[subject];
        return headings && term ? [headings.search(term)] : [];
    });

    /**
     * The four parts of a PICO; the last one has brackets in brackets in brackets.
     * @param {string | null} databaseId
     * @returns {ExampleItem[]}
     */
    function pico(databaseId) {
        const syntax = syntaxOf(databaseId);
        if (syntax === pubmed) {
            return pubmedPico;
        }
        const {search, words = englishWords} = syntax;
        /** @type {(subject: Subject) => string} */
        const both = (subject) => anyOf([...headingSearches(syntax, [subject]), search(words[subject])]);
        const asText = search(words.interdisciplinary);
        // EBSCO's search in title or abstract has an OR in it, and an AND follows
        const interdisciplinary = headingSearches(syntax, ['interdisciplinary'])[0]
            ?? (asText.includes(' OR ') ? `(${asText})` : asText);
        return [
            ['P (Population/Problem)', both('handoff')],
            ['I (Intervention)', search(words.method)],
            ['C (Comparison/Control)', ''],
            ['O (Outcome)', `${search(words.teamwork)} OR (${both('communication')}`
                + ` OR (${interdisciplinary} AND (${both('safety')})))`],
        ];
    }

    /**
     * A search line by line; the last two lines combine the others, the last one with nested brackets.
     * @param {string | null} databaseId
     * @returns {ExampleItem[]}
     */
    function multiline(databaseId) {
        const syntax = syntaxOf(databaseId);
        const {search, headings, title = search, words = englishWords} = syntax;
        const narrowName = headings?.name ?? 'title words';
        /** @type {(subjects: Subject[]) => string} */
        const narrow = (subjects) => (headings ? anyOf(headingSearches(syntax, subjects))
            : title(subjects.map((subject) => words[subject][0])));
        return [
            ['Population: ' + narrowName, narrow(['handoff'])],
            ['Population: free text', search(words.handoff)],
            ['Population', '#1 OR #2'],
            ['Intervention', search(words.method)],
            ['Outcome: ' + narrowName, narrow(['communication', 'interdisciplinary', 'safety'])],
            ['Outcome: free text', search([words.teamwork[0], ...words.communication, ...words.safety])],
            ['Outcome', '#5 OR #6'],
            ['Full search', '#3 AND #4 AND #7'],
            ['Full search, nested', '(#1 OR #2) AND (#4 AND (#5 OR (#6 AND #2)))'],
        ];
    }

    return {pico, multiline};
})();
