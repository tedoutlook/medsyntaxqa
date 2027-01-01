// Databases and the syntax checks that depend on them: is this query written in the syntax of the chosen database?
// Used by the WORKSPACE (its database choice) and by its items (the EDITOR with ?ws=<id>). No DOM.
//
// Ported from the "database choice" of Medsyntax Framework: framework/scripts/medsyntax-engine.js on the
// Medsyntax-Framework branch of https://github.com/mrgtverleg-lgtm/MedsyntaxQA (GPLv3, like this project), as of
// December 2026. The database list, the syntax families and the messages are unchanged; the general operator checks
// of that file (two operators in a row, an operator without a term, empty brackets) are left out. Added since: the
// operators the visualisation recognises per database (operators), Ovid's /freq=n, proximity operators without their
// number, and Ichushi-Web (product-development/ICHUSHI-WEB.md).

/**
 * @import {HalfWidthCodes} from './core/clean-query.js'
 * @import {Operators} from './core/tokenizer.js'
 */

/**
 * A database of the WORKSPACE's database choice, with its syntax.
 * @typedef {object} Database
 * @property {string} id
 * @property {string} label
 * @property {string} sub
 * @property {'NOT' | 'AND NOT'} notOp How it writes exclusion.
 * @property {boolean} [andNotUnknown] Its help doesn't say whether AND NOT works: no warning, and drawn as one operator.
 * @property {boolean} [upperOps] Only operators in capitals are operators.
 * @property {boolean} [needsTag] A query needs a field tag (Web of Science).
 * @property {string} [refPrefix] How it writes a reference ('#' without it).
 * @property {string[]} accepts The syntax families it accepts.
 * @property {string[]} wild Its wildcards.
 * @property {Set<string>} [codes] Its field codes, lower case.
 * @property {boolean} [experimental] Its rules haven't been tried in the database itself: the choice says so.
 * @property {Record<Exclude<SpanKind, 'freq'>, string>} how How to write each kind of search there.
 */
/**
 * A database check's finding: one per key, the first found, with the number of them.
 * @typedef {object} DatabaseFinding
 * @property {string} key
 * @property {string} text The message.
 * @property {Spot} at
 * @property {number} count
 */
/**
 * The spot of a finding with some text around it.
 * @typedef {{pre: string, ch: string, post: string}} Spot
 */
/**
 * A piece of database-specific syntax in a query.
 * @typedef {object} Span
 * @property {string} fam Its syntax family.
 * @property {SpanKind} kind
 * @property {number} pos
 * @property {number} len
 * @property {string} [code] Its field code or tag.
 */
/** @typedef {'field' | 'subject' | 'prox' | 'limit' | 'wildcard' | 'freq'} SpanKind */
/** @typedef {(key: string, text: string, at: Spot) => void} AddFinding */
/**
 * A piece of Ichushi-Web syntax in a query for Ichushi-Web, with what is wrong with it, if anything.
 * @typedef {{start: number, end: number, problem?: {key: string, message: string} | null}} IchushiPart
 */

