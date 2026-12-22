// Code-quality metrics per function of our own scripts (site/scripts/, without third-party/), read with the
// TypeScript parser: it runs none of the code. Used by tools/code-quality/report.mjs (npm run code-quality, skill
// /.code-quality) and tested by unit/code-quality.test.js.
//
// What is measured: every named function (a function declaration, a method, a getter or setter, a constructor, or
// a function or arrow function assigned to a variable or a property), and `(module)`, a module's top-level code. An
// anonymous function (a callback, an IIFE) is no function of its own: it counts for the function it is written in,
// one level deeper. A named function inside another is measured on its own and adds nothing to the outer one.
//
// The metrics:
//   - cognitive (SonarSource, "Cognitive Complexity", 2017): `if`, `?:`, `switch`, every loop and `catch` add 1,
//     plus 1 for each level of nesting they sit in; `else` and `else if` add 1; each run of the same logical
//     operator (`a && b && c` is one run, `a && b || c` two) adds 1, as does a `break` or `continue` to a label.
//     Nesting grows inside `if`, `else`, `?:`, `switch`, loops, `catch` and anonymous functions.
//   - cyclomatic (McCabe, 1976): the number of independent paths, 1 plus one for each `if`, `?:`, loop, `case`,
//     `catch`, `&&`, `||` and `??` (also `&&=`, `||=`, `??=`).
//   - npath (Nejmeh, 1988, as PMD counts it): the number of acyclic paths. Statements in a row multiply; `if` is
//     its branches added (a missing `else` is 1) plus its condition's logical operators; a loop is its body plus 1
//     plus its condition's operators; `switch` is its cases added (1 more without `default`); `?:` is like `if`;
//     `a && b` is 2. An anonymous function's paths multiply those of the statement it is in.
//   - nesting: the deepest stack of `if`s (an `else if` stays at the level of its `if`), loops, `switch`es,
//     `catch`es and anonymous functions.
//   - exits: each `return` and `throw` of the function itself (not of its callbacks), plus 1 if it can finish
//     normally (reach its end). An arrow function with an expression body has 1.

import ts from 'typescript';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative, sep} from 'node:path';

// Above these, a function is reported: SonarSource's default for cognitive complexity, McCabe's 10, PMD's NPath
// threshold, and the defaults of common linters for nesting depth and number of returns.
export const limits = {cognitive: 15, cyclomatic: 10, npath: 200, nesting: 4, exits: 4};

/** @typedef {keyof typeof limits} MetricName */

/** The names of the metrics, in the order they are reported. @type {MetricName[]} */
export const metricNames = ['cognitive', 'cyclomatic', 'npath', 'nesting', 'exits'];

/**
 * A function as this file measures it: a node that has parameters and (mostly) a body.
 * @typedef {ts.FunctionDeclaration | ts.MethodDeclaration | ts.FunctionExpression | ts.ArrowFunction
 *     | ts.GetAccessorDeclaration | ts.SetAccessorDeclaration | ts.ConstructorDeclaration} FunctionNode
 */
/** What is measured: a function, or a module's top-level code (its source file). @typedef {ts.SourceFile | FunctionNode} Unit */
/** The value of each metric. @typedef {Record<MetricName, number>} Metrics */
/**
 * The metrics of one function, with where it is: its file, its qualified name, its first line and its length.
 * @typedef {{file: string, name: string, line: number, lines: number} & Metrics} FunctionMetrics
 */

const K = ts.SyntaxKind;
const logicalOperators = new Set([K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken]);
const logicalAssignments = new Set([K.AmpersandAmpersandEqualsToken, K.BarBarEqualsToken,
    K.QuestionQuestionEqualsToken]);

const isFunction = (/** @type {ts.Node} */ node) => ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)
    || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node) || ts.isConstructorDeclaration(node);

const isLoop = (/** @type {ts.Node} */ node) => ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node)
    || ts.isWhileStatement(node) || ts.isDoStatement(node);

/**
 * @param {ts.Node} node
 * @returns {node is ts.BinaryExpression}
 */
const isLogical = (node) => ts.isBinaryExpression(node)
    && (logicalOperators.has(node.operatorToken.kind) || logicalAssignments.has(node.operatorToken.kind));

