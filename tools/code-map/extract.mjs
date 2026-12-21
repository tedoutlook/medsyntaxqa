// Reads our own scripts (site/scripts/, without third-party/) with the TypeScript compiler and returns the code map
// as plain data: modules, functions with their signatures, every call with the arguments at its call site, the
// imports, the messages and direct calls between the WORKSPACE and its items, and the findings for refactoring.
// Used by tools/code-map/build.mjs (npm run code-map) and tested by unit/code-map.test.js. Reads the code only: it
// runs none of it, except the two lists of names in infra/protocol.js and infra/direct-calls.js.
//
// What is a node:
//   - a named function: a function declaration, an object method, or a function or arrow function assigned to a
//     variable or a property (`const save = () => …`, `{post: function () …}`).
//   - `(module)`: a module's top-level code, with the bodies of IIFEs at its top level.
//   - a grey leaf for what isn't ours: a browser API (`Window.addEventListener`), a JavaScript built-in
//     (`Array.map`), jQuery (`$().val`), LZString, iframe-resizer.
// An anonymous callback is no node: its calls count as calls of the function that registers it, labelled with what
// starts it (`via`: an event such as `click`, `message itemState`, `timer`).
//
// Edge kinds: `call` (a call), `ref` (a function passed or stored as a value, e.g. to addEventListener or
// setTimeout), `message` (a protocol message: from the function whose code names its type to the function that
// handles it on the other page), `direct` (a direct call through infra/direct-calls.js, from the caller to what the
// other page offered), `guess` (a call the compiler can't follow, matched by its method name to our functions of
// that name). An edge keeps its call sites: line, arguments, via.

import ts from 'typescript';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative, resolve as absolutePath, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

// Layers, from low to high. A module may import or call its own layer and the layers below it, not above. `editor`
// and `workspace` are two pages: neither may reach into the other except by messages and direct calls.
export const defaultLayers = {
    order: ['domain', 'infra', 'ui', 'hosts', 'page'],
    of(file) {
        const folder = file.includes('/') ? file.split('/')[0] : '';
        return {core: 'domain', '': 'domain', infra: 'infra', ui: 'ui', hosts: 'hosts', editor: 'page',
            workspace: 'page'}[folder] ?? 'page';
    },
};

const jqueryEvents = new Set(['click', 'dblclick', 'mouseleave', 'mouseenter', 'mouseover', 'mouseout', 'keydown',
    'keyup', 'keypress', 'focus', 'blur', 'change', 'input', 'submit', 'scroll', 'resize']);

function listScripts(root, ignore) {
    const files = [];
    (function walk(dir) {
        for (const name of readdirSync(dir).sort()) {
            const path = join(dir, name);
            const rel = relative(root, path).split(sep).join('/');
            if (ignore.some((prefix) => rel === prefix || rel.startsWith(prefix + '/'))) {
                continue;
            }
            if (statSync(path).isDirectory()) {
                walk(path);
            } else if (name.endsWith('.js')) {
                files.push(path);
            }
        }
    })(root);
    return files;
}

// The names in a module's exported object, e.g. MedsyntaxProtocol.toItem, read by importing the module.
async function namesFrom(root, file, exportName, keys) {
    const module = await import(pathToFileURL(join(root, file)).href);
    const object = module[exportName];
    return Object.fromEntries(keys.map((key) => {
        const value = object?.[key];
        return [key, new Set(Array.isArray(value) ? value : Object.keys(value ?? {}))];
    }));
}

// What tests read of our modules through withModule(where, '<module>', '({a, b: c}) => …') (playwright/helpers.ts):
// {file, names, test, line} per call, with the module a string literal or a const holding one in the same file, and
// the names those of the destructured first parameter. Other calls (a module name built at run time) are skipped.
function testUsesIn(dirs) {
    const uses = [];
    for (const dir of dirs) {
        const base = dirname(absolutePath(dir));
        const files = [];
        (function walk(folder) {
            for (const name of readdirSync(folder).sort()) {
                const path = join(folder, name);
                if (statSync(path).isDirectory()) {
                    walk(path);
                } else if (/\.(ts|js|mjs)$/.test(name)) {
                    files.push(path);
                }
            }
        })(absolutePath(dir));
        for (const path of files) {
            const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ESNext, true);
            const constants = new Map(); // name -> string of a const in this file
            const text = (node) => node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
                ? node.text : ts.isTemplateExpression(node) ? node.head.text
                : ts.isIdentifier(node) ? constants.get(node.text) : undefined);
            (function visit(node) {
                if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer
                    && (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))
                    && node.parent.flags & ts.NodeFlags.Const) {
                    constants.set(node.name.text, node.initializer.text);
                }
                if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
                    && node.expression.text === 'withModule' && node.arguments.length === 3) {
                    const file = text(node.arguments[1]);
                    const pattern = /^\s*(?:async\s*)?\(\s*\{([^}]*)\}/.exec(text(node.arguments[2]) ?? '');
                    if (file && pattern) {
                        const names = pattern[1].split(',').map((part) => part.split(/[:=]/)[0].trim()).filter(Boolean);
                        uses.push({file, names, test: relative(base, path).split(sep).join('/'),
                            line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1});
                    }
                }
                ts.forEachChild(node, visit);
            })(source);
        }
    }
    return uses;
}

