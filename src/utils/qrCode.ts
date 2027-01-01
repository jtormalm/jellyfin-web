/**
 * Minimal, zero-dependency QR Code SVG generator (Byte mode, ECC Level L, Versions 1–6).
 * Supports UTF-8 / ASCII URLs up to 134 bytes (e.g. "https://jellyfin.nu/482917").
 */

// Version 1–6 capacity (bytes) and ECC codewords per block for Level L (1 block for V1–V5, 2 blocks for V6)
const VERSION_INFO: Array<{ size: number; dataBytes: number; eccBytes: number; align: number[] }> = [
    { size: 21, dataBytes: 19, eccBytes: 7, align: [] }, // V1
    { size: 25, dataBytes: 34, eccBytes: 10, align: [ 6, 18 ] }, // V2
    { size: 29, dataBytes: 55, eccBytes: 15, align: [ 6, 22 ] }, // V3
    { size: 33, dataBytes: 80, eccBytes: 20, align: [ 6, 26 ] }, // V4
    { size: 37, dataBytes: 108, eccBytes: 26, align: [ 6, 30 ] } // V5
];

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

function gfMul(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
    let poly = new Uint8Array([ 1 ]);
    for (let i = 0; i < degree; i++) {
        const next = new Uint8Array(poly.length + 1);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function rsComputeEcc(data: Uint8Array, eccLen: number): Uint8Array {
    const gen = rsGeneratorPoly(eccLen);
    const rem = new Uint8Array(eccLen);
    for (const byte of data) {
        const factor = byte ^ rem[0];
        for (let j = 0; j < eccLen - 1; j++) {
            rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
        }
        rem[eccLen - 1] = gfMul(gen[eccLen], factor);
    }
    return rem;
}

function encodeData(text: string): { versionIdx: number; codewords: Uint8Array } {
    const bytes: number[] = [];
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (c < 0x80) {
            bytes.push(c);
        } else if (c < 0x800) {
            bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        } else {
            bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
    }

    const versionIdx = VERSION_INFO.findIndex(v => bytes.length + 2 <= v.dataBytes);
    if (versionIdx < 0) {
        throw new Error('QR payload too long');
    }

    const { dataBytes, eccBytes } = VERSION_INFO[versionIdx];
    const bits: number[] = [];
    const pushBits = (val: number, len: number) => {
        for (let i = len - 1; i >= 0; i--) {
            bits.push((val >> i) & 1);
        }
    };

    // Byte mode indicator (0100) + 8-bit length + payload + terminator
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = dataBytes * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = new Uint8Array(dataBytes);
    for (let i = 0; i < bits.length / 8; i++) {
        let byte = 0;
        for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
        data[i] = byte;
    }

    const padBytes = [ 0xec, 0x11 ];
    let padIdx = 0;
    for (let i = bits.length / 8; i < dataBytes; i++) {
        data[i] = padBytes[padIdx];
        padIdx ^= 1;
    }

    const ecc = rsComputeEcc(data, eccBytes);
    const codewords = new Uint8Array(dataBytes + eccBytes);
    codewords.set(data, 0);
    codewords.set(ecc, dataBytes);
    return { versionIdx, codewords };
}

type MatrixSetter = (r: number, c: number, dark: boolean) => void;

function drawFinderPattern(setFunc: MatrixSetter, r0: number, c0: number) {
    for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
            const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
            const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
            setFunc(r0 + dr, c0 + dc, inBox && (onBorder || inCenter));
        }
    }
}

function drawAlignmentPatterns(setFunc: MatrixSetter, isFunc: Uint8Array, size: number, align: number[]) {
    for (const r of align) {
        for (const c of align) {
            if (isFunc[r * size + c]) continue;
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
                }
            }
        }
    }
}

function readNextBit(codewords: Uint8Array, bitIdx: number): number {
    if (bitIdx >= codewords.length * 8) return 0;
    return (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
}

function placeDataBits(modules: Uint8Array, isFunc: Uint8Array, size: number, codewords: Uint8Array) {
    let bitIdx = 0;
    let upward = true;
    const placeCell = (row: number, col: number) => {
        const idx = row * size + col;
        if (isFunc[idx]) return;
        const bit = readNextBit(codewords, bitIdx++);
        modules[idx] = (row + col) % 2 === 0 ? bit ^ 1 : bit;
    };

    for (let col = size - 1; col >= 1; col -= 2) {
        if (col === 6) col--;
        for (let step = 0; step < size; step++) {
            const row = upward ? size - 1 - step : step;
            placeCell(row, col);
            placeCell(row, col - 1);
        }
        upward = !upward;
    }
}

function writeFormatInfo(setFunc: MatrixSetter, size: number) {
    // ECC Level L (01) + Mask 0 (000) -> 0x77c4 (15 bits, MSB first)
    const formatBits = 0x77c4;
    for (let i = 0; i < 15; i++) {
        const dark = ((formatBits >> i) & 1) === 1;
        let rowA = size - 15 + i;
        if (i < 6) rowA = i;
        else if (i < 8) rowA = i + 1;
        setFunc(rowA, 8, dark);

        let colB = 14 - i;
        if (i < 8) colB = size - 1 - i;
        else if (i < 9) colB = 15 - i;
        setFunc(8, colB, dark);
    }
}

function createMatrix(versionIdx: number, codewords: Uint8Array): { size: number; modules: Uint8Array } {
    const { size, align } = VERSION_INFO[versionIdx];
    const modules = new Uint8Array(size * size);
    const isFunc = new Uint8Array(size * size);

    const setFunc: MatrixSetter = (r, c, dark) => {
        if (r < 0 || c < 0 || r >= size || c >= size) return;
        modules[r * size + c] = dark ? 1 : 0;
        isFunc[r * size + c] = 1;
    };

    drawFinderPattern(setFunc, 0, 0);
    drawFinderPattern(setFunc, 0, size - 7);
    drawFinderPattern(setFunc, size - 7, 0);
    drawAlignmentPatterns(setFunc, isFunc, size, align);

    for (let i = 8; i < size - 8; i++) {
        setFunc(6, i, i % 2 === 0);
        setFunc(i, 6, i % 2 === 0);
    }
    setFunc(size - 8, 8, true);

    for (let i = 0; i <= 8; i++) {
        isFunc[8 * size + i] = 1;
        isFunc[i * size + 8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
        isFunc[8 * size + i] = 1;
        isFunc[i * size + 8] = 1;
    }

    placeDataBits(modules, isFunc, size, codewords);
    writeFormatInfo(setFunc, size);

    return { size, modules };
}

export function renderQrCodeSvg(text: string): string {
    const { versionIdx, codewords } = encodeData(text);
    const { size, modules } = createMatrix(versionIdx, codewords);
    const quiet = 2;
    const viewSize = size + quiet * 2;
    let d = '';
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (modules[r * size + c]) {
                d += `M${c + quiet},${r + quiet}h1v1h-1z`;
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" role="img" aria-label="QR code">`
        + `<rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/>`
        + `<path d="${d}" fill="#000000"/>`
        + '</svg>';
}
