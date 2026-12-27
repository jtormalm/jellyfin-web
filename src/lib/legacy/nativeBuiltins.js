/*
 * Runs before every polyfill (see the entry in webpack.common.js), so it must stay plain ES5 without imports.
 *
 * On old engines (webOS 3.x is Chromium 38) core-js wraps Object.defineProperty to support its Symbol polyfill.
 * Compiled code calls it constantly, so ordinary string keys go straight to the native function.
 * It also makes JSON.stringify call back into JavaScript for every value, only to support Symbols and rawJSON.
 * Nothing here serializes those.
 */
/* eslint-disable no-var */
(function () {
    'use strict';

    var nativeDefineProperty = Object.defineProperty;
    var nativeGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
    var nativeKeys = Object.keys;
    var nativeStringify = JSON.stringify;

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
    };
}());
/* eslint-enable no-var */
