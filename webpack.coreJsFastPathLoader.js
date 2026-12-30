/*
 * core-js runs these helpers thousands of times per page on old TVs, nearly always with plain strings, arrays and regular
 * expressions. The result is the same, but it checks for polyfilled Symbols, sticky flags and named groups first, which is
 * slow. Return early for the simple cases instead.
 * Throws if the library changes, so an update can't silently drop the optimization.
 */
const RETURN_STRINGS = [
    'module.exports = function (argument) {',
    'module.exports = function (argument) {\n  if (typeof argument == \'string\') return argument;'
];

/** Tells if a regular expression needs nothing from core-js: no emulated sticky or dotAll flag or named groups. */
const IS_PLAIN_REGEXP = 'var __getState = require(\'../internals/internal-state\').get;\n'
    + 'var __isPlain = function (re) {\n'
    + '  var state = __getState(re);\n'
    + '  return !state.raw && !state.groups && !state.sticky && !re.sticky;\n'
    + '};\n';

const REPLACEMENTS = {
    'to-string.js': [ RETURN_STRINGS ],
    'to-property-key.js': [ RETURN_STRINGS ],
    'es.symbol.constructor.js': [ [
        'var $defineProperty = function defineProperty(O, P, Attributes) {',
        'var $defineProperty = function defineProperty(O, P, Attributes) {\n'
            + '  if (typeof P == \'string\' && O !== ObjectPrototype && !hasOwn(AllSymbols, P)) return nativeDefineProperty(O, P, Attributes);'
    ] ],
    // Appending with defineProperty also turns the array into a slow dictionary
    'create-property.js': [ [
        'module.exports = function (object, key, value) {',
        'module.exports = function (object, key, value) {\n'
            + '  if (Array.isArray(object) && key === object.length) { object[key] = value; return; }'
    ] ],
    'regexp-exec.js': [ [
        'var groups = state.groups;',
        'var groups = state.groups;\n'
            + '    if (!groups && !UPDATES_LAST_INDEX_WRONG && !NPCG_INCLUDED && !(UNSUPPORTED_Y && re.sticky)) return call(nativeExec, re, str);'
    ] ],
    'es.regexp.constructor.js': [ [
        'var RegExpWrapper = function RegExp(pattern, flags) {',
        'var RegExpWrapper = function RegExp(pattern, flags) {\n'
            + '    if (typeof pattern == \'string\' && stringIndexOf(pattern, \'(?<\') === -1\n'
            + '      && (flags === undefined || typeof flags == \'string\' && !exec(/[^gim]/, flags))\n'
            + '      && (!isPrototypeOf(RegExpPrototype, this) || Object.getPrototypeOf(this) === RegExpPrototype)) return NativeRegExp(pattern, flags);'
    ] ],
    'es.regexp.test.js': [
        [ 'var nativeTest = /./.test;', `var nativeTest = /./.test;\nvar __patchedExec = require('../internals/regexp-exec');\n${IS_PLAIN_REGEXP}` ],
        [
            'if (!isCallable(exec)) return',
            'if (!isCallable(exec) || exec === __patchedExec && __isPlain(R)) return'
        ]
    ],
    // Replacing with a function never used the native method
    'es.string.replace.js': [
        [ 'var REPLACE = wellKnownSymbol(\'replace\');', `var REPLACE = wellKnownSymbol('replace');\n${IS_PLAIN_REGEXP}` ],
        [
            'typeof replaceValue == \'string\' &&\n        !~stringIndexOf(replaceValue, UNSAFE_SUBSTITUTE) &&\n        !~stringIndexOf(replaceValue, \'$<\') &&\n        !~stringIndexOf(flags, \'y\')',
            'functionalReplace ? __isPlain(rx) : (!~stringIndexOf(replaceValue, UNSAFE_SUBSTITUTE) && !~stringIndexOf(replaceValue, \'$<\') && !~stringIndexOf(flags, \'y\'))'
        ]
    ]
};

module.exports = function (source) {
    const name = this.resourcePath.split(/[\\/]/).pop();
    return REPLACEMENTS[name].reduce((result, [ search, replacement ]) => {
        if (!result.includes(search)) {
            throw new Error(`webpack.coreJsFastPathLoader: "${search}" not found in ${name}, check core-js`);
        }
        return result.replace(search, () => replacement);
    }, source);
};
