/**
 * Minimal, zero-dependency QR Code SVG generator (Byte mode, ECC Level H = 30%, Versions 1–6)
 * with centered Jellyfin icon badge. Supports URLs up to 58 bytes (e.g. "https://jellyfin.nu/482917").
 */

interface VersionSpec {
    size: number;
    blocks: number[];
    eccPerBlock: number;
    align: number[];
}

// ISO/IEC 18004 ECC Level H (30% recovery) block layouts for Versions 1–6
const VERSION_INFO: VersionSpec[] = [
    { size: 21, blocks: [ 9 ], eccPerBlock: 17, align: [] }, // V1 (9 bytes)
    { size: 25, blocks: [ 16 ], eccPerBlock: 28, align: [ 6, 18 ] }, // V2 (16 bytes)
    { size: 29, blocks: [ 13, 13 ], eccPerBlock: 22, align: [ 6, 22 ] }, // V3 (26 bytes)
    { size: 33, blocks: [ 9, 9, 9, 9 ], eccPerBlock: 16, align: [ 6, 26 ] }, // V4 (36 bytes)
    { size: 37, blocks: [ 11, 11, 12, 12 ], eccPerBlock: 22, align: [ 6, 30 ] }, // V5 (46 bytes)
    { size: 41, blocks: [ 15, 15, 15, 15 ], eccPerBlock: 28, align: [ 6, 34 ] } // V6 (60 bytes)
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

function toUtf8Bytes(text: string): number[] {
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
    return bytes;
}

function interleaveBlocks(data: Uint8Array, spec: VersionSpec): Uint8Array {
    const dataBlocks: Uint8Array[] = [];
    const eccBlocks: Uint8Array[] = [];
    let offset = 0;
    let maxDataLen = 0;

    for (const len of spec.blocks) {
        const slice = data.subarray(offset, offset + len);
        dataBlocks.push(slice);
        eccBlocks.push(rsComputeEcc(slice, spec.eccPerBlock));
        offset += len;
        if (len > maxDataLen) maxDataLen = len;
    }

    const totalLen = offset + spec.blocks.length * spec.eccPerBlock;
    const out = new Uint8Array(totalLen);
    let pos = 0;

    for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) {
            if (i < blk.length) out[pos++] = blk[i];
        }
    }
    for (let i = 0; i < spec.eccPerBlock; i++) {
        for (const ecc of eccBlocks) {
            out[pos++] = ecc[i];
        }
    }
    return out;
}

function encodeData(text: string): { versionIdx: number; codewords: Uint8Array } {
    const bytes = toUtf8Bytes(text);
    const versionIdx = VERSION_INFO.findIndex(v => {
        const capacity = v.blocks.reduce((sum, n) => sum + n, 0);
        return bytes.length + 2 <= capacity;
    });
    if (versionIdx < 0) {
        throw new Error('QR payload too long');
    }

    const spec = VERSION_INFO[versionIdx];
    const dataBytes = spec.blocks.reduce((sum, n) => sum + n, 0);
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
    const termLen = Math.min(4, dataBytes * 8 - bits.length);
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

    return { versionIdx, codewords: interleaveBlocks(data, spec) };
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
    // ECC Level H (10) + Mask 0 (000) -> 0x1689 (15 bits, MSB first)
    const formatBits = 0x1689;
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

function renderCenterLogoSvg(size: number): string {
    const badgeSize = Math.round(size * 0.25);
    const badgePos = (size - badgeSize) / 2;
    const iconSize = badgeSize * 0.72;
    const iconPos = (size - iconSize) / 2;
    const scale = iconSize / 72;

    return `<rect x="${badgePos}" y="${badgePos}" width="${badgeSize}" height="${badgeSize}" rx="${(badgeSize * 0.22).toFixed(2)}" fill="#ffffff"/>`
        + `<g transform="translate(${iconPos.toFixed(2)},${iconPos.toFixed(2)}) scale(${scale.toFixed(4)})">`
        + '<path d="M24.2116 49.1581C22.6599 46.0424 32.8378 27.5879 35.9999 27.5879C39.1666 27.5895 49.3228 46.0764 47.7882 49.1581C46.2536 52.2398 25.7632 52.2738 24.2116 49.1581Z" fill="#000000"/>'
        + '<path fill-rule="evenodd" clip-rule="evenodd" d="M0.481861 64.9951C-4.19479 55.6047 26.4765 0 36 0C45.5328 0 76.153 55.713 71.5274 64.9951C66.9018 74.2773 5.15852 74.3856 0.481861 64.9951ZM12.7358 56.847C15.8005 62.9995 56.2536 62.9314 59.2843 56.847C62.3149 50.761 42.2515 14.2605 36.0093 14.2605C29.767 14.2605 9.67118 50.6944 12.7358 56.847Z" fill="#000000"/>'
        + '</g>';
}

export function renderQrCodeSvg(text: string): string {
    const { versionIdx, codewords } = encodeData(text);
    const { size, modules } = createMatrix(versionIdx, codewords);
    let d = '';
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (modules[r * size + c]) {
                d += `M${c},${r}h1v1h-1z`;
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code">`
        + `<rect width="${size}" height="${size}" fill="#ffffff"/>`
        + `<path d="${d}" fill="#000000" shape-rendering="crispEdges"/>`
        + renderCenterLogoSvg(size)
        + '</svg>';
}
