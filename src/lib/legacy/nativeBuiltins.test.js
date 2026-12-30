import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

import { beforeEach, describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, 'nativeBuiltins.js'), 'utf8');

describe('nativeBuiltins', () => {
    let context;
    // eslint-disable-next-line sonarjs/code-eval
    const run = code => runInContext(code, context);

    beforeEach(() => {
        // A separate realm, where the polyfills record when they are used
        context = createContext({});
        run('var window = this; var used = [];');
        run(source);
        run(`
            [ 'concat', 'filter', 'map', 'push', 'slice', 'splice' ].forEach(function (name) {
                var native = Array.prototype[name];
                Array.prototype[name] = function () {
                    used[used.length] = name;
                    return native.apply(this, arguments);
                };
            });
            [ 'assign', 'defineProperty', 'getOwnPropertySymbols' ].forEach(function (name) {
                var native = Object[name];
                Object[name] = function () {
                    used[used.length] = name;
                    return native.apply(this, arguments);
                };
            });
            __restoreFastBuiltins();
            used.length = 0;
        `);
    });

    it('Should use the native methods for plain arrays', () => {
        expect(run(`
            var list = [ 1, 2, 3 ];
            list.push(4);
            list.push(5, 6);
            JSON.stringify([
                list, list.concat([ 7 ], 8), list.filter(function (x) { return x > 4; }), list.map(function (x) { return x * 2; }),
                list.slice(1, 3), list.slice(-2), list.slice(), list.splice(1, 2), list.splice(3), list, used
            ])
        `)).toBe(JSON.stringify([
            [ 1, 4, 5 ], [ 1, 2, 3, 4, 5, 6, 7, 8 ], [ 5, 6 ], [ 2, 4, 6, 8, 10, 12 ],
            [ 2, 3 ], [ 5, 6 ], [ 1, 2, 3, 4, 5, 6 ], [ 2, 3 ], [ 6 ], [ 1, 4, 5 ], []
        ]));
    });

    it('Should keep the polyfills for everything else', () => {
        expect(run(`
            var spreadable = { length: 1, 0: 'a' };
            spreadable[Symbol.isConcatSpreadable] = true;
            Array.prototype.map.call({ length: 1, 0: 1 }, function (x) { return x; });
            JSON.stringify([ [ 1 ].concat(spreadable), used ])
        `)).toBe('[[1,"a"],["map","concat"]]');
    });

    it('Should copy plain objects itself, and leave symbols and hidden properties to the polyfill', () => {
        expect(run(`
            var plain = Object.assign({ a: 1 }, { b: 2 }, { a: 3 });
            var usedForPlain = used.length;
            var key = Symbol('key');
            var source = {};
            Object.defineProperty(source, 'hidden', { value: 1, enumerable: false });
            source[key] = 5;
            var copy = Object.assign({}, source);
            JSON.stringify([ plain, usedForPlain, copy.hidden === undefined, copy[key], Object.getOwnPropertySymbols(source).length ])
        `)).toBe('[{"a":3,"b":2},0,true,5,1]');
    });
});
