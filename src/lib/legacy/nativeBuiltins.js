/*
 * Runs before every polyfill (see the entry in webpack.common.js), so it must stay plain ES5 without imports.
 *
 * On old engines (webOS 3.x is Chromium 38) core-js wraps Object.defineProperty to support its Symbol polyfill.
 * Compiled code calls it constantly, so ordinary string keys go straight to the native function.
 */
/* eslint-disable no-var */
(function () {
    'use strict';

    var nativeDefineProperty = Object.defineProperty;

    window.__restoreFastBuiltins = function () {
        delete window.__restoreFastBuiltins;

        var polyfilled = Object.defineProperty;
        if (polyfilled === nativeDefineProperty) return;

        Object.defineProperty = function defineProperty(target, key, descriptor) {
            return typeof key === 'string' ?
                nativeDefineProperty(target, key, descriptor) :
                polyfilled(target, key, descriptor);
        };
    };
}());
/* eslint-enable no-var */
