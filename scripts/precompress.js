/* eslint-disable compat/compat -- runs in Node during the build, never in a browser */
/**
 * Creates .br and .gz copies of the built files, so Caddy can send them without compressing on every request.
 * Runs after webpack, which empties dist first, so old copies never stay behind.
 */
process.env.UV_THREADPOOL_SIZE = String(require('os').availableParallelism());

const fs = require('fs/promises');
const path = require('path');
const { promisify } = require('util');
const zlib = require('zlib');

const fg = require('fast-glob');

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const DIST = path.resolve(process.argv[2] || path.join(__dirname, '../dist'));
const MIN_SIZE = 1024;

async function compress(file) {
    const source = await fs.readFile(file);
    if (source.length < MIN_SIZE) return 0;

    const [ br, gz ] = await Promise.all([
        brotli(source, { params: { [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length } }),
        gzip(source, { level: 9 })
    ]);
    await Promise.all([
        fs.writeFile(`${file}.br`, br),
        fs.writeFile(`${file}.gz`, gz)
    ]);
    return 1;
}

async function main() {
    const files = await fg.glob('**/*.{js,css,svg,wasm,ttf}', { cwd: DIST, absolute: true, ignore: [ 'serviceworker.js' ] });
    if (!files.length) throw new Error(`No files found in ${DIST}`);

    const done = await Promise.all(files.map(compress));
    console.log(`Precompressed ${done.reduce((a, b) => a + b, 0)} of ${files.length} files`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
/* eslint-enable compat/compat */
