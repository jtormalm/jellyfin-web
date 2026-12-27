/*
 * core-js runs these helpers thousands of times per page on old TVs, nearly always with plain strings. The result is the
 * same, but it checks for polyfilled Symbols first, which is slow. Return early for strings instead.
 * Throws if the library changes, so an update can't silently drop the optimization.
 */
const RETURN_STRINGS = [
    'module.exports = function (argument) {',
    'module.exports = function (argument) {\n  if (typeof argument == \'string\') return argument;'
];

const REPLACEMENTS = {
    'to-string.js': RETURN_STRINGS,
    'to-property-key.js': RETURN_STRINGS,
    'es.symbol.constructor.js': [
        'var $defineProperty = function defineProperty(O, P, Attributes) {',
        'var $defineProperty = function defineProperty(O, P, Attributes) {\n'
            + '  if (typeof P == \'string\' && O !== ObjectPrototype && !hasOwn(AllSymbols, P)) return nativeDefineProperty(O, P, Attributes);'
    ]
};

module.exports = function (source) {
    const name = this.resourcePath.split(/[\\/]/).pop();
    const [ search, replacement ] = REPLACEMENTS[name];
    if (!source.includes(search)) {
        throw new Error(`webpack.coreJsFastPathLoader: "${search}" not found in ${name}, check core-js`);
    }
    return source.replace(search, () => replacement);
};