/** @param {ts.Node} node */
function skipParentheses(node) {
    let up = node.parent;
    while (up && ts.isParenthesizedExpression(up)) {
        up = up.parent;
    }
    return up;
}

/**
 * The name of a function, or null if it is anonymous.
 * @param {FunctionNode} node
 * @returns {string | null}
 */
function nameOf(node) {
    if (ts.isConstructorDeclaration(node)) {
        return 'constructor';
    }
    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isGetAccessorDeclaration(node)
        || ts.isSetAccessorDeclaration(node)) {
        return node.name ? node.name.getText() : null;
    }
    const parent = node.parent;
    if ((ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent))
        && parent.initializer === node) {
        return parent.name.getText();
    }
    if (ts.isBinaryExpression(parent) && parent.right === node && parent.operatorToken.kind === K.EqualsToken) {
        return parent.left.getText();
    }
    if (ts.isFunctionExpression(node) && node.name) {
        return node.name.getText();
    }
    return null;
}

const isNamedFunction = (/** @type {ts.Node} */ node) => isFunction(node) && nameOf(node) !== null;

/**
 * `const X = (() => {…})()`: the variable the result of an anonymous IIFE is assigned to.
 * @param {ts.Node} node
 */
function iifeHolder(node) {
    const call = skipParentheses(node);
    if (!call || !ts.isCallExpression(call)) {
        return null;
    }
    /** @type {ts.Expression} */
    let callee = call.expression;
    while (ts.isParenthesizedExpression(callee)) {
        callee = callee.expression;
    }
    const holder = callee === node ? skipParentheses(call) : null;
    return holder && ts.isVariableDeclaration(holder) ? holder.name.getText() : null;
}

/**
 * A function's name with the names it sits in: `MedsyntaxProtocol.post`, `extract.walk`.
 * @param {FunctionNode} node
 */
function qualifiedName(node) {
    const parts = [nameOf(node)];
    for (let up = node.parent; up && !ts.isSourceFile(up); up = up.parent) {
        /** @type {string | null} */
        let part = null;
        if (isFunction(up)) {
            part = nameOf(up) ?? iifeHolder(up);
        } else if (ts.isObjectLiteralExpression(up) && (ts.isVariableDeclaration(up.parent)
            || ts.isPropertyAssignment(up.parent)) && up.parent.initializer === up) {
            part = up.parent.name.getText();
        } else if ((ts.isClassDeclaration(up) || ts.isClassExpression(up)) && up.name) {
            part = up.name.getText();
        }
        if (part && part !== parts[0]) {
            parts.unshift(part);
        }
    }
    return parts.join('.');
}

// --- Cognitive, cyclomatic, nesting and exits: one walk over a function's own code

