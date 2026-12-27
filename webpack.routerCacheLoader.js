/*
 * React Router sorts every route and recompiles every path pattern each time it matches a location, several times per
 * navigation. That is slow on old TVs. The route table never changes, so cache both, and the last few matches.
 * Throws if the library changes, so an update can't silently drop the optimization.
 */
const REPLACEMENTS = [
    [
        /let branches = flattenRoutes\(routes\);\s*rankRouteBranches\(branches\);/,
        `let branches = __branchCache.get(routes);
  if (!branches) {
    branches = flattenRoutes(routes);
    rankRouteBranches(branches);
    __branchCache.set(routes, branches);
  }`
    ],
    [
        /return matchRoutesImpl\(routes, locationArg, basename, false\);/,
        `const key = basename + "|" + (typeof locationArg === "string" ? parsePath(locationArg) : locationArg).pathname;
  let known = __matchCache.get(routes);
  if (!known || known.size >= 20) {
    known = new Map();
    __matchCache.set(routes, known);
  }
  if (!known.has(key)) {
    known.set(key, matchRoutesImpl(routes, locationArg, basename, false));
  }
  const matches = known.get(key);
  return matches && matches.slice();`
    ],
    [
        /function compilePath\(path, caseSensitive, end\) \{/,
        `const __branchCache = new WeakMap();
const __matchCache = new WeakMap();
const __pathCache = Object.create(null);
function compilePath(path, caseSensitive, end) {
  const key = (caseSensitive ? 1 : 0) + "|" + (end === false ? 0 : 1) + "|" + path;
  return __pathCache[key] || (__pathCache[key] = compilePathUncached(path, caseSensitive, end));
}
function compilePathUncached(path, caseSensitive, end) {`
    ]
];

module.exports = function (source) {
    return REPLACEMENTS.reduce((result, [ pattern, replacement ]) => {
        if (!pattern.test(result)) {
            throw new Error(`webpack.routerCacheLoader: ${pattern} not found, check @remix-run/router`);
        }
        return result.replace(pattern, () => replacement);
    }, source);
};