export const MedsyntaxDatabases = (() => {
    // Each database: how its syntax looks, which syntax families it accepts, its field codes,
    // and an example of how to write each kind of search there (used in the warnings).
    // refPrefix: how it writes a reference to an earlier search line (references.js): Ovid 1, EBSCO S1; # without it.
    // Families: see syntaxSpans(). Kinds: field, subject, prox, limit, freq (Ovid's /freq=3, a number of times).
    /** @type {Database[]} */
    const databases = [
        {
            id: 'pubmed', label: 'PubMed', sub: 'MEDLINE via PubMed', notOp: 'NOT', upperOps: true,
            accepts: ['pubmed-tag'], wild: ['*'],
            how: {
                field: 'write diabet*[tiab]', subject: 'write "Diabetes Mellitus"[Mesh]', prox: 'write "hand hygiene"[tiab:~3]',
                limit: 'use the filters on the left of the results page', wildcard: 'PubMed only has * at the end of a word, for example diabet*.'
            }
        },
        {
            id: 'embase', label: 'Embase', sub: 'Embase.com', notOp: 'NOT',
            accepts: ['colon-field', 'embase-emtree', 'embase-limit', 'near-slash', 'next-slash'], wild: ['*', '?', '$'],
            // Elsevier's list ("What field codes can I use in Embase?", checked November 2026), plus mj (major focus).
            codes: new Set(('ab ac ad af aid an au bp ca cd cl cn ct cy dc dd de df dm dn do dtype dv ed em ff ib id ii ip is it jt kw la lc ' +
                'lnk ls mj mn ms nc oa oc ok pd pg pii pt py rn sd sp ta ti tn tt ui vi').split(' ')),
            how: {
                field: 'write diabet*:ti,ab,kw', subject: "write 'diabetes mellitus'/exp", prox: 'write hand NEAR/3 hygiene',
                limit: 'write for example [english]/lim', wildcard: 'Embase uses * (truncation), ? (one character) and $ (zero or one character).'
            }
        },
        {
            id: 'ovid', refPrefix: '', label: 'Ovid', sub: 'MEDLINE or Embase via Ovid', notOp: 'NOT',
            accepts: ['ovid-field', 'ovid-heading', 'ovid-mp', 'adj', 'ovid-freq'], wild: ['*', '$', '#', '?'],
            codes: new Set('ab af an au ax bt by ca cm cp cr ct cy dc dd di dj dm dp dq ds dt dv ec ed ep fs fx gs hw id in ip is jc jn jw jx kf kw la lg mp mf mh ms nm no ot pa pg ph pm ps pt px rd rn rs rw rx sh so st su sy ti tm tn tw tx ui up vo xs yr'.split(' ')),
            how: {
                field: 'write diabet*.ti,ab.', subject: 'write exp Diabetes Mellitus/', prox: 'write hand adj3 hygiene',
                limit: 'use limit 1 to english language', wildcard: 'Ovid uses * or $ (truncation), # (one character) and ? (zero or one character).'
            }
        },
        // CINAHL and MEDLINE on EBSCOhost share the syntax, but not the thesaurus: CINAHL Subject Headings
        // or MeSH, both written as (MH "Term+").
        {
            id: 'ebsco', refPrefix: 'S', label: 'CINAHL (EBSCO)', sub: 'CINAHL via EBSCOhost', notOp: 'NOT',
            accepts: ['ebsco-field', 'ebsco-prox'], wild: ['*', '?', '#'],
            how: {
                field: 'write TI diabet* OR AB diabet*', subject: 'write (MH "Diabetes Mellitus+")', prox: 'write hand N3 hygiene',
                limit: 'use the limiters on the search screen', wildcard: 'EBSCO uses * (truncation), ? (one character) and # (zero or one character).'
            }
        },
        {
            id: 'medlineebsco', refPrefix: 'S', label: 'MEDLINE (EBSCO)', sub: 'MEDLINE via EBSCOhost, with MeSH headings', notOp: 'NOT',
            accepts: ['ebsco-field', 'ebsco-prox'], wild: ['*', '?', '#'],
            how: {
                field: 'write TI diabet* OR AB diabet*', subject: 'write (MH "Diabetes Mellitus+") with a MeSH term', prox: 'write hand N3 hygiene',
                limit: 'use the limiters on the search screen', wildcard: 'EBSCO uses * (truncation), ? (one character) and # (zero or one character).'
            }
        },
        // APA PsycInfo: the same platforms as above, but with APA Thesaurus headings and PsycINFO fields
        // such as id (key concepts), tm (tests & measures), ag (age group), po (population), md (methodology).
        {
            id: 'psycovid', refPrefix: '', label: 'PsycINFO (Ovid)', sub: 'APA PsycInfo via Ovid', notOp: 'NOT',
            accepts: ['ovid-field', 'ovid-heading', 'ovid-mp', 'adj', 'ovid-freq'], wild: ['*', '$', '#', '?'],
            codes: new Set(('ab af ag an au bt by ca cc cm cp cq cr ct cy dc dd di dm dp ds dt ec ed fm fs hw id in ip is jn jw jx kw la lg lo md mh mp ' +
                'no ot pg ph po ps pt pu rd rf sh so st su tc ti tm tn tw tx ug ui up vo xs yr').split(' ')),
            how: {
                field: 'write anxiet*.ti,ab,id.', subject: 'write exp Anxiety/ (a term from the APA Thesaurus)', prox: 'write social adj3 anxiety',
                limit: 'use limit 1 to english language', wildcard: 'Ovid uses * or $ (truncation), # (one character) and ? (zero or one character).'
            }
        },
        {
            id: 'psycebsco', refPrefix: 'S', label: 'PsycINFO (EBSCO)', sub: 'APA PsycInfo via EBSCOhost', notOp: 'NOT',
            accepts: ['ebsco-field', 'ebsco-prox'], wild: ['*', '?', '#'],
            // PsycInfo has no MH/MM (those are CINAHL and MEDLINE): its subject headings are DE, major ones MJ.
            codes: new Set('ti ab su tx kw au so pt de mj zu zt af la jn an is ib'.split(' ')),
            how: {
                field: 'write TI anxiet* OR AB anxiet*', subject: 'write DE "Anxiety"', prox: 'write social N3 anxiety',
                limit: 'use the limiters on the search screen', wildcard: 'EBSCO uses * (truncation), ? (one character) and # (zero or one character).'
            }
        },
        {
            id: 'cochrane', label: 'Cochrane Library', sub: 'CENTRAL and Cochrane Reviews', notOp: 'NOT',
            accepts: ['colon-field', 'cochrane-mesh', 'near-slash', 'near-plain', 'next-plain'], wild: ['*', '?'],
            codes: new Set('ti ab kw au so pt doi an yr crg la'.split(' ')),
            how: {
                field: 'write diabet*:ti,ab,kw', subject: 'write [mh "Diabetes Mellitus"]', prox: 'write hand NEAR/3 hygiene',
                limit: 'use the filters on the results page', wildcard: 'The Cochrane Library uses * (truncation) and ? (one character).'
            }
        },
        {
            id: 'wos', label: 'Web of Science', sub: 'Core Collection', notOp: 'NOT', needsTag: true,
            accepts: ['wos-tag', 'near-slash', 'near-plain', 'same'], wild: ['*', '?', '$'],
            codes: new Set('ts ti ab ak kp au ai gp ed so do py cf ad og oo sg sa ci zp cu fo fg ft su wc is ut pmid dt publ la all'.split(' ')),
            how: {
                field: 'write TS=(diabet*)', subject: 'Web of Science has no subject headings: search the words, for example TS=("diabetes mellitus")',
                prox: 'write hand NEAR/3 hygiene', limit: 'use the filters on the results page', wildcard: 'Web of Science uses * (truncation), ? (one character) and $ (zero or one character).'
            }
        },
        {
            id: 'scopus', label: 'Scopus', sub: '', notOp: 'AND NOT',
            accepts: ['scopus-field', 'scopus-prox'], wild: ['*', '?'],
            codes: new Set(('ABS AFFIL AFFILCITY AFFILCOUNTRY AFFILORG AF-ID ALL ARTNUM AU-ID AUTH AUTHCOLLAB AUTHFIRST AUTHKEY AUTHLASTNAME AUTHOR-NAME ' +
                'CASREGNUMBER CHEM CHEMNAME CODEN CONF CONFLOC CONFNAME CONFSPONSORS DOCTYPE DOI EDFIRST EDITOR EDLASTNAME EISSN EXACTSRCTITLE EXACTKEYWORD ' +
                'FIRSTAUTH FUND-SPONSOR FUND-ACR FUND-NO INDEXTERMS ISBN ISSN ISSNP ISSUE KEY LANGUAGE LIMIT-TO EXCLUDE MANUFACTURER OPENACCESS PAGEFIRST PAGELAST PAGES ' +
                'PMID PUBLISHER PUBSTAGE PUBYEAR REF REFAUTH REFTITLE REFSRCTITLE REFPUBYEAR SEQBANK SEQNUMBER SRCTITLE SRCTYPE SUBJAREA TITLE TITLE-ABS TITLE-ABS-KEY ' +
                'TITLE-ABS-KEY-AUTH TRADENAME VOLUME WEBSITE ' +
                // Scopus Search Guide (schema.elsevier.com, checked November 2026): these were missing.
                'PUBDATETXT REFARTNUM REFPAGE REFPAGEFIRST REFAUTHLASTNAME REFAUTHFIRST AUTHNAME AUTHSUFFIX').toLowerCase().split(' ')),
            how: {
                field: 'write TITLE-ABS-KEY(diabet*)', subject: 'write INDEXTERMS("diabetes mellitus")', prox: 'write hand W/3 hygiene',
                limit: 'use the filters on the results page', wildcard: 'Scopus uses * (truncation) and ? (one character).'
            }
        },
        // Europe PMC: a field name in capitals before a colon, TITLE_ABS:diabet*, MESH_HEADING:"diabetes mellitus",
        // PUB_YEAR:[2020 TO 2026]; proximity as a phrase with ~N. The fields are the list of Europe PMC's REST API
        // (webservices/rest/fields, checked November 2026) plus the MeSH fields, which that list leaves out.
        {
            id: 'europepmc', label: 'Europe PMC', sub: 'PubMed, PMC, preprints and more', notOp: 'NOT',
            accepts: ['epmc-field', 'epmc-prox'], wild: ['*', '?'],
            codes: new Set(('ABBR ABSTRACT ACCESSION_ID ACCESSION_TYPE ACK_FUND AFF ALL_FIELDS ANNOTATION_PROVIDER ANNOTATION_TYPE APPENDIX ' +
                'AUTH AUTHORID AUTHORID_TYPE AUTHOR_ROLES AUTH_COLLECTIVE_LIST AUTH_CON AUTH_FIRST AUTH_LAST AUTH_MAN AUTH_MAN_ID BACK BACK_NOREF BODY ' +
                'BOOK_ID CASE CHEBITERM CHEBITERM_ID CHEM CITED CITES COMP_INT CONCL CREATION_DATE DATA_AVAILABILITY DISCUSS DISEASE DISEASE_ID DOI ED ' +
                'EMBARGO_DATE ESSN EXPERIMENTAL_METHOD EXPERIMENTAL_METHOD_ID EXT_ID E_PDATE FIG FIRST_IDATE FIRST_PDATE FT_CDATE FT_ID FUNDER_INITIATIVE ' +
                'GENE_PROTEIN GOTERM GOTERM_ID GRANT_AGENCY GRANT_AGENCY_ID GRANT_ID HAS_ABSTRACT HAS_BOOK HAS_DATA HAS_DOI HAS_FREE_FULLTEXT HAS_FT ' +
                'HAS_FULLTEXT HAS_PDF HAS_PREPRINT HAS_PUBLISHED_VERSION HAS_REFLIST HAS_SUPPL HAS_TM HAS_XREFS INDEX_DATE INTRO INVESTIGATOR IN_EPMC IN_PMC ' +
                'ISBN ISSN ISSUE JOURNAL KEYWORD KW LABS_PUBS LANG LICENSE METHODS NIH_AUTH_MAN OPEN_ACCESS ORGANISM ORGANISM_ID ORG_ID OTHER PARENT_TITLE ' +
                'PMCID PUBLISHER PUB_TYPE PUB_YEAR P_PDATE REF REFFED_BY RESOURCE_NAME RESULTS SERIES_NAME SRC SUPPL TABLE TITLE TITLE_ABS UPDATE_DATE VOLUME ' +
                'MESH_HEADING MESH_MAJOR MESH_SUBHEADING').toLowerCase().split(' ')),
            how: {
                field: 'write TITLE_ABS:diabet*', subject: 'write MESH_HEADING:"diabetes mellitus"', prox: 'write TITLE_ABS:"hand hygiene"~3',
                limit: 'write for example PUB_YEAR:[2020 TO 2026] or LANG:eng', wildcard: 'Europe PMC uses * (truncation) and ? (one character).'
            }
        },
        // Ichushi-Web: 糖尿病/TH, PT=総説. Its own checks are in ichushiSyntax. Its help names no wildcards and doesn't
        // say what these signs do, so none gets a warning.
        {
            id: 'ichushi', label: 'Ichushi-Web', experimental: true, notOp: 'NOT', andNotUnknown: true,
            sub: '医中誌Web. Work in progress: based on its official help, not tested in Ichushi-Web',
            accepts: ['ichushi-tag'], wild: ['*', '?', '$', '#'],
            how: {
                field: 'write 糖尿病/TA', subject: 'write 糖尿病/TH', prox: 'combine the words with and',
                limit: 'write for example PT=原著論文,総説', wildcard: ''
            }
        }
    ];

    // Ichushi-Web's tags after a term (糖尿病/TH), those of them that can search for an exact match ([山田太郎]/AU), and
    // its limits (PT=総説). From its help (help.jamas.or.jp, ascFieldTag and asbRule, checked January 2027).
    const ichushiTags = new Set('TH MTH AU FAU LAU IN JN IS PN TI AB TA SP RD UI DOI AL'.split(' '));
    const ichushiExactTags = new Set('AU FAU LAU IN JN SP PN'.split(' '));
    const ichushiLimits = new Set('FT VFT FTF PJ AB PT SB LA DT VO IP PG CK SH RD DATA PDAT IDAT'.split(' '));

    /**
     * The database with this id, or null: no database (also for an id that is not in the list).
     * @param {string | null | undefined} id
     * @returns {Database | null}
     */
    const byId = (id) => databases.find((database) => database.id === id) || null;

    /**
     * What a reference to another item starts with in this database: '#' (#1), '' (Ovid: 1) or 'S' (EBSCO: S1).
     * @param {string | null | undefined} id
     * @returns {string}
     */
    const referencePrefix = (id) => byId(id)?.refPrefix ?? '#';

    // The proximity operators that the tokenizer doesn't know by itself (it knows those with a slash and a number,
    // NEAR/3), per syntax family. In capitals, as in syntaxSpans(), so plain words stay words; adj in any case.
    /** @type {Record<string, string>} */
    const proximityWords = {
        'adj': '[Aa][Dd][Jj]\\d*', 'ebsco-prox': '[NW]\\d+', 'near-plain': 'NEAR', 'next-plain': 'NEXT', 'same': 'SAME'
    };

    /**
     * @param {Database} database
     * @returns {Operators | null}
     */
    function operatorsOf(database) {
        const words = database.accepts.flatMap((family) => proximityWords[family] ?? []);
        /** @type {Operators} */
        const own = {};
        if (words.length) {
            own.proximity = new RegExp(` (?:${words.join('|')})(?=[ (]|$)`, 'g');
        }
        if (database.accepts.includes('ovid-freq')) {
            own.frequency = /\/freq=\d+/gi;
        }
        if (database.notOp === 'AND NOT' || database.andNotUnknown) {
            own.andNot = / AND +NOT /gi;
        }
        if (database.id === 'ichushi') {
            own.symbols = [{operator: 'AND', re: / \* /g}, {operator: 'OR', re: / \+ /g}, {operator: 'NOT', re: / - /g}];
            own.implicitAnd = true;
        }
        return Object.keys(own).length ? own : null;
    }

    const operatorsById = new Map(databases.map((database) => [database.id, operatorsOf(database)]));

    /**
     * The operators of this database that only it (or few others) has, for MedsyntaxParser.parse. Null: none, or no
     * database. The same object each time.
     * @param {string | null | undefined} id
     * @returns {Operators | null}
     */
    const operators = (id) => operatorsById.get(id ?? '') ?? null;

    /** @type {HalfWidthCodes} */
    const ichushiHalfWidth = {tags: ichushiTags, limits: ichushiLimits};
    /**
     * What MedsyntaxCleanQuery.clean needs to write this database's full-width syntax half-width. Null: it stays as it is.
     * @param {string | null | undefined} id
     * @returns {HalfWidthCodes | null}
     */
    const halfWidth = (id) => (id === 'ichushi' ? ichushiHalfWidth : null);

    // Who uses a syntax family, for "this is ... syntax" in the warning.
    /** @type {Record<string, string>} */
    const familyOwner = {
        'pubmed-tag': 'PubMed', 'embase-limit': 'Embase', 'embase-emtree': 'Embase', 'cochrane-mesh': 'Cochrane Library',
        'ovid-mp': 'Ovid', 'ovid-field': 'Ovid', 'ovid-heading': 'Ovid', 'adj': 'Ovid', 'ovid-freq': 'Ovid', 'colon-field': 'Embase or Cochrane Library',
        'wos-tag': 'Web of Science', 'same': 'Web of Science', 'scopus-field': 'Scopus', 'scopus-prox': 'Scopus',
        'ebsco-field': 'EBSCO', 'ebsco-prox': 'EBSCO', 'near-slash': 'Embase, Cochrane Library or Web of Science',
        'near-plain': 'Cochrane Library or Web of Science', 'next-slash': 'Embase', 'next-plain': 'Cochrane Library',
        'epmc-field': 'Europe PMC', 'epmc-prox': 'Europe PMC', 'ichushi-tag': 'Ichushi-Web'
    };

    // Europe PMC fields that limit rather than search words, so the warning in another database points to its limits.
    const epmcLimit = /^(PUB_YEAR|FIRST_PDATE|P_PDATE|E_PDATE|LANG|PUB_TYPE|SRC|OPEN_ACCESS|LICENSE|HAS_\w+|IN_\w+)$/;
    /**
     * @param {string} field
     * @returns {SpanKind}
     */
    const epmcKind = (field) => (/^MESH_/.test(field) ? 'subject' : epmcLimit.test(field) ? 'limit' : 'field');

    // PubMed field tags (short and long forms), lower case. Proximity (:~N) and :noexp are handled separately.
    const pubmedTags = new Set(/** @type {RegExpMatchArray} */ (('ad affl affiliation all "all fields" au author auid "author identifier" book cn "corporate author" ' +
        'cois "conflict of interest statement" crdt "create date" dcom "completion date" dp "publication date" "date - publication" ' +
        'edat "entry date" "date - entry" ed editor filter sb subset fau "full author name" 1au "first author" "first author name" ' +
        'ir investigator fir "full investigator name" isbn ip issue ta journal jour la language lastau "last author" "last author name" ' +
        'lid "location id" lr "modification date" majr "mesh major topic" mh mesh "mesh terms" mhda "mesh date" nm "supplementary concept" ' +
        'ot "other term" pa "pharmacological action" pg pagination pt "publication type" pmid uid pl "place of publication" ' +
        'pdat pubn publisher rn "ec/rn number" si "secondary source id" sh subheading subheadings tiab "title/abstract" ti title ' +
        'tw "text word" "text words" tt "transliterated title" vi volume gr "grants and funding" ps "personal name as subject" ' +
        'pmcid mid "manuscript id" jid nlmid "nlm unique id" dsso "date - mesh" ' +
        // Checked against pubmed.ncbi.nlm.nih.gov/help (November 2026): these were missing.
        'aid "article identifier" epdat ppdat "mesh subheading"').match(/"[^"]+"|\S+/g)).map((tag) => tag.replace(/"/g, '')));

    /** @param {string} raw */
    function isPubmedTag(raw) {
        const tag = raw.trim().toLowerCase().replace(/\s+/g, ' ');
        let match = tag.match(/^(.*?):~\d+$/); // proximity, e.g. tiab:~3
        if (match) {
            return ['tiab', 'ti', 'ad', 'title/abstract', 'title', 'affiliation'].includes(match[1].trim());
        }
        match = tag.match(/^(.*?):\s*noexp$/); // mh:noexp, majr:noexp, sh:noexp
        if (match) {
            return ['mh', 'mesh', 'mesh terms', 'majr', 'mesh major topic', 'sh', 'subheading', 'mesh subheading', 'pt',
                'publication type'].includes(match[1].trim());
        }
        return pubmedTags.has(tag);
    }

    // Quoted text is masked first, so words and brackets inside "phrases" are never flagged.
    // Positions stay the same, so the warning can show the right spot.
    /** @param {string} text */
    function maskQuotes(text) {
        /** @param {string} quote */
        const balanced = (quote) => (text.split(quote).length - 1) % 2 === 0;
        let masked = text;
        if (balanced('"')) {
            masked = masked.replace(/"[^"]*"/g, (quoted) => '"' + 'x'.repeat(quoted.length - 2) + '"');
        }
        if (balanced("'")) {
            masked = masked.replace(/'[^']*'/g, (quoted) => "'" + 'x'.repeat(quoted.length - 2) + "'");
        }
        return masked;
    }

    /**
     * The text with these parts blanked. References to other items (#3, #3?, #?) are not database syntax, so #3? is
     * not a ? wildcard.
     * @param {string} text
     * @param {Array<{start: number, end: number}>} parts
     */
    function blankParts(text, parts) {
        let masked = text;
        parts.forEach(({start, end}) => {
            masked = masked.slice(0, start) + ' '.repeat(end - start) + masked.slice(end);
        });
        return masked;
    }

    /**
     * The spot of a finding with some text around it: {pre, ch, post}.
     * @param {string} text
     * @param {number} position
     * @param {number} length
     * @returns {Spot}
     */
    function spot(text, position, length) {
        const from = Math.max(0, position - 18);
        const to = Math.min(text.length, position + length + 18);
        return {
            pre: (from > 0 ? '…' : '') + text.slice(from, position),
            ch: text.slice(position, position + length),
            post: text.slice(position + length, to) + (to < text.length ? '…' : '')
        };
    }

    // Every piece of database-specific syntax in the (masked) query: {fam, kind, pos, len, code}.
    // A span is only reported once: later families skip text an earlier family already took.
    /**
     * @param {string} m The masked query.
     * @returns {Span[]}
     */
    function syntaxSpans(m) {
        /** @type {Span[]} */
        const out = [];
        /** @type {Array<[number, number]>} */
        const taken = [];
        /** @type {(p: number, l: number) => boolean} */
        const free = (p, l) => !taken.some((t) => p < t[0] + t[1] && t[0] < p + l);
        /** @type {(fam: string, kind: SpanKind, pos: number, len: number, code?: string) => void} */
        const add = (fam, kind, pos, len, code) => {
            if (!len || !free(pos, len)) {
                return;
            }
            taken.push([pos, len]);
            out.push({fam, kind, pos, len, code});
        };
        /** @type {(re: RegExp, fn: (r: RegExpExecArray) => void) => void} */
        const each = (re, fn) => {
            let r;
            re.lastIndex = 0;
            while ((r = re.exec(m))) {
                fn(r);
                if (!r[0].length) {
                    re.lastIndex++;
                }
            }
        };
        // Square brackets: PubMed tags, Cochrane [mh ...], Embase [...]/lim, and Ovid's [mp=...] history note.
        let rest = m;
        each(/\[([^\[\]]*)\](\/[a-z]+)?/gi, (r) => {
            const c = r[1].trim(), lc = c.toLowerCase();
            // Europe PMC range, PUB_YEAR:[2020 TO 2026]: one span with its field.
            const epmc = !r[2] && /^\S+\s+TO\s+\S+$/.test(c) && m.slice(0, r.index).match(/(?:^|[\s(])([A-Z][A-Z0-9_]*):$/);
            if (epmc) {
                add('epmc-field', epmcKind(epmc[1]), r.index - epmc[1].length - 1, epmc[1].length + 1 + r[0].length, epmc[1]);
            } else if (r[2]) {
                add('embase-limit', 'limit', r.index, r[0].length);
            } else if (/^m[hj](\s+\S|\s*\^|\s*\/)/i.test(c)) {
                add('cochrane-mesh', 'subject', r.index, r[0].length);
            } else if (/^[a-z]{2,3}\s*=/i.test(c)) {
                add('ovid-mp', 'field', r.index, r[0].length);
            } else {
                const kind = /:~\d/.test(lc) ? 'prox'
                    : /^(mh|mesh|mesh terms|majr|mesh major topic)(:\s*noexp)?$/.test(lc) ? 'subject' : 'field';
                add('pubmed-tag', kind, r.index, r[0].length, c);
            }
            rest = rest.slice(0, r.index) + ' '.repeat(r[0].length) + rest.slice(r.index + r[0].length);
        });
        m = rest;
        // Ichushi-Web's tags that no other database has, in capitals. "…"/TA is also Embase's, and /TH is also the MeSH
        // subheading for therapy (exp Pain/TH in Ovid): that one only after a Japanese character.
        each(new RegExp('(?<=[^\\s/"\'])/TA(?=[\\s)]|$)|(?<=[^\\s/])/(?:MTH|AL|[FL]AU)(?=[\\s)]|$)'
            + '|(?<=[\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}ー])/TH(?=[\\s)]|$)', 'gu'),
            (r) => add('ichushi-tag', /TH$/.test(r[0]) ? 'subject' : 'field', r.index, r[0].length));
        // How often a word occurs (pain.ab. /freq=3), with or without its number.
        each(/\/freq=\d*/gi, (r) => add('ovid-freq', 'freq', r.index, r[0].length));
        // Field codes.
        each(/(?<=[\w*$#?"')])\.([a-z]{1,4}(?:,[a-z]+)*)\.(?=[\s)]|$)/gi, (r) => add('ovid-field', 'field', r.index, r[0].length, r[1]));
        each(/(?<=[\w*?$'")])\/(exp|de|mj)\b/gi, (r) => add('embase-emtree', 'subject', r.index, r[0].length));
        // Other Embase codes after a quoted term or a group: 'aspirin'/tn, 'heart'/dm. The code is checked against the list.
        each(/(?<=['")])\/([a-z]{2,5})(?=[\s)]|$)/gi, (r) => add('embase-emtree', 'field', r.index, r[0].length, r[1]));
        // Europe PMC: FIELD:term. A name that is not a Europe PMC field, followed by a short code (DIABETES:TI),
        // is left to the Embase and Cochrane codes below.
        const epmcCodes = /** @type {Set<string>} */ (/** @type {Database} */ (byId('europepmc')).codes);
        each(/(?:^|(?<=[\s(]))([A-Z][A-Z0-9_]*):(?=\S)/g, (r) => {
            const known = epmcCodes.has(r[1].toLowerCase());
            if (!known && /^[a-z]{1,4}(?:,[a-z]+)*(?=[\s)]|$)/i.test(m.slice(r.index + r[0].length))) {
                return;
            }
            add('epmc-field', epmcKind(r[1]), r.index, r[0].length, r[1]);
        });
        each(/(?<=")~\d+/g, (r) => add('epmc-prox', 'prox', r.index, r[0].length));
        // Every code in the list, also a short or long one after the first (ti,ab,k), so a typo is not skipped.
        // The first code has at most 4 letters, so words such as COVID-19:outcomes stay search terms.
        each(/(?<=[\w*?$'")]):([a-z]{1,4}(?:,[a-z]+)*)\b/gi, (r) => add('colon-field', 'field', r.index, r[0].length, r[1]));
        each(/(?:^|(?<=[\s(]))([A-Za-z]{1,4})\s*=/g, (r) => add('wos-tag', 'field', r.index, r[0].length, r[1]));
        each(/(?:^|(?<=[\s(]))(PUBYEAR)\s*[<>=]/g, (r) => add('scopus-field', 'field', r.index, r[1].length, r[1]));
        const scopusCodes = /** @type {Set<string>} */ (/** @type {Database} */ (byId('scopus')).codes);
        each(/(?:^|(?<=[\s(]))([A-Z]{3,}(?:-[A-Z]+)*)(\s*)\(/g, (r) => {
            if (/^(AND|OR|NOT|NEAR|NEXT|SAME)$/.test(r[1])) {
                return;
            }
            if (scopusCodes.has(r[1].toLowerCase()) || !r[2]) {
                add('scopus-field', 'field', r.index, r[1].length, r[1]);
            }
        });
        each(/(?:^|(?<=[\s(]))(TI|AB|SU|MH|MM|TX|KW|AU|SO|PT|DE|ZU|ZT|AF|LA|JN|MJ|MW|SH|AN|IS|IB)\s+(?!(?:AND|OR|NOT)\b)(?=["'(\w*])/g,
            (r) => add('ebsco-field', /^(MH|MM|DE|SU|MJ|MW|SH)$/.test(r[1]) ? 'subject' : 'field', r.index, r[1].length, r[1]));
        // Proximity with a slash but no number (hand NEAR/ hygiene). Before the Ovid headings, which would
        // read the slash as Heading/. In capitals or all lower case, so the Ovid heading "Vision, Near/" stays one.
        each(/(?<=\s)(NEAR|NEXT|PRE|W|near|next|pre)\/(?=[\s)]|$)/g, (r) => add('prox-no-number', 'prox', r.index, r[0].length, r[1]));
        // Subject headings in Ovid: exp Heading/ and Heading/ (a slash at the end of a word).
        each(/(?:^|(?<=[\s(]))exp\s+(?=\*?[A-Za-z])/g, (r) => add('ovid-heading', 'subject', r.index, 3));
        each(/(?<=\w)\/(?:[a-z]{2}(?:,[a-z]{2})*)?(?=[\s)]|$)/g, (r) => {
            if (/\band$/i.test(m.slice(0, r.index)) && r[0].toLowerCase() === '/or') {
                return; // and/or is a word
            }
            add('ovid-heading', 'subject', r.index, r[0].length);
        });
        // Proximity.
        each(/\bNEAR\/\d+/gi, (r) => add('near-slash', 'prox', r.index, r[0].length));
        each(/\bNEXT\/\d+/gi, (r) => add('next-slash', 'prox', r.index, r[0].length));
        each(/\b(?:W|PRE)\/\d+/gi, (r) => add('scopus-prox', 'prox', r.index, r[0].length));
        each(/\badj\d*\b/gi, (r) => add('adj', 'prox', r.index, r[0].length));
        each(/(?<=\s)[NW]\d+(?=\s)/g, (r) => add('ebsco-prox', 'prox', r.index, r[0].length));
        each(/\bNEAR\b(?![\/-])/g, (r) => add('near-plain', 'prox', r.index, r[0].length));
        each(/\bNEXT\b(?![\/-])/g, (r) => add('next-plain', 'prox', r.index, r[0].length));
        each(/\bSAME\b/g, (r) => add('same', 'prox', r.index, r[0].length));
        // Wildcards (truncation with * works everywhere).
        each(/(?<=\w)\$\d*/g, (r) => add('$', 'wildcard', r.index, r[0].length));
        each(/(?<=[A-Za-z])#|#(?=[A-Za-z])/g, (r) => add('#', 'wildcard', r.index, 1));
        each(/(?<=\w)\?|\?(?=\w)/g, (r) => add('?', 'wildcard', r.index, 1));
        return out;
    }

    /**
     * Is this field code right for the database? PubMed uses its own (longer) list.
     * @param {Database} database
     * @param {Span} span
     */
    function knownCode(database, span) {
        if (span.fam === 'pubmed-tag') {
            return isPubmedTag(/** @type {string} */ (span.code));
        }
        const codes = database.codes;
        if (!codes || !span.code) {
            return true;
        }
        return span.code.toLowerCase().split(',').every((code) => codes.has(code.trim()));
    }

    // End a sentence with one full stop, also after an example such as diabet*.ti,ab.
    /** @param {string} text */
    const stop = (text) => (/\.$/.test(text) ? text : text + '.');

    /**
     * "“k” in “:ti,ab,k” is not a field code in Embase." Names the wrong code(s), not only the whole list.
     * @param {Database} database
     * @param {Span} span
     * @param {string} text
     */
    function unknownCodesMessage(database, span, text) {
        const codes = (span.code || '').split(',').map((code) => code.trim()).filter(Boolean);
        const known = database.codes;
        const bad = known ? codes.filter((code) => !known.has(code.toLowerCase())) : [];
        if (!bad.length || codes.length < 2) {
            return `“${text}” is not a field code in ${database.label}. Check the spelling, or ${stop(database.how.field)}`;
        }
        const list = bad.map((code) => `“${code}”`).join(' and ');
        return `${list} in “${text}” ${bad.length === 1 ? 'is not a field code' : 'are not field codes'} in ${database.label}. `
            + `Check the spelling, or ${stop(database.how.field)}`;
    }

    // The findings of the database checks for a query, in the order of first appearance per kind:
    // [{key, text, at: {pre, ch, post}, count}]. One per key: the first one found, with the number of them.
    // No database (null, '', an unknown id): no findings. references: [{start, end}] of the references to other items
    // (findReferences in references.js); a query with references needs no Web of Science field tag (#1 AND #2).
    // The checks of findings, one per kind. Each gets the query (for the place of a finding), the query with quotes
    // and references masked (to search in), and addFinding(key, text, at).

    // “AND NOT” where the database writes exclusion as NOT. (Other doubled operators are left to the EDITOR's own
    // checks.)
    /**
     * @param {string} query
     * @param {string} masked
     * @param {Database} database
     * @param {AddFinding} addFinding
     */
    function checkAndNot(query, masked, database, addFinding) {
        const andNot = /(^|[\s()])AND\s+NOT(?=[\s()]|$)/gi;
        let r;
        while ((r = andNot.exec(masked))) {
            const position = r.index + r[1].length;
            addFinding('double-op', `“AND NOT”: use one operator. In ${database.label} write a NOT b (Scopus uses a AND NOT b).`,
                spot(query, position, r[0].length - r[1].length));
        }
    }

    /**
     * Scopus: NOT on its own is not an operator.
     * @param {string} query
     * @param {string} masked
     * @param {AddFinding} addFinding
     */
    function checkLoneNot(query, masked, addFinding) {
        const lone = /(?<!\bAND\s+)(?<=^|[\s()])NOT(?=[\s(]|$)/gi;
        let r;
        while ((r = lone.exec(masked))) {
            addFinding('not-op', 'Scopus writes exclusion as a AND NOT b.', spot(query, r.index, 3));
        }
    }

    /**
     * PubMed only reads AND, OR and NOT as operators when they are in capitals.
     * @param {string} query
     * @param {string} masked
     * @param {AddFinding} addFinding
     */
    function checkOperatorCase(query, masked, addFinding) {
        const lower = /(?<=\s)(and|or|not)(?=\s)/g;
        let r;
        while ((r = lower.exec(masked))) {
            addFinding('op-case', `Write ${r[1].toUpperCase()} in capitals: PubMed searches a lower-case “${r[1]}” as a word.`,
                spot(query, r.index, r[1].length));
        }
    }

    /**
     * A proximity operator without its number of words.
     * @param {Database} database
     * @param {Span} span
     */
    function proxNumberMessage(database, span) {
        const operator = /** @type {string} */ (span.code).toUpperCase();
        const slashDatabase = ['near-slash', 'next-slash', 'scopus-prox'].some((fam) => database.accepts.includes(fam));
        return slashDatabase
            ? `${operator}/ needs the number of words between the terms, for example hand ${operator}/3 hygiene.`
            : `${operator}/ needs the number of words between the terms. ${database.label} does not use ${operator}/n: `
            + stop(database.how.prox);
    }

    /**
     * @param {string} operator NEAR
     * @param {string} example NEAR/3
     */
    const bareProximityMessage = (operator, example) => `If “${operator}” is meant as a proximity operator, `
        + `add the number of words between the terms, for example hand ${example} hygiene.`;

    /**
     * Whether a family is NEAR or NEXT without a number, in a database that has it only with one (Embase).
     * @param {Database} database
     * @param {string} family
     */
    const needsItsNumber = (database, family) => !database.accepts.includes(family)
        && ['near-plain', 'next-plain'].includes(family) && database.accepts.includes(family.replace('plain', 'slash'));

    // The operators of a letter or a short word that need their number: N and W (EBSCO), W and PRE (Scopus).
    /** @type {Record<string, {words: RegExp, example: (operator: string) => string}>} */
    const numberedOperators = {
        'ebsco-prox': {words: /(?<=\s)[NW](?=\s)/g, example: (operator) => operator + '3'},
        'scopus-prox': {words: /(?<=\s)(?:W|PRE)(?=\s)/g, example: (operator) => operator + '/3'}
    };
    // An author's name can have such a letter as an initial: AU Smith W, AUTH(George W Bush).
    const inAuthorField = /\b(?:AU|AUTH[A-Z-]*|FIRSTAUTH|REFAUTH[A-Z]*)\b\s*(?:\([^()]*|(?:(?!\b(?:AND|OR|NOT)\b)[^()])*)$/;

    /**
     * The N, W and PRE between two terms, without a number: {position, length, message}.
     * @param {string} masked
     * @param {Database} database
     */
    function operatorsWithoutNumber(masked, database) {
        /** @param {RegExpExecArray} match */
        const isBetweenTerms = (match) => {
            const before = masked.slice(0, match.index);
            const after = masked.slice(match.index + match[0].length);
            return /[^\s(]\s+$/.test(before) && !/\b(?:AND|OR|NOT)\s+$/i.test(before) && !inAuthorField.test(before)
                && /^\s+[^\s)]/.test(after) && !/^\s+(?:AND|OR|NOT)\b/i.test(after);
        };
        return database.accepts.flatMap((family) => numberedOperators[family] ?? []).flatMap(({words, example}) =>
            [...masked.matchAll(words)].filter(isBetweenTerms).map((match) => ({
                position: match.index, length: match[0].length, message: bareProximityMessage(match[0], example(match[0]))
            })));
    }

    /**
     * What is wrong with Ovid's /freq=3 here: another database, or no number. Null: nothing.
     * @param {string} text
     * @param {Database} database
     * @returns {{key: string, message: string} | null}
     */
    function frequencyProblem(text, database) {
        if (!database.accepts.includes('ovid-freq')) {
            return {key: 'wrong-db', message: `“${text}” is Ovid syntax. ${database.label} can't search for how often a word occurs.`};
        }
        return /=$/.test(text)
            ? {key: 'freq-number', message: '/freq= needs the number of times the word occurs, for example pain.ab. /freq=3.'}
            : null;
    }

    /**
     * A field tag or code of the right family that the database doesn't know.
     * @param {Database} database
     * @param {Span} span
     * @param {string} text
     */
    function unknownTagMessage(database, span, text) {
        if (span.fam === 'pubmed-tag') {
            return /:~\d+\s*$/.test(/** @type {string} */ (span.code))
                ? `[${span.code}]: proximity (:~N) only works with [tiab], [ti] or [ad].`
                : `[${span.code}] is not a PubMed field tag. Check the spelling, for example [tiab], [mh] or [pt].`;
        }
        if (span.kind === 'subject' && span.fam === 'ebsco-field') {
            return `“${text}” is not a field code in ${database.label}. For subject headings, ${stop(database.how.subject)}`;
        }
        return unknownCodesMessage(database, span, text);
    }

    /**
     * Field tags, subject headings, proximity and wildcards: right for this database?
     * @param {string} query
     * @param {Span} span
     * @param {Database} database
     * @param {AddFinding} addFinding
     */
    function checkSpan(query, span, database, addFinding) {
        const text = query.slice(span.pos, span.pos + span.len).trim();
        const at = spot(query, span.pos, span.len);
        if (span.fam === 'prox-no-number') {
            addFinding('prox-number', proxNumberMessage(database, span), at);
        } else if (needsItsNumber(database, span.fam)) {
            addFinding('prox-number', bareProximityMessage(text, text + '/3'), at);
        } else if (span.kind === 'freq') {
            const problem = frequencyProblem(text, database);
            if (problem) {
                addFinding(problem.key, problem.message, at);
            }
        } else if (span.kind === 'wildcard') {
            if (!database.wild.includes(span.fam)) {
                addFinding('wildcard', `“${span.fam}” does not work in ${database.label}. ${database.how.wildcard}`, at);
            }
        } else if (!database.accepts.includes(span.fam)) {
            addFinding('wrong-db', `“${text}” is ${familyOwner[span.fam]} syntax. In ${database.label}, ${stop(database.how[span.kind])}`, at);
        } else if (!knownCode(database, span)) {
            addFinding('field-tag', unknownTagMessage(database, span, text), at);
        }
    }

    /**
     * Web of Science Advanced Search needs a field tag such as TS=.
     * @param {string} query
     * @param {Span[]} spans
     * @param {Array<{start: number, end: number}>} references
     * @param {AddFinding} addFinding
     */
    function checkFieldTagPresent(query, spans, references, addFinding) {
        if (!references.length && !spans.some((span) => span.fam === 'wos-tag')) {
            addFinding('no-field-tag',
                'Advanced Search in Web of Science needs a field tag, for example TS=(diabet* OR "blood glucose").', spot(query, 0, 0));
        }
    }

    /**
     * [山田太郎]/AU: an exact match. Null: another database's brackets, heart[tiab] or [english]/lim. The help doesn't say
     * what brackets without a tag do: no warning.
     * @param {RegExpExecArray} match
     * @returns {{key: string, message: string} | null | undefined} undefined: nothing is wrong.
     */
    function exactMatchProblem(match) {
        const [, content, tag] = match;
        const isForeign = /[^\s(]$/.test(match.input.slice(0, match.index)) || /^(?:m[hj]\s|[a-z]{2,3}\s*=)/i.test(content)
            || tag?.toLowerCase() === 'lim' || (!tag && isPubmedTag(content));
        if (isForeign) {
            return null;
        }
        return !tag || ichushiExactTags.has(tag.toUpperCase()) ? undefined : {
            key: 'exact-match',
            message: 'In Ichushi-Web, [ ] searches for an exact match only with /AU, /FAU, /LAU, /IN, /JN, /SP or /PN, '
                + 'for example [山田太郎]/AU.',
        };
    }

    /**
     * What is wrong with a tag after a slash: 糖尿病/TH.
     * @param {string} tag
     * @returns {{key: string, message: string} | null}
     */
    function ichushiTagProblem(tag) {
        // The help doesn't say whether tags can be combined (/TI,AB) or in lower case: no warning.
        if (tag.split(',').every((code) => ichushiTags.has(code.toUpperCase()))) {
            return null;
        }
        return {
            key: 'field-tag',
            message: `“/${tag}” is not a field tag in Ichushi-Web. Check the spelling, for example 糖尿病/TH or 糖尿病/TA, `
                + 'or put a term with a slash in quotes: "Th1/Th2".',
        };
    }

    /**
     * Ichushi-Web's own syntax in a query for it, and what is wrong with it. What its help doesn't decide is no problem.
     * @param {string} masked The masked query.
     * @returns {IchushiPart[]}
     */
    function ichushiSyntax(masked) {
        /** @type {IchushiPart[]} */
        const parts = [];
        let rest = masked;
        /** @type {(re: RegExp, problemOf: (match: RegExpExecArray) => IchushiPart['problem']) => void} */
        const take = (re, problemOf) => {
            // Null: not Ichushi-Web's syntax after all. Each pass skips what an earlier one took.
            const found = [...rest.matchAll(re)].flatMap((match) => {
                const problem = problemOf(match);
                return problem === null ? [] : [{start: match.index, end: match.index + match[0].length, problem}];
            });
            parts.push(...found);
            rest = blankParts(rest, found);
        };
        take(/(?<![^\s(])([A-Za-z]{2,4})(\s*)=(\s*)[^\s()]*/g, ([, code, before, after]) => {
            if (!ichushiLimits.has(code.toUpperCase())) {
                return null;
            }
            return before || after ? {
                key: 'limit-space', message: `Write ${code}= without spaces around the =, for example PT=原著論文,総説.`,
            } : undefined;
        });
        take(/\[([^[\]]*)\](?:\/([A-Za-z]+))?/g, exactMatchProblem);
        take(/(?<![^\s(])10\.\d+\/[^\s"()]*\/DOI(?![^\s)])/gi, () => ({
            key: 'doi-quotes', message: 'Put a DOI in quotes, because it has a slash in it: "10.1000/abc"/DOI.',
        }));
        take(/\s+\/\s*([A-Z]{2,3})(?![^\s)])|\/\s+([A-Z]{2,3})(?![^\s)])/g, (match) =>
            (ichushiTags.has(match[1] ?? match[2]) ? {
                key: 'tag-space', message: 'Write a field tag without spaces around the slash, for example 糖尿病/TH.',
            } : null));
        // Embase's /exp, /lim and the like, Ovid's /freq=3 and NEAR/3 are left to the checks for other databases' syntax.
        take(/(?<![\s(]|\b(?:NEAR|NEXT|PRE|W))\/(?!(?:exp|de|mj|lim|freq=\d*)(?![^\s)]))([^\s()/]+)/gi, ([, tag]) =>
            ichushiTagProblem(tag) ?? undefined);
        return parts;
    }

    /**
     * The findings of the database checks for a query (see above); none without a database.
     * @param {string} query
     * @param {string | null | undefined} databaseId
     * @param {Array<{start: number, end: number}>} [references] Of the references to other items.
     * @returns {DatabaseFinding[]}
     */
    function findings(query, databaseId, references = []) {
        const database = byId(databaseId);
        if (!database || !query.trim()) {
            return [];
        }
        /** @type {Map<string, DatabaseFinding>} */
        const found = new Map();
        /** @type {AddFinding} */
        const addFinding = (key, text, at) => {
            if (found.has(key)) {
                /** @type {DatabaseFinding} */ (found.get(key)).count++;
            } else {
                found.set(key, {key, text, at, count: 1});
            }
        };
        const masked = blankParts(maskQuotes(query), references);
        // Scopus writes exclusion as AND NOT; the other databases as NOT.
        if (database.notOp === 'AND NOT') {
            checkLoneNot(query, masked, addFinding);
        } else if (!database.andNotUnknown) {
            checkAndNot(query, masked, database, addFinding);
        }
        if (database.upperOps) {
            checkOperatorCase(query, masked, addFinding);
        }
        // Ichushi-Web's syntax looks like that of others (PT=, "…"/TI), so it is taken out before the rest is searched.
        const ichushiParts = database.id === 'ichushi' ? ichushiSyntax(masked) : [];
        ichushiParts.forEach(({start, end, problem}) => {
            if (problem) {
                addFinding(problem.key, problem.message, spot(query, start, end - start));
            }
        });
        const spans = syntaxSpans(blankParts(masked, ichushiParts));
        spans.forEach((span) => checkSpan(query, span, database, addFinding));
        operatorsWithoutNumber(masked, database).forEach(({position, length, message}) =>
            addFinding('prox-number', message, spot(query, position, length)));
        if (database.needsTag) {
            checkFieldTagPresent(query, spans, references, addFinding);
        }
        return [...found.values()];
    }

    return {databases, byId, referencePrefix, operators, halfWidth, findings};
})();