/** @param {Unit} unit */
function walkMetrics(unit) {
    const m = {cognitive: 0, cyclomatic: 1, nesting: 0, exits: 0};

    /**
     * nest: SonarSource's nesting level; depth: the stack for the nesting metric; inLambda: inside a callback.
     * @param {ts.Node} node
     * @param {number} nest
     * @param {number} depth
     * @param {boolean} inLambda
     */
    function walk(node, nest, depth, inLambda) {
        if (isFunction(node)) {
            if (isNamedFunction(node)) {
                return;
            }
            m.nesting = Math.max(m.nesting, depth + 1);
            ts.forEachChild(node, (child) => walk(child, nest + 1, depth + 1, true));
            return;
        }
        if (ts.isIfStatement(node)) {
            walkIf(node, nest, depth, inLambda, false);
            return;
        }
        if (isLoop(node) || ts.isSwitchStatement(node) || ts.isCatchClause(node)) {
            m.cognitive += 1 + nest;
            m.nesting = Math.max(m.nesting, depth + 1);
            if (isLoop(node) || ts.isCatchClause(node)) {
                m.cyclomatic += 1;
            } else {
                m.cyclomatic += node.caseBlock.clauses.filter((clause) => ts.isCaseClause(clause)).length;
            }
            // A loop's head and a switch's expression sit at the outer level; its body one deeper.
            const body = ts.isCatchClause(node) ? node.block : ts.isSwitchStatement(node) ? node.caseBlock
                : node.statement;
            ts.forEachChild(node, (child) => child === body
                ? walk(child, nest + 1, depth + 1, inLambda) : walk(child, nest, depth, inLambda));
            return;
        }
        if (ts.isConditionalExpression(node)) {
            m.cognitive += 1 + nest;
            m.cyclomatic += 1;
            walk(node.condition, nest, depth, inLambda);
            walk(node.whenTrue, nest + 1, depth, inLambda);
            walk(node.whenFalse, nest + 1, depth, inLambda);
            return;
        }
        if (isLogical(node)) {
            m.cyclomatic += 1;
            const up = skipParentheses(node);
            if (!(up && ts.isBinaryExpression(up) && up.operatorToken.kind === node.operatorToken.kind)) {
                m.cognitive += 1;
            }
        }
        if ((ts.isBreakStatement(node) || ts.isContinueStatement(node)) && node.label) {
            m.cognitive += 1;
        }
        if ((ts.isReturnStatement(node) || ts.isThrowStatement(node)) && !inLambda) {
            m.exits += 1;
        }
        ts.forEachChild(node, (child) => walk(child, nest, depth, inLambda));
    }

    /**
     * @param {ts.IfStatement} node
     * @param {number} nest
     * @param {number} depth
     * @param {boolean} inLambda
     * @param {boolean} isElseIf
     */
    function walkIf(node, nest, depth, inLambda, isElseIf) {
        m.cognitive += isElseIf ? 1 : 1 + nest;
        m.cyclomatic += 1;
        m.nesting = Math.max(m.nesting, depth + 1);
        walk(node.expression, nest, depth, inLambda);
        walk(node.thenStatement, nest + 1, depth + 1, inLambda);
        if (node.elseStatement && ts.isIfStatement(node.elseStatement)) {
            walkIf(node.elseStatement, nest, depth, inLambda, true);
        } else if (node.elseStatement) {
            m.cognitive += 1;
            walk(node.elseStatement, nest + 1, depth + 1, inLambda);
        }
    }

    if (ts.isSourceFile(unit)) {
        unit.statements.forEach((statement) => walk(statement, 0, 0, false));
        m.exits += 1;
    } else {
        unit.parameters.forEach((parameter) => walk(parameter, 0, 0, false));
        if (unit.body) {
            walk(unit.body, 0, 0, false);
        }
        if (!unit.body || !ts.isBlock(unit.body) || !alwaysEnds(unit.body)) {
            m.exits += 1;
        }
    }
    return m;
}

// --- Exits: whether a statement never finishes normally (it always returns or throws)

// Whether a `break` in node leaves node itself: an unlabelled one that isn't inside a loop or switch of its own, or
// one to a label that isn't inside node.
/** @param {ts.Node} node */
function containsBreak(node) {
    /** @type {Set<string>} */
    const innerLabels = new Set();
    (function collect(/** @type {ts.Node} */ n) {
        if (isFunction(n)) {
            return;
        }
        if (ts.isLabeledStatement(n)) {
            innerLabels.add(n.label.text);
        }
        ts.forEachChild(n, collect);
    })(node);
    let found = false;
    (function look(/** @type {ts.Node} */ n, /** @type {boolean} */ inner) {
        if (found || isFunction(n)) {
            return;
        }
        if (ts.isBreakStatement(n)) {
            found = n.label ? !innerLabels.has(n.label.text) : !inner;
            return;
        }
        const nested = inner || isLoop(n) || ts.isSwitchStatement(n);
        ts.forEachChild(n, (child) => look(child, nested));
    })(node, false);
    return found;
}

// A condition that is always true: `true` or a number other than 0.
const alwaysTrue = (/** @type {ts.Expression | undefined} */ node) => !node || node.kind === K.TrueKeyword
    || (ts.isNumericLiteral(node) && Number(node.text) !== 0);

/**
 * @param {ts.Node | undefined} node
 * @returns {boolean}
 */
