# Ichushi-Web in the WORKSPACE

Ichushi-Web (医中誌Web) is the main Japanese medical literature database. It is a choice in the WORKSPACE's database dropdown, marked **experimental**: the rules come from its official help, and nobody has tried them in Ichushi-Web itself, which needs a subscription.

The guiding rule: **a warning only where the help is explicit.** What the help leaves open gets no warning.

## Decisions

| Topic | Decision |
|---|---|
| Scope | The WORKSPACE only: checks and drawing. The EDITOR opened directly has no database choice and doesn't change. |
| Full-width characters | Full-width syntax becomes half-width, the form the help recommends. Silently, when an action is finished: leaving the query box, accepting a scope edit, loading an item, choosing Ichushi-Web. Never while typing, because that breaks off a Japanese input method. |
| Brackets and quotes | `（ ）` and `＂` are converted too. Text in quotes, double or single, and the search terms stay as they are. A tag or limit with spaces around its sign is converted too, and then gets the warning about the spaces. |
| A space, `*`, `+`, `-` | Drawn as AND, and as AND, OR, NOT. The symbols only with a space on both sides, so `貧血-再生不良性/TH` stays one term. |
| Look of a space that means AND | A lighter AND. The word is only in the styles: copying, links and scope edits keep the space. |
| AND and OR mixed without brackets | These operators count for that warning. Ichushi-Web works from left to right, without precedence, so a hidden AND can surprise. |
| Experimental | "Ichushi-Web (experimental)" in the dropdown. Its tooltip and description say that it is work in progress. Export files have the plain name, so they keep importing when the mark goes. |
| Language | English, with Japanese examples. |

## Syntax

| Part | Form | Example |
|---|---|---|
| Field tag | `term/TAG`, no space around the slash. Without a tag: `/TH or /AL` | `糖尿病/TH` |
| Field tags | TH MTH AU FAU LAU IN JN IS PN TI AB TA SP RD UI DOI AL | |
| Limit | `TAG=value`, values separated by commas, no space around `=` | `PT=原著論文,総説` |
| Limits | FT VFT FTF PJ AB PT SB LA DT VO IP PG CK SH RD DATA PDAT IDAT | |
| Subject heading | `/TH` with narrower terms, `@…/TH` without, `/MTH` as major topic | `@高血圧/TH` |
| Subheading | `term;subheading/TH`, or the limit `SH=` | `高血圧;薬物療法/TH` |
| Phrase, or a term with a slash, space or symbol | Double quotes | `"Th1/Th2"/TA` |
| DOI | Always in quotes | `"10.1000/abc"/DOI` |
| Exact match | `[term]/TAG`, only with AU FAU LAU IN JN SP PN | `[山田太郎]/AU` |
| Operators | `and` `or` `not` in any case, or `*` `+` `-`, with spaces. A space alone means AND | `PT=総説 CK=ヒト` |
| Earlier search line | `#` and its number | `#1 and #2` |

## What gets a warning

- A field tag that isn't in the list. A term with a slash that isn't in quotes looks the same, so the message mentions both.
- A space before or after the slash of a tag or the `=` of a limit.
- `[ ]` with a tag that has no exact match.
- A DOI without quotes.
- The syntax of another database, such as `[tiab]`, `:ti,ab` or `adj3`.

In the other databases, `/MTH`, `/TA`, `/AL`, `/FAU` and `/LAU` in capitals are reported as Ichushi-Web syntax. `/TH` only after a Japanese character, because it is also the MeSH subheading for therapy (`exp Pain/TH` in Ovid). Limits such as `PT=` aren't, because Web of Science has the same form.

## Open questions

The help pages read don't answer these. To try in Ichushi-Web when someone with access can help:

- Do full-width brackets `（ ）` and double quotes `＂` work?
- Can a tag follow a bracketed group, `(糖尿病 or 高血圧)/TI`?
- Can tags be combined, `糖尿病/TI,AB`?
- Do tags in lower case work, `糖尿病/th`?
- Is there any wildcard, and what does `*` in a word do?
- Is `and not` accepted? It gets no warning, and is drawn as one operator. Every other database that writes `not` warns.
- What does `[ ]` without a tag do? It gets no warning.
- Which of these are headings in the thesaurus: 申し送り, コミュニケーション, 多職種連携, 患者安全? The example searches (`site/scripts/workspace/examples.js`) search for them as text until that is known.
- Did the version of 2022, or the changes of December 2025, change the syntax?

Once these are answered and a few real strategies have been tried, the experimental mark can go (`experimental` in `site/scripts/databases.js`).

## Where it is in the code

- `site/scripts/databases.js`: the entry `ichushi`, its checks (`ichushiSyntax`), and what the clean-up (`halfWidth`) and the visualisation (`operators`) need.
- `site/scripts/core/clean-query.js`: full-width to half-width (`narrowSyntax`).
- `site/scripts/core/tokenizer.js`: the symbols, and the AND that is only a space (`implicit`).
- `site/scripts/editor/item-database.js`: cleans up the query when Ichushi-Web is chosen.
- `site/iframe.css`: the lighter AND (`.boolean.implicit`).

## Sources

The official help, read on 1 January 2027 (in Japanese):

- [Search tags](https://help.jamas.or.jp/houjin/ascFieldTag.html): field tags, limits, subheadings, `@`
- [Writing a search](https://help.jamas.or.jp/houjin/ascCreate.html): operators, order, brackets, search line numbers
- [Input rules](https://help.jamas.or.jp/houjin/asbRule.html): quotes, exact match
- [Fields](https://help.jamas.or.jp/houjin/asfField.html) and [limits](https://help.jamas.or.jp/houjin/asfLimit.html)
