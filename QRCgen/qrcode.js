const QRCode = (() => {
  const ECC_CODEWORDS_PER_BLOCK = [
    [],
    [0, 7, 10, 13, 17], [0, 10, 16, 22, 28], [0, 15, 26, 18, 22], [0, 20, 18, 26, 16],
    [0, 26, 24, 18, 22], [0, 18, 16, 24, 28], [0, 20, 18, 18, 26], [0, 24, 22, 22, 26],
    [0, 30, 22, 20, 24], [0, 18, 26, 24, 28], [0, 20, 30, 28, 24], [0, 24, 22, 26, 28],
    [0, 26, 22, 24, 22], [0, 30, 24, 20, 24], [0, 22, 24, 30, 24], [0, 24, 28, 24, 30],
    [0, 28, 28, 28, 28], [0, 30, 26, 28, 28], [0, 28, 26, 26, 26], [0, 28, 26, 30, 28],
    [0, 28, 26, 28, 30], [0, 28, 28, 30, 24], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30],
    [0, 26, 28, 30, 30], [0, 28, 28, 28, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30],
    [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30],
    [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30],
    [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30], [0, 30, 28, 30, 30]
  ];

  const NUM_ERROR_CORRECTION_BLOCKS = [
    [],
    [0, 1, 1, 1, 1], [0, 1, 1, 1, 1], [0, 1, 1, 2, 2], [0, 1, 2, 2, 4],
    [0, 1, 2, 4, 4], [0, 2, 4, 4, 4], [0, 2, 4, 6, 5], [0, 2, 4, 6, 6],
    [0, 2, 5, 8, 8], [0, 4, 5, 8, 8], [0, 4, 5, 8, 11], [0, 4, 8, 10, 11],
    [0, 4, 9, 12, 16], [0, 4, 9, 16, 16], [0, 6, 10, 12, 18], [0, 6, 10, 17, 16],
    [0, 6, 11, 16, 19], [0, 6, 13, 18, 21], [0, 7, 14, 21, 25], [0, 8, 16, 20, 25],
    [0, 8, 17, 23, 25], [0, 9, 17, 23, 34], [0, 9, 18, 25, 30], [0, 10, 20, 27, 32],
    [0, 12, 21, 29, 35], [0, 12, 23, 34, 37], [0, 12, 25, 34, 40], [0, 13, 26, 35, 42],
    [0, 14, 28, 38, 45], [0, 15, 29, 40, 48], [0, 16, 31, 43, 51], [0, 17, 33, 45, 54],
    [0, 18, 35, 48, 57], [0, 19, 37, 51, 60], [0, 19, 38, 53, 63], [0, 20, 40, 56, 66],
    [0, 21, 43, 59, 70], [0, 22, 45, 62, 74], [0, 24, 47, 65, 77], [0, 25, 49, 68, 81]
  ];

  // ECC level index: L=1, M=2, Q=3, H=4; format bits: L=1, M=0, Q=3, H=2
  const ECC_MAP = {
    L: { idx: 1, fmt: 1 },
    M: { idx: 2, fmt: 0 },
    Q: { idx: 3, fmt: 3 },
    H: { idx: 4, fmt: 2 }
  };

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getNumDataCodewords(ver, eccIdx) {
    return (
      Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[ver][eccIdx] * NUM_ERROR_CORRECTION_BLOCKS[ver][eccIdx]
    );
  }

  function rsMultiply(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsComputeDivisor(degree) {
    const result = new Uint8Array(degree);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = rsMultiply(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = rsMultiply(root, 0x02);
    }
    return result;
  }

  function rsComputeRemainder(data, divisor) {
    const result = new Uint8Array(divisor.length);
    for (const b of data) {
      const factor = b ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (let i = 0; i < divisor.length; i++) {
        result[i] ^= rsMultiply(divisor[i], factor);
      }
    }
    return result;
  }

  function encodeMatrix(text, eccLevel = "M") {
    const ecc = ECC_MAP[eccLevel] || ECC_MAP.M;
    const bytes = new TextEncoder().encode(text);

    // Pick minimum version (1..40) that fits Byte mode payload
    let version = 1;
    for (; version <= 40; version++) {
      const ccBits = version <= 9 ? 8 : 16;
      const capBits = getNumDataCodewords(version, ecc.idx) * 8;
      if (4 + ccBits + bytes.length * 8 <= capBits) break;
    }
    if (version > 40) throw new Error("Data too long for QR Code");

    const dataCap = getNumDataCodewords(version, ecc.idx);
    const bitBuf = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bitBuf.push((val >>> i) & 1);
    };

    // Byte mode indicator (0100) + character count + UTF-8 bytes
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    // Terminator & byte padding
    pushBits(0, Math.min(4, dataCap * 8 - bitBuf.length));
    while (bitBuf.length % 8 !== 0) bitBuf.push(0);
    const padBytes = [0xec, 0x11];
    for (let i = 0; bitBuf.length < dataCap * 8; i++) pushBits(padBytes[i % 2], 8);

    const dataCodewords = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
      let byte = 0;
      for (let b = 0; b < 8; b++) byte = (byte << 1) | bitBuf[i * 8 + b];
      dataCodewords[i] = byte;
    }

    // Split into blocks and calculate Reed-Solomon ECC
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[version][ecc.idx];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[version][ecc.idx];
    const rawCodewords = Math.floor(getNumRawDataModules(version) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);

    const blocks = [];
    const rsDiv = rsComputeDivisor(blockEccLen);
    let offset = 0;
    for (let i = 0; i < numBlocks; i++) {
      const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      const dat = dataCodewords.slice(offset, offset + datLen);
      offset += datLen;
      const eccBytes = rsComputeRemainder(dat, rsDiv);
      blocks.push({ dat, eccBytes });
    }

    // Interleave data and ECC codewords
    const allCodewords = [];
    const maxDatLen = shortBlockLen - blockEccLen + 1;
    for (let i = 0; i < maxDatLen; i++) {
      for (let j = 0; j < numBlocks; j++) {
        if (i < blocks[j].dat.length) allCodewords.push(blocks[j].dat[i]);
      }
    }
    for (let i = 0; i < blockEccLen; i++) {
      for (let j = 0; j < numBlocks; j++) allCodewords.push(blocks[j].eccBytes[i]);
    }

    // Build module grid
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (x, y, dark) => {
      modules[y][x] = dark ? 1 : 0;
      isFunc[y][x] = 1;
    };

    // Timing patterns
    for (let i = 0; i < size; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Finder patterns + separators
    const drawFinder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && x < size && y >= 0 && y < size) {
            const dist = Math.max(Math.abs(dx), Math.abs(dy));
            setFunc(x, y, dist !== 2 && dist !== 4);
          }
        }
      }
    };
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);

    // Alignment patterns
    if (version >= 2) {
      const numAlign = Math.floor(version / 7) + 2;
      const step = version === 32 ? 26 : Math.ceil((size - 13) / (numAlign - 1) / 2) * 2;
      const pos = [6];
      for (let p = size - 7; pos.length < numAlign; p -= step) pos.splice(1, 0, p);
      for (const cy of pos) {
        for (const cx of pos) {
          if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
          }
        }
      }
    }

    // Reserve format & version info areas
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(size - 1 - i, 8, 0);
      if (i < 7) setFunc(8, size - 1 - i, 0);
    }
    setFunc(8, size - 8, 1); // Dark module

    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vBits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Zigzag data placement
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        const y = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          if (!isFunc[y][x]) {
            const cwIdx = bitIdx >>> 3;
            const dark = cwIdx < allCodewords.length
              ? ((allCodewords[cwIdx] >>> (7 - (bitIdx & 7))) & 1) !== 0
              : false;
            modules[y][x] = dark ? 1 : 0;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }

    // Evaluate all 8 mask patterns & choose lowest penalty
    const maskConds = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x, y) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
    ];

    const applyMaskAndFormat = (maskIdx) => {
      const cond = maskConds[maskIdx];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!isFunc[y][x] && cond(x, y)) modules[y][x] ^= 1;
        }
      }
      const data = (ecc.fmt << 3) | maskIdx;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bits = ((data << 10) | rem) ^ 0x5412;

      for (let i = 0; i <= 5; i++) setFunc(8, i, (bits >>> i) & 1);
      setFunc(8, 7, (bits >>> 6) & 1);
      setFunc(8, 8, (bits >>> 7) & 1);
      setFunc(7, 8, (bits >>> 8) & 1);
      for (let i = 9; i < 15; i++) setFunc(14 - i, 8, (bits >>> i) & 1);

      for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, (bits >>> i) & 1);
      for (let i = 8; i < 15; i++) setFunc(8, size - 15 + i, (bits >>> i) & 1);
    };

    const calcPenalty = () => {
      let penalty = 0;
      for (let y = 0; y < size; y++) {
        let runColor = modules[y][0], runLen = 1;
        for (let x = 1; x < size; x++) {
          if (modules[y][x] === runColor) {
            runLen++;
            if (runLen === 5) penalty += 3;
            else if (runLen > 5) penalty += 1;
          } else {
            runColor = modules[y][x];
            runLen = 1;
          }
        }
      }
      for (let x = 0; x < size; x++) {
        let runColor = modules[0][x], runLen = 1;
        for (let y = 1; y < size; y++) {
          if (modules[y][x] === runColor) {
            runLen++;
            if (runLen === 5) penalty += 3;
            else if (runLen > 5) penalty += 1;
          } else {
            runColor = modules[y][x];
            runLen = 1;
          }
        }
      }
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const c = modules[y][x];
          if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
            penalty += 3;
          }
        }
      }
      return penalty;
    };

    let bestMask = 0;
    let minPenalty = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMaskAndFormat(m);
      const p = calcPenalty();
      if (p < minPenalty) {
        minPenalty = p;
        bestMask = m;
      }
      applyMaskAndFormat(m); // Undo mask
    }
    applyMaskAndFormat(bestMask);
    return modules;
  }

  return {
    toCanvas(canvasEl, text, opts = {}, cb) {
      try {
        const width = opts.width || 260;
        const margin = opts.margin ?? 2;
        const ecc = opts.errorCorrectionLevel || "M";
        const dark = (opts.color && opts.color.dark) || "#000000";
        const light = (opts.color && opts.color.light) || "#ffffff";

        const matrix = encodeMatrix(text, ecc);
        const count = matrix.length;
        const totalModules = count + margin * 2;
        const scale = width / totalModules;

        canvasEl.width = width;
        canvasEl.height = width;
        const ctx = canvasEl.getContext("2d");

        ctx.fillStyle = light;
        ctx.fillRect(0, 0, width, width);

        ctx.fillStyle = dark;
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (matrix[r][c]) {
              const x = Math.round((c + margin) * scale);
              const y = Math.round((r + margin) * scale);
              const w = Math.round((c + margin + 1) * scale) - x;
              const h = Math.round((r + margin + 1) * scale) - y;
              ctx.fillRect(x, y, w, h);
            }
          }
        }
        if (cb) cb(null);
      } catch (err) {
        if (cb) cb(err);
      }
    }
  };
})();