function alwaysEnds(node) {
    if (!node) {
        return false;
    }
    if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) {
        return true;
    }
    if (ts.isBlock(node)) {
        return node.statements.some(alwaysEnds);
    }
    if (ts.isIfStatement(node)) {
        return Boolean(node.elseStatement) && alwaysEnds(node.thenStatement) && alwaysEnds(node.elseStatement);
    }
    if (ts.isTryStatement(node)) {
        return (alwaysEnds(node.tryBlock) && (!node.catchClause || alwaysEnds(node.catchClause.block)))
            || alwaysEnds(node.finallyBlock);
    }
    if (ts.isSwitchStatement(node)) {
        const clauses = node.caseBlock.clauses;
        return clauses.some((clause) => ts.isDefaultClause(clause))
            && !clauses.some((clause) => clause.statements.some(containsBreak))
            && clauses.every((clause) => clause.statements.length === 0 || clause.statements.some(alwaysEnds));
    }
    if (ts.isLabeledStatement(node)) {
        return alwaysEnds(node.statement);
    }
    if (ts.isDoStatement(node) && alwaysEnds(node.statement) && !containsBreak(node.statement)) {
        return true; // its body runs at least once
    }
    const endless = (ts.isForStatement(node) && alwaysTrue(node.condition))
        || ((ts.isWhileStatement(node) || ts.isDoStatement(node)) && alwaysTrue(node.expression));
    return endless && !containsBreak(node.statement);
}

// --- NPath

/** @param {Unit} unit */
function npathOf(unit) {
    /**
     * The paths through an expression (or any node that isn't a statement handled below).
     * @param {ts.Node | undefined} node
     * @returns {number}
     */
    function expression(node) {
        if (!node) {
            return 1;
        }
        if (isFunction(node)) {
            if (isNamedFunction(node)) {
                return 1;
            }
            // An anonymous function (a function expression or an arrow function) always has a body.
            const body = /** @type {ts.ConciseBody} */ (node.body);
            return ts.isBlock(body) ? statement(body) : expression(body);
        }
        if (ts.isConditionalExpression(node)) {
            return condition(node.condition) + expression(node.whenTrue) + expression(node.whenFalse);
        }
        if (isLogical(node)) {
            return expression(node.left) + expression(node.right);
        }
        if (isStatement(node)) {
            return statement(node);
        }
        let paths = 1;
        ts.forEachChild(node, (child) => {
            paths *= expression(child);
        });
        return paths;
    }

    // What a condition adds: its logical operators (and the paths of anything else in it).
    const condition = (/** @type {ts.Expression | undefined} */ node) => (node ? expression(node) - 1 : 0);

    const sequence = (/** @type {ts.NodeArray<ts.Statement>} */ statements) => statements.reduce((paths, s) => paths * statement(s), 1);

    /** @param {ts.Node} node */
    function isStatement(node) {
        return ts.isBlock(node) || ts.isIfStatement(node) || isLoop(node) || ts.isSwitchStatement(node)
            || ts.isTryStatement(node) || ts.isLabeledStatement(node);
    }

    /**
     * @param {ts.Node} node
     * @returns {number}
     */
    function statement(node) {
        if (ts.isBlock(node)) {
            return sequence(node.statements);
        }
        if (ts.isIfStatement(node)) {
            return condition(node.expression) + statement(node.thenStatement)
                + (node.elseStatement ? statement(node.elseStatement) : 1);
        }
        if (ts.isForStatement(node)) {
            return expression(node.initializer) * (condition(node.condition) + statement(node.statement) + 1);
        }
        if (ts.isForInStatement(node) || ts.isForOfStatement(node)) {
            return expression(node.expression) * (statement(node.statement) + 1);
        }
        if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
            return condition(node.expression) + statement(node.statement) + 1;
        }
        if (ts.isSwitchStatement(node)) {
            const clauses = node.caseBlock.clauses;
            const hasDefault = clauses.some((clause) => ts.isDefaultClause(clause));
            return condition(node.expression)
                + clauses.reduce((paths, clause) => paths + sequence(clause.statements), 0) + (hasDefault ? 0 : 1);
        }
        if (ts.isTryStatement(node)) {
            return (statement(node.tryBlock) + (node.catchClause ? statement(node.catchClause.block) : 0))
                * (node.finallyBlock ? statement(node.finallyBlock) : 1);
        }
        if (ts.isLabeledStatement(node)) {
            return statement(node.statement);
        }
        if (isNamedFunction(node)) {
            return 1;
        }
        let paths = 1;
        ts.forEachChild(node, (child) => {
            paths *= expression(child);
        });
        return paths;
    }

    if (ts.isSourceFile(unit)) {
        return sequence(unit.statements);
    }
    const parameters = unit.parameters.reduce((paths, p) => paths * expression(p), 1);
    if (!unit.body) {
        return parameters;
    }
    return parameters * (ts.isBlock(unit.body) ? statement(unit.body) : expression(unit.body));
}

