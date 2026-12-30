/*
 * Runs before every polyfill (see the entry in webpack.common.js), so it must stay plain ES5 without imports.
 *
 * On old engines (webOS 3.x is Chromium 38) core-js wraps Object.defineProperty to support its Symbol polyfill.
 * Compiled code calls it constantly, so ordinary string keys go straight to the native function.
 * It also makes JSON.stringify call back into JavaScript for every value, only to support Symbols and rawJSON.
 * Nothing here serializes those.
 *
 * It also replaces the basic array methods to support Symbol.species, Symbol.isConcatSpreadable and frozen lengths.
 * Those versions define every element with Object.defineProperty, which makes concat() about 700 times slower, map() 50
 * and push() 40 in Chromium 38. Plain arrays use the native methods, everything else still uses the polyfills.
 */
/* eslint-disable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/prefer-for-of */
(function () {
    'use strict';

    var nativeDefineProperty = Object.defineProperty;
    var nativeGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
    var nativeKeys = Object.keys;
    var nativeStringify = JSON.stringify;
    var nativeGetOwnPropertyNames = Object.getOwnPropertyNames;
    var isArray = Array.isArray;
    var ArrayPrototype = Array.prototype;
    var nativeConcat = ArrayPrototype.concat;
    var nativeFilter = ArrayPrototype.filter;
    var nativeMap = ArrayPrototype.map;
    var nativePush = ArrayPrototype.push;
    var nativeSlice = ArrayPrototype.slice;
    var nativeSplice = ArrayPrototype.splice;

    function isPlainArray(value) {
        return isArray(value) && value.constructor === Array;
    }

    /** Whether an object can't have (polyfilled) symbol keys. Those are always non-enumerable strings. */
    function hasOnlyEnumerableKeys(target, keys) {
        return nativeGetOwnPropertyNames(target).length === keys.length;
    }

    function replaceMethod(target, name, method) {
        nativeDefineProperty(target, name, { value: method, configurable: true, enumerable: false, writable: true });
    }

    function restoreArrayMethods() {
        var polyfilledConcat = ArrayPrototype.concat;
        var polyfilledFilter = ArrayPrototype.filter;
        var polyfilledMap = ArrayPrototype.map;
        var polyfilledPush = ArrayPrototype.push;
        var polyfilledSlice = ArrayPrototype.slice;
        var polyfilledSplice = ArrayPrototype.splice;

        replaceMethod(ArrayPrototype, 'concat', function concat(item) {
            var native = isPlainArray(this);
            for (var i = 0; native && i < arguments.length; i++) {
                // Other objects could be marked with Symbol.isConcatSpreadable
                native = isPlainArray(arguments[i]) || !(arguments[i] instanceof Object);
            }
            return (native ? nativeConcat : polyfilledConcat).apply(this, arguments);
        });
        replaceMethod(ArrayPrototype, 'filter', function filter(callback, thisArg) {
            return (isPlainArray(this) ? nativeFilter : polyfilledFilter).call(this, callback, thisArg);
        });
        replaceMethod(ArrayPrototype, 'map', function map(callback, thisArg) {
            return (isPlainArray(this) ? nativeMap : polyfilledMap).call(this, callback, thisArg);
        });
        replaceMethod(ArrayPrototype, 'push', function push(item) {
            if (!isArray(this)) return polyfilledPush.apply(this, arguments);
            return arguments.length === 1 ? nativePush.call(this, item) : nativePush.apply(this, arguments);
        });
        replaceMethod(ArrayPrototype, 'slice', function slice(start, end) {
            return (isPlainArray(this) ? nativeSlice : polyfilledSlice).call(this, start, end);
        });
        replaceMethod(ArrayPrototype, 'splice', function splice(start, deleteCount) {
            return (isPlainArray(this) ? nativeSplice : polyfilledSplice).apply(this, arguments);
        });
    }

    /** Copying objects is common in compiled code, and the polyfills search every key for symbols. */
    function restoreObjectCopy() {
        var polyfilledSymbols = Object.getOwnPropertySymbols;
        Object.getOwnPropertySymbols = function getOwnPropertySymbols(target) {
            if (target instanceof Object && target !== Object.prototype
                && hasOnlyEnumerableKeys(target, nativeKeys(target))) {
                return [];
            }
            return polyfilledSymbols(target);
        };

        var polyfilledAssign = Object.assign;
        Object.assign = function assign(target, source) {
            if (!(target instanceof Object)) return polyfilledAssign.apply(this, arguments);

            for (var i = 1; i < arguments.length; i++) {
                var from = arguments[i];
                var keys = from instanceof Object ? nativeKeys(from) : null;
                if (keys && hasOnlyEnumerableKeys(from, keys)) {
                    for (var j = 0; j < keys.length; j++) {
                        target[keys[j]] = from[keys[j]];
                    }
                } else {
                    polyfilledAssign(target, from);
                }
            }
            return target;
        };
    }

    window.__restoreFastBuiltins = function () {
        delete window.__restoreFastBuiltins;

        var polyfilled = Object.defineProperty;
        if (polyfilled === nativeDefineProperty) return;

        Object.defineProperty = function defineProperty(target, key, descriptor) {
            return typeof key === 'string' ?
                nativeDefineProperty(target, key, descriptor) :
                polyfilled(target, key, descriptor);
        };

        // ES5 engines throw for primitives, so leave those to the polyfills
        var polyfilledDescriptor = Object.getOwnPropertyDescriptor;
        Object.getOwnPropertyDescriptor = function getOwnPropertyDescriptor(target, key) {
            return typeof key === 'string' && target instanceof Object ?
                nativeGetOwnPropertyDescriptor(target, key) :
                polyfilledDescriptor(target, key);
        };

        var polyfilledKeys = Object.keys;
        Object.keys = function keys(target) {
            return target instanceof Object ? nativeKeys(target) : polyfilledKeys(target);
        };

        JSON.stringify = nativeStringify;

        restoreArrayMethods();
        restoreObjectCopy();
    };
}());
/* eslint-enable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/prefer-for-of */
