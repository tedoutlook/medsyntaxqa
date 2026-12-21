import {count} from './count.js';
import {showCount} from '../editor/main.js';

export function twice(n) {
    return n > 100 ? count('x') : n * 2;
}

export function upward() {
    showCount();
}