// --- Files and folders

// The metrics of every function in one script: [{file, name, line, lines, cognitive, cyclomatic, npath, nesting,
// exits}], `(module)` first, then in the order they are written.
/**
 * The metrics of every function in one script.
 * @param {string} text
 * @param {string} [file]
 * @returns {FunctionMetrics[]}
 */
export function measureSource(text, file = 'script.js') {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const lineOf = (/** @type {number} */ pos) => source.getLineAndCharacterOfPosition(pos).line + 1;
    /** @type {Unit[]} */
    const units = [source];
    (function find(/** @type {ts.Node} */ node) {
        if (isNamedFunction(node)) {
            units.push(/** @type {FunctionNode} */ (node));
        }
        ts.forEachChild(node, find);
    })(source);
    return units.map((unit) => {
        const isModule = ts.isSourceFile(unit);
        const line = isModule ? 1 : lineOf(unit.getStart(source));
        return {
            file,
            name: isModule ? '(module)' : qualifiedName(unit),
            line,
            lines: isModule ? source.getLineAndCharacterOfPosition(source.end).line + 1 : lineOf(unit.end) - line + 1,
            ...walkMetrics(unit),
            npath: npathOf(unit),
        };
    });
}

/**
 * The metrics of every .js file under root, but not under the folders in ignore (paths relative to root).
 * @param {string} root
 * @param {{ignore?: string[]}} [options]
 * @returns {FunctionMetrics[]}
 */
export function measureFolder(root, {ignore = ['third-party']} = {}) {
    /** @type {FunctionMetrics[]} */
    const results = [];
    (function walk(/** @type {string} */ dir) {
        for (const name of readdirSync(dir).sort()) {
            const path = join(dir, name);
            const rel = relative(root, path).split(sep).join('/');
            if (ignore.some((prefix) => rel === prefix || rel.startsWith(prefix + '/'))) {
                continue;
            }
            if (statSync(path).isDirectory()) {
                walk(path);
            } else if (name.endsWith('.js') || name.endsWith('.mjs')) {
                results.push(...measureSource(readFileSync(path, 'utf8'), rel));
            }
        }
    })(root);
    return results;
}

/**
 * Per metric: total, mean, median, max and how many functions are over its limit.
 * @param {Metrics[]} functions
 * @returns {Record<MetricName, {total: number, mean: number, median: number, max: number, overLimit: number}>}
 */
export function summarise(functions) {
    return /** @type {ReturnType<typeof summarise>} */ (Object.fromEntries(metricNames.map((metric) => {
        const values = functions.map((f) => f[metric]).sort((a, b) => a - b);
        const total = values.reduce((sum, v) => sum + v, 0);
        const middle = Math.floor(values.length / 2);
        const median = values.length === 0 ? 0
            : values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
        return [metric, {total, mean: values.length ? total / values.length : 0, median,
            max: values.at(-1) ?? 0, overLimit: values.filter((v) => v > limits[metric]).length}];
    })));
}

/**
 * The functions over at least one limit, with the metrics they are over, worst cognitive complexity first.
 * @template {Metrics} F
 * @param {F[]} functions
 * @returns {(F & {over: MetricName[]})[]}
 */
export function overLimits(functions) {
    return functions
        .map((f) => ({...f, over: metricNames.filter((metric) => f[metric] > limits[metric])}))
        .filter((f) => f.over.length > 0)
        .sort((a, b) => b.cognitive - a.cognitive || b.npath - a.npath);
}