export async function extract({
    root,
    ignore = ['third-party'],
    itemEntry = 'editor/main.js',
    workspaceEntry = 'workspace/main.js',
    protocol = {file: 'infra/protocol.js', name: 'MedsyntaxProtocol'},
    directCalls = {file: 'infra/direct-calls.js', name: 'MedsyntaxDirectCalls'},
    timingMarks = 'infra/timing-marks.js',
    layers = defaultLayers,
    testDirs = [],
} = {}) {
    // Absolute, as TypeScript names the files it finds through imports: with a relative root, `ours` and `fileOf`
    // would match only some of them, and the findings would be wrong without an error.
    root = absolutePath(root);
    const paths = listScripts(root, ignore);
    const program = ts.createProgram(paths, {
        allowJs: true, checkJs: true, noEmit: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'], types: [],
        skipLibCheck: true,
    });
    const checker = program.getTypeChecker();
    const fileOf = (sourceFile) => relative(root, sourceFile.fileName).split(sep).join('/');
    const ours = program.getSourceFiles().filter((sf) => paths.includes(sf.fileName.split('/').join(sep))
        || paths.map((p) => p.split(sep).join('/')).includes(sf.fileName));

    const {toWorkspace, toItem} = await namesFrom(root, protocol.file, protocol.name, ['toWorkspace', 'toItem']);
    const {itemCalls, workspaceCalls} =
        await namesFrom(root, directCalls.file, directCalls.name, ['itemCalls', 'workspaceCalls']);

    const modules = new Map();   // file -> {file, folder, layer, lines, functions: [], side}
    const nodes = new Map();     // id -> node
    const nodeOfDeclaration = new Map(); // ts node -> id
    const edges = new Map();     // from|to|kind -> {from, to, kind, sites: []}
    const imports = [];          // {from, to, names}
    const unresolved = [];       // {from, line, text, reason}
    const exportsOf = new Map(); // file -> Set of exported names
    const importedNames = new Map(); // file -> Set of names imported from it by others

    const line = (node) => node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const short = (text, max = 80) => {
        const flat = text.replace(/\s+/g, ' ').trim();
        return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
    };

    function addEdge(from, to, kind, site) {
        const key = from + '|' + to + '|' + kind;
        if (!edges.has(key)) {
            edges.set(key, {from, to, kind, sites: []});
        }
        if (site) {
            edges.get(key).sites.push(site);
        }
    }

    function leaf(id, label, group) {
        if (!nodes.has(id)) {
            nodes.set(id, {id, name: label, module: null, group, kind: 'leaf'});
        }
        return id;
    }

    // --- 1. Modules and their function nodes

    // The name of a function-like node, or null if it is anonymous (a callback).
    function functionName(node) {
        if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
            return node.name ? node.name.getText() : null;
        }
        if (ts.isFunctionExpression(node) || ts.isArrowFunction(node)) {
            const parent = node.parent;
            if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
                return parent.name.getText();
            }
            if (ts.isPropertyAssignment(parent) && parent.initializer === node) {
                return parent.name.getText();
            }
            if (ts.isBinaryExpression(parent) && parent.right === node
                && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
                return parent.left.getText();
            }
            if (ts.isFunctionExpression(node) && node.name) {
                return node.name.getText();
            }
        }
        return null;
    }

    const isFunctionLike = (node) => ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)
        || ts.isFunctionExpression(node) || ts.isArrowFunction(node);

    // An IIFE at the top level, `const X = (() => {…})()`: its body counts as top-level code, and its functions
    // are named X.name.
    function iifeName(node) {
        const call = node.parent?.kind === ts.SyntaxKind.ParenthesizedExpression ? node.parent.parent : node.parent;
        if (call && ts.isCallExpression(call) && (call.expression === node || call.expression === node.parent)) {
            const holder = call.parent;
            return ts.isVariableDeclaration(holder) ? holder.name.getText() : '';
        }
        return null;
    }

    function qualifiedName(node, name) {
        const parts = [name];
        for (let up = node.parent; up; up = up.parent) {
            if (isFunctionLike(up)) {
                const outer = functionName(up);
                if (outer) {
                    parts.unshift(outer);
                } else {
                    const iife = iifeName(up);
                    if (iife) {
                        parts.unshift(iife);
                    }
                }
            }
        }
        return parts.join('.');
    }

    function signatureOf(node) {
        try {
            const signature = checker.getSignatureFromDeclaration(node);
            if (signature) {
                const params = signature.getParameters().map((p) => {
                    const type = checker.typeToString(checker.getTypeOfSymbolAtLocation(p, node));
                    const declaration = p.valueDeclaration;
                    const optional = declaration && ts.isParameter(declaration) && declaration.initializer ? '?' : '';
                    return {name: p.getName(), type, optional: Boolean(optional)};
                });
                const returns = checker.typeToString(checker.getReturnTypeOfSignature(signature));
                return {params, returns};
            }
        } catch (error) {
            // Not every node has a signature; fall back to the parameter names.
        }
        return {params: (node.parameters ?? []).map((p) => ({name: p.name.getText(), type: 'any'})), returns: 'any'};
    }

    for (const sourceFile of ours) {
        const file = fileOf(sourceFile);
        const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
        modules.set(file, {
            file, folder, layer: layers.of(file), lines: sourceFile.getLineAndCharacterOfPosition(sourceFile.end).line,
            functions: [],
        });
        const topId = file + '::(module)';
        nodes.set(topId, {id: topId, name: '(module)', module: file, kind: 'module-code', line: 1,
            params: [], returns: 'void', events: []});
        modules.get(file).functions.push(topId);
        nodeOfDeclaration.set(sourceFile, topId);
        exportsOf.set(file, new Set());

        (function visit(node) {
            if (isFunctionLike(node)) {
                const name = functionName(node);
                if (name) {
                    const qualified = qualifiedName(node, name);
                    let id = file + '::' + qualified;
                    for (let n = 2; nodes.has(id); n++) {
                        id = file + '::' + qualified + '#' + n;
                    }
                    const {params, returns} = signatureOf(node);
                    nodes.set(id, {id, name: qualified, module: file, kind: 'function', line: line(node),
                        endLine: node.getSourceFile().getLineAndCharacterOfPosition(node.end).line + 1,
                        params, returns, events: [], exported: false});
                    modules.get(file).functions.push(id);
                    nodeOfDeclaration.set(node, id);
                }
            }
            ts.forEachChild(node, visit);
        })(sourceFile);

        // Exports
        for (const statement of sourceFile.statements) {
            const exported = ts.canHaveModifiers(statement)
                && ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
            if (!exported) {
                continue;
            }
            const names = ts.isVariableStatement(statement)
                ? statement.declarationList.declarations.map((d) => d.name.getText())
                : statement.name ? [statement.name.getText()] : [];
            for (const name of names) {
                exportsOf.get(file).add(name);
                const id = file + '::' + name;
                if (nodes.has(id)) {
                    nodes.get(id).exported = true;
                }
            }
        }
    }

    // --- 2. The node that owns a piece of code, and what starts it (via)

    function ownerOf(node) {
        for (let up = node.parent; up; up = up.parent) {
            if (nodeOfDeclaration.has(up)) {
                return nodeOfDeclaration.get(up);
            }
        }
        return null;
    }

    // What starts an anonymous callback: the event of addEventListener, jQuery's .click, onMessage's type, a timer.
    function trigger(callback) {
        const call = callback.parent;
        if (!call || !(ts.isCallExpression(call) || ts.isNewExpression(call))) {
            return null;
        }
        const callee = call.expression;
        const method = ts.isPropertyAccessExpression(callee) ? callee.name.getText() : callee.getText();
        const first = call.arguments?.[0];
        const literal = first && ts.isStringLiteralLike(first) ? first.text : null;
        if (method === 'addEventListener' || method === 'on' || method === 'one') {
            return literal;
        }
        if (/^on[A-Z]?\w*Message$|^onMessage$/.test(method)) {
            return 'message ' + (literal ?? '?');
        }
        if (jqueryEvents.has(method)) {
            return method;
        }
        if (method === 'setTimeout' || method === 'setInterval' || method === 'requestAnimationFrame') {
            return 'timer';
        }
        if (/Observer$/.test(method)) {
            return method;
        }
        return null;
    }

    function viaOf(node) {
        const labels = [];
        for (let up = node.parent; up && !nodeOfDeclaration.has(up); up = up.parent) {
            if ((ts.isArrowFunction(up) || ts.isFunctionExpression(up)) && !functionName(up)) {
                const label = trigger(up);
                if (label) {
                    labels.unshift(label);
                }
            }
        }
        return labels.length ? labels.join(' › ') : null;
    }

    // --- 3. Resolving a callee to a node

    function declarationsOf(expression) {
        let symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(expression) ? expression.name
            : expression);
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
            symbol = checker.getAliasedSymbol(symbol);
        }
        return symbol?.declarations ?? [];
    }

    // The node id of a declaration: the function itself, or the function a variable, property or shorthand holds.
    function nodeOf(declaration, seen = new Set()) {
        if (!declaration || seen.has(declaration)) {
            return null;
        }
        seen.add(declaration);
        if (nodeOfDeclaration.has(declaration)) {
            return nodeOfDeclaration.get(declaration);
        }
        const initializer = (ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration))
            ? declaration.initializer : null;
        if (initializer && nodeOfDeclaration.has(initializer)) {
            return nodeOfDeclaration.get(initializer);
        }
        if (initializer && (ts.isIdentifier(initializer) || ts.isPropertyAccessExpression(initializer))) {
            for (const inner of declarationsOf(initializer)) {
                const id = nodeOf(inner, seen);
                if (id) {
                    return id;
                }
            }
        }
        if (ts.isShorthandPropertyAssignment(declaration) || ts.isImportSpecifier(declaration)) {
            let symbol = ts.isImportSpecifier(declaration) ? checker.getSymbolAtLocation(declaration.name)
                : checker.getShorthandAssignmentValueSymbol(declaration);
            if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
                symbol = checker.getAliasedSymbol(symbol);
            }
            for (const inner of symbol?.declarations ?? []) {
                const id = nodeOf(inner, seen);
                if (id) {
                    return id;
                }
            }
        }
        return null;
    }

    const isLib = (declaration) => /[\\/]typescript[\\/]lib[\\/]/.test(declaration.getSourceFile().fileName);

    function rootIdentifier(expression) {
        let e = expression;
        while (ts.isPropertyAccessExpression(e) || ts.isCallExpression(e) || ts.isElementAccessExpression(e)
            || ts.isParenthesizedExpression(e)) {
            e = e.expression;
        }
        return ts.isIdentifier(e) ? e.text : null;
    }

    // Targets of a callee: our node ids, a leaf id, or [] (unresolved, with a reason).
    function resolve(callee) {
        const declarations = declarationsOf(callee);
        const targets = [...new Set(declarations.map((d) => nodeOf(d)).filter(Boolean))];
        if (targets.length) {
            return {targets};
        }
        const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText();
        const libDeclaration = declarations.find(isLib);
        if (libDeclaration) {
            const owner = libDeclaration.parent && (ts.isInterfaceDeclaration(libDeclaration.parent)
                || ts.isClassDeclaration(libDeclaration.parent)) ? libDeclaration.parent.name.text + '.' : '';
            const group = /lib\.dom/.test(libDeclaration.getSourceFile().fileName) ? 'browser' : 'js';
            return {targets: [leaf(group + ':' + owner + name, owner + name, group)]};
        }
        const rootName = rootIdentifier(callee);
        if (rootName === '$' || rootName === 'jQuery') {
            const label = rootName === name ? rootName + '()' : '$().' + name;
            return {targets: [leaf('jquery:' + label, label, 'jquery')]};
        }
        if (rootName === 'LZString') {
            return {targets: [leaf('lzstring:' + name, 'LZString.' + name, 'lzstring')]};
        }
        if (/^iframeResize|^iFrameResize/.test(rootName ?? '')) {
            return {targets: [leaf('iframe-resizer:' + name, name, 'iframe-resizer')]};
        }
        return {targets: [], name};
    }

    // --- 4. Calls, references and imports

    // An identifier that uses a value: not a callee, a declared name, a property name or an import or export.
    function isValueUse(node) {
        const parent = node.parent;
        if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === node) {
            return false;
        }
        if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
            return false;
        }
        if (ts.isPropertyAccessExpression(parent) && parent.expression === node) {
            return false;
        }
        const declares = ts.isFunctionDeclaration(parent) || ts.isFunctionExpression(parent)
            || ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isMethodDeclaration(parent)
            || ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent) || ts.isImportClause(parent)
            || ts.isBindingElement(parent);
        if (declares && parent.name === node) {
            return false;
        }
        if (ts.isPropertyAssignment(parent) && parent.name === node) {
            return false;
        }
        return !ts.isImportSpecifier(parent) && !ts.isExportSpecifier(parent);
    }

    const unresolvedCalls = []; // {from, name, site, text}: decided after all nodes are known
    const messageSends = [];    // {from, type, line, via}
    // A handler: a `case 'type':`, a comparison with the type, or the type given to onWorkspaceMessage
    const messageHandlers = []; // {to, type, line, via}
    const directUses = [];      // {from, name, line, args, via}
    const offers = [];          // {kind: 'item'|'workspace', name, to}
    const timingFile = timingMarks;

    for (const sourceFile of ours) {
        const file = fileOf(sourceFile);

        (function visit(node) {
            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
                const symbol = checker.getSymbolAtLocation(node.moduleSpecifier);
                const target = symbol?.valueDeclaration ? fileOf(symbol.valueDeclaration.getSourceFile()) : null;
                const names = [];
                const bindings = node.importClause?.namedBindings;
                if (bindings && ts.isNamedImports(bindings)) {
                    bindings.elements.forEach((e) => names.push((e.propertyName ?? e.name).getText()));
                }
                if (target && modules.has(target)) {
                    imports.push({from: file, to: target, names, line: line(node)});
                    if (!importedNames.has(target)) {
                        importedNames.set(target, new Set());
                    }
                    names.forEach((n) => importedNames.get(target).add(n));
                }
            }

            const isIife = ts.isCallExpression(node) && ts.isParenthesizedExpression(node.expression)
                && isFunctionLike(node.expression.expression);
            if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && !isIife) {
                const from = ownerOf(node);
                const callee = node.expression;
                const {targets, name} = resolve(callee);
                const site = {line: line(node), args: (node.arguments ?? []).map((a) => short(a.getText(), 60)),
                    via: viaOf(node)};
                if (targets.length) {
                    targets.forEach((to) => addEdge(from, to, 'call', site));
                } else if (ts.isPropertyAccessExpression(callee) && (itemCalls.has(name) || workspaceCalls.has(name))) {
                    directUses.push({from, name, ...site});
                } else {
                    unresolvedCalls.push({from, name, site, text: short(callee.getText(), 60)});
                }

                // Offers of direct calls: offerItem(win, {...}), offerItemCalls({...}), offerWorkspace(win, {...})
                const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText();
                const offerKind = /^offerItem/.test(method) ? 'item' : method === 'offerWorkspace' ? 'workspace' : null;
                if (offerKind) {
                    for (const argument of node.arguments) {
                        if (ts.isObjectLiteralExpression(argument)) {
                            for (const property of argument.properties) {
                                const id = nodeOf(property)
                                    ?? (ts.isPropertyAssignment(property) && nodeOfDeclaration.get(property.initializer));
                                if (property.name && id) {
                                    offers.push({kind: offerKind, name: property.name.getText(), to: id});
                                }
                            }
                        }
                    }
                }
            }

            // A function used as a value (passed, stored, returned), not called
            if (ts.isIdentifier(node) && isValueUse(node)) {
                const symbol = ts.isShorthandPropertyAssignment(node.parent)
                    ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
                const resolved = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol)
                    : symbol;
                const to = (resolved?.declarations ?? []).map((d) => nodeOf(d)).find(Boolean);
                const from = ownerOf(node);
                if (to && to !== from) {
                    addEdge(from, to, 'ref', {line: line(node), args: [], via: viaOf(node)});
                }
            }

            // Message types written in the code: a send or a handler, decided by the page the module is on.
            if (ts.isStringLiteralLike(node) && (toItem.has(node.text) || toWorkspace.has(node.text))
                && file !== protocol.file) {
                const call = ts.isCallExpression(node.parent) ? node.parent : null;
                const calleeText = call ? call.expression.getText() : '';
                const inTimingMark = call && declarationsOf(call.expression)
                    .some((d) => fileOf(d.getSourceFile()) === timingFile);
                if (!inTimingMark) {
                    const isCase = ts.isCaseClause(node.parent) || (ts.isBinaryExpression(node.parent)
                        && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken]
                            .includes(node.parent.operatorToken.kind));
                    const isOnMessage = call && /onMessage$|onWorkspaceMessage$/.test(calleeText);
                    const record = {type: node.text, line: line(node), via: viaOf(node), file,
                        owner: ownerOf(node), handler: isCase || isOnMessage};
                    (record.handler ? messageHandlers : messageSends).push(record);
                }
            }

            ts.forEachChild(node, visit);
        })(sourceFile);
    }

    // Events that start each node's code
    for (const sourceFile of ours) {
        (function visit(node) {
            // `element.onclick = function …`: a handler for click
            if (nodeOfDeclaration.has(node) && node.parent && ts.isBinaryExpression(node.parent)
                && ts.isPropertyAccessExpression(node.parent.left) && /^on[a-z]+$/.test(node.parent.left.name.text)) {
                nodes.get(nodeOfDeclaration.get(node)).events.push(node.parent.left.name.text.slice(2));
            }
            // A function as a property of an object passed to a call (options, callbacks): referenced by that code
            if (nodeOfDeclaration.has(node) && node.parent && (ts.isPropertyAssignment(node.parent) || ts.isMethodDeclaration(node))) {
                const literal = ts.isMethodDeclaration(node) ? node.parent : node.parent.parent;
                const call = literal && ts.isObjectLiteralExpression(literal) ? literal.parent : null;
                if (call && (ts.isCallExpression(call) || ts.isNewExpression(call)) && call.arguments?.includes(literal)) {
                    const from = ownerOf(call);
                    const to = nodeOfDeclaration.get(node);
                    if (from && from !== to) {
                        addEdge(from, to, 'ref', {line: line(node), args: [], via: viaOf(call)});
                    }
                }
            }
            if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && !functionName(node)) {
                const label = trigger(node);
                const owner = ownerOf(node);
                if (label && owner && !nodes.get(owner).events.includes(label)) {
                    nodes.get(owner).events.push(label);
                }
            }
            if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
                && node.expression.name.text === 'addEventListener') {
                const [event, handler] = node.arguments;
                if (event && ts.isStringLiteralLike(event) && handler && ts.isIdentifier(handler)) {
                    const to = declarationsOf(handler).map((d) => nodeOf(d)).find(Boolean);
                    if (to && !nodes.get(to).events.includes(event.text)) {
                        nodes.get(to).events.push(event.text);
                    }
                }
            }
            ts.forEachChild(node, visit);
        })(sourceFile);
    }

    // --- 5. The pages: which modules run in an item, which in the WORKSPACE

    function reachable(entry) {
        const seen = new Set([entry]);
        const queue = [entry];
        while (queue.length) {
            const file = queue.shift();
            imports.filter((i) => i.from === file && !seen.has(i.to)).forEach((i) => {
                seen.add(i.to);
                queue.push(i.to);
            });
        }
        return seen;
    }
    const itemSide = reachable(itemEntry);
    const workspaceSide = reachable(workspaceEntry);
    for (const module of modules.values()) {
        const inItem = itemSide.has(module.file);
        const inWorkspace = workspaceSide.has(module.file);
        module.page = inItem && inWorkspace ? 'both' : inItem ? 'editor' : inWorkspace ? 'workspace' : 'none';
    }
    const pageOf = (file) => modules.get(file)?.page;

    // --- 6. Messages and direct calls across the iframe boundary

    for (const send of messageSends) {
        const page = pageOf(send.file);
        const direction = toItem.has(send.type) ? 'toItem' : 'toWorkspace';
        // A toItem type in the WORKSPACE (or a toWorkspace type in an item) is sent; on a shared module it is unclear.
        const sending = (direction === 'toItem' && page === 'workspace') || (direction === 'toWorkspace'
            && page === 'editor');
        if (!sending) {
            continue;
        }
        const receivers = messageHandlers.filter((h) => h.type === send.type && pageOf(h.file) !== page);
        receivers.forEach((h) => addEdge(send.owner, h.owner, 'message',
            {line: send.line, args: [JSON.stringify(send.type)], via: send.via, type: send.type,
                handledAt: h.line, handlerVia: h.via}));
    }

    const offersOf = (kind, name) => offers.filter((o) => o.kind === kind && o.name === name);
    for (const use of directUses) {
        const page = pageOf(nodes.get(use.from)?.module);
        const kind = itemCalls.has(use.name) && page !== 'editor' ? 'item' : 'workspace';
        const targets = offersOf(kind, use.name);
        targets.forEach((o) => addEdge(use.from, o.to, 'direct',
            {line: use.line, args: use.args, via: use.via, name: use.name}));
        if (!targets.length) {
            unresolved.push({from: use.from, line: use.line, text: use.name, reason: 'direct call nobody offers'});
        }
    }

    // --- 7. Calls the compiler can't follow: through a parameter, a variable or an untyped object. A method name
    // that only our own functions have (e.g. `rule.check`, `scopeEditor.cancel`) gets a guessed edge to each of them
    // (at most 8); a name of a built-in method (`text.slice`) is a built-in on an untyped value; the rest stays
    // unresolved.
    const builtinNames = new Set();
    for (const typeName of ['String', 'Array', 'Map', 'Set', 'Object', 'Promise', 'Number', 'RegExp', 'Element',
        'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLIFrameElement', 'HTMLDialogElement', 'Document',
        'Window', 'Node', 'Event', 'KeyboardEvent', 'DOMTokenList', 'URLSearchParams', 'URL', 'History', 'Location',
        'Performance', 'Storage', 'Selection', 'Range', 'CSSStyleDeclaration', 'DOMStringMap', 'NodeList',
        'ResizeObserver', 'MutationObserver', 'Clipboard', 'Navigator', 'ServiceWorkerContainer', 'Response',
        'Cache', 'CacheStorage', 'Request', 'JSON', 'Math', 'Date']) {
        const symbol = checker.resolveName(typeName, undefined, ts.SymbolFlags.Type | ts.SymbolFlags.Value, false);
        if (symbol) {
            const type = symbol.flags & ts.SymbolFlags.Type ? checker.getDeclaredTypeOfSymbol(symbol)
                : checker.getTypeOfSymbol(symbol);
            checker.getPropertiesOfType(type).forEach((p) => builtinNames.add(p.getName()));
        }
    }
    const byLastName = new Map();
    for (const node of nodes.values()) {
        if (node.kind === 'function') {
            const last = node.name.split('.').pop();
            byLastName.set(last, [...(byLastName.get(last) ?? []), node.id]);
        }
    }
    // Also the names a function is offered under: `{cancel: onCancel}` or `{onCancel}` in an object literal
    for (const sourceFile of ours) {
        (function visit(node) {
            if ((ts.isPropertyAssignment(node) && (ts.isIdentifier(node.initializer)
                || ts.isPropertyAccessExpression(node.initializer))) || ts.isShorthandPropertyAssignment(node)) {
                const id = nodeOf(node);
                const name = node.name.getText();
                if (id && !(byLastName.get(name) ?? []).includes(id)) {
                    byLastName.set(name, [...(byLastName.get(name) ?? []), id]);
                }
            }
            ts.forEachChild(node, visit);
        })(sourceFile);
    }
    const builtinOnUntyped = [];
    for (const call of unresolvedCalls) {
        // A method of one of our exported objects (MedsyntaxTimingMarks.cancel) is called by that object's name,
        // which the compiler follows; through another name it is only that method when the name says so
        // (`protocol.post` passed in for MedsyntaxProtocol.post), not `scopeEditor.cancel`.
        const receiver = (call.text.match(/(\w+)\.\w+$/)?.[1] ?? '').toLowerCase();
        const candidates = (byLastName.get(call.name) ?? []).filter((id) => {
            const node = nodes.get(id);
            const parts = node.name.split('.');
            const onExportedObject = parts.length === 2 && exportsOf.get(node.module)?.has(parts[0]);
            return id !== call.from && (!onExportedObject || (receiver && parts[0].toLowerCase().includes(receiver)));
        });
        if (builtinNames.has(call.name)) {
            builtinOnUntyped.push({from: call.from, line: call.site.line, text: call.text});
        } else if (candidates.length && candidates.length <= 8) {
            candidates.forEach((to) => addEdge(call.from, to, 'guess', call.site));
        } else {
            unresolved.push({from: call.from, line: call.site.line, text: call.text,
                reason: candidates.length ? 'too many candidates' : 'dynamic: a parameter, a variable or an untyped object'});
        }
    }

    // --- 8. Findings

    const edgeList = [...edges.values()].filter((e) => e.from && e.to);
    const moduleOf = (id) => nodes.get(id)?.module;

    // Import cycles: strongly connected modules (Tarjan)
    const cycles = [];
    {
        let index = 0;
        const stack = [];
        const state = new Map();
        const next = (file) => [...new Set(imports.filter((i) => i.from === file).map((i) => i.to))];
        const strong = (file) => {
            state.set(file, {index, low: index, onStack: true});
            index++;
            stack.push(file);
            for (const to of next(file)) {
                if (!state.has(to)) {
                    strong(to);
                    state.get(file).low = Math.min(state.get(file).low, state.get(to).low);
                } else if (state.get(to).onStack) {
                    state.get(file).low = Math.min(state.get(file).low, state.get(to).index);
                }
            }
            if (state.get(file).low === state.get(file).index) {
                const group = [];
                let member;
                do {
                    member = stack.pop();
                    state.get(member).onStack = false;
                    group.push(member);
                } while (member !== file);
                if (group.length > 1) {
                    cycles.push(group.sort());
                }
            }
        };
        [...modules.keys()].forEach((file) => state.has(file) || strong(file));
    }

    // Cross-layer: an import or call from a lower layer to a higher one, or between the two pages
    const rank = (file) => layers.order.indexOf(modules.get(file).layer);
    const crossesPages = (a, b) => {
        const fa = a.split('/')[0];
        const fb = b.split('/')[0];
        return (fa === 'editor' && fb === 'workspace') || (fa === 'workspace' && fb === 'editor');
    };
    const crossLayer = [];
    for (const i of imports) {
        if (rank(i.from) < rank(i.to) || crossesPages(i.from, i.to)) {
            crossLayer.push({kind: 'import', from: i.from, to: i.to, line: i.line,
                fromLayer: modules.get(i.from).layer, toLayer: modules.get(i.to).layer});
        }
    }
    for (const e of edgeList.filter((e) => e.kind === 'call')) {
        const a = moduleOf(e.from);
        const b = moduleOf(e.to);
        if (a && b && a !== b && (rank(a) < rank(b) || crossesPages(a, b))) {
            crossLayer.push({kind: 'call', from: e.from, to: e.to, line: e.sites[0]?.line,
                fromLayer: modules.get(a).layer, toLayer: modules.get(b).layer});
        }
    }

    // Fan-in and fan-out over calls, refs, messages and direct calls, counted in distinct functions
    const fanIn = new Map();
    const fanOut = new Map();
    for (const e of edgeList) {
        if (nodes.get(e.to)?.kind === 'leaf' || e.from === e.to) {
            continue;
        }
        fanOut.set(e.from, (fanOut.get(e.from) ?? new Set()).add(e.to));
        fanIn.set(e.to, (fanIn.get(e.to) ?? new Set()).add(e.from));
    }
    for (const node of nodes.values()) {
        node.fanIn = fanIn.get(node.id)?.size ?? 0;
        node.fanOut = fanOut.get(node.id)?.size ?? 0;
    }
    const ourFunctions = [...nodes.values()].filter((n) => n.kind === 'function');
    const top = (key) => [...ourFunctions].sort((a, b) => b[key] - a[key] || a.id.localeCompare(b.id)).slice(0, 15)
        .map((n) => ({id: n.id, count: n[key]}));

    // Exports nobody imports, and of those, the ones tests read (testOnlyExports)
    const testUses = testUsesIn(testDirs);
    const testsOf = (file, name) => testUses.filter((u) => u.file === file && u.names.includes(name))
        .map((u) => `${u.test}:${u.line}`);
    const unusedExports = [];
    const testOnlyExports = [];
    for (const [file, names] of exportsOf) {
        for (const name of names) {
            const entry = file === itemEntry || file === workspaceEntry;
            if (!entry && !importedNames.get(file)?.has(name)) {
                const tests = testsOf(file, name);
                (tests.length ? testOnlyExports : unusedExports).push(tests.length ? {file, name, tests} : {file, name});
            }
        }
    }

    // Functions nobody calls, references, sends to or offers: no incoming edge, no event of their own
    const reached = new Set(edgeList.filter((e) => e.from !== e.to).map((e) => e.to));
    offers.forEach((o) => reached.add(o.to));
    const uncalled = ourFunctions.filter((n) => !reached.has(n.id) && !n.events.length
            && !(n.exported && testsOf(n.module, n.name).length))
        .map((n) => ({id: n.id, exported: n.exported}));

    for (const node of nodes.values()) {
        node.inCycle = Boolean(node.module && cycles.some((c) => c.includes(node.module)));
    }

    return {
        generatedAt: new Date().toISOString(),
        modules: [...modules.values()],
        nodes: [...nodes.values()],
        edges: edgeList,
        imports,
        messageTypes: {toItem: [...toItem], toWorkspace: [...toWorkspace]},
        directCallNames: {itemCalls: [...itemCalls], workspaceCalls: [...workspaceCalls]},
        layers: layers.order,
        testUses,
        findings: {
            cycles,
            crossLayer,
            topFanIn: top('fanIn'),
            topFanOut: top('fanOut'),
            unusedExports,
            testOnlyExports,
            uncalled,
            unresolved: unresolved.filter((u) => u.from),
            builtinOnUntyped: builtinOnUntyped.filter((u) => u.from),
        },
    };
}
