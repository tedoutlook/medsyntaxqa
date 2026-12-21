import {twice} from './twice.js';

export function count(text, step = 1) {
    return twice(text.length) + step;
}

export function neverImported() {
    return 0;
}

function nobodyCallsMe() {
    return 1;
}

export function onlyTestsCallMe() {
    return 2;
}

export const onlyTestsRead = 3;
