/* ============================================================================
 * BootFriend Tools Engine (Pure JS, zero dependencies)
 * Shared by both WSC Web Edition and Desktop Studio.
 *
 * Features:
 *  - Parse & render 2KB WonderSwan Color / SwanCrystal internal .eeprom splashes
 *  - Convert images (PNG/JPG/BMP) into deduplicated 1bpp/2bpp 2KB .eeprom images
 *  - Generate clean original demo splashes (no copyrighted assets required)
 *  - Inspect & wrap BootFriend .bfb multiboot files ('bF' + LE load address)
 *  - Optional WebSerial sender for Chrome/Edge + USB-to-EXT serial adapters
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WSCBootFriend = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EEPROM_SIZE = 2048;
  const SPLASH_BASE = 0x0080;
  const SPLASH_MAX_STD = 0x03BD;
  const SPLASH_MAX_ABS = 0x0780;
  const SCREEN_W = 224;
  const SCREEN_H = 144;
  const BFB_RAM_MIN = 0x6800;
  const BFB_RAM_MAX = 0xFDFF;

  function u16le(buf, off) {
    return buf[off] | (buf[off + 1] << 8);
  }
  function u32le(buf, off) {
    return (
      (buf[off] |
        (buf[off + 1] << 8) |
        (buf[off + 2] << 16) |
        (buf[off + 3] << 24)) >>>
      0
    );
  }
  function writeU16le(buf, off, val) {
    buf[off] = val & 0xff;
    buf[off + 1] = (val >>> 8) & 0xff;
  }
  function writeU32le(buf, off, val) {
    buf[off] = val & 0xff;
    buf[off + 1] = (val >>> 8) & 0xff;
    buf[off + 2] = (val >>> 16) & 0xff;
    buf[off + 3] = (val >>> 24) & 0xff;
  }

  // Standard IEEE CRC32
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32Hex(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return ((c ^ 0xffffffff) >>> 0).toString(16).toUpperCase().padStart(8, "0");
  }

  function bgr12ToRgb(val) {
    return [
      ((val >> 8) & 0x0f) * 17,
      ((val >> 4) & 0x0f) * 17,
      (val & 0x0f) * 17,
    ];
  }

  function rgbToBgr12(r, g, b) {
    const rr = Math.max(0, Math.min(15, Math.round(r / 17)));
    const gg = Math.max(0, Math.min(15, Math.round(g / 17)));
    const bb = Math.max(0, Math.min(15, Math.round(b / 17)));
    return (rr << 8) | (gg << 4) | bb;
  }

  function bgr12ToHex(val) {
    const [r, g, b] = bgr12ToRgb(val);
    return (
      "#" +
      r.toString(16).padStart(2, "0") +
      g.toString(16).padStart(2, "0") +
      b.toString(16).padStart(2, "0")
    );
  }

  function parseEepromSplash(input) {
    const data = input instanceof Uint8Array ? input : new Uint8Array(input);
    const warnings = [];
    if (data.length !== EEPROM_SIZE) {
      warnings.push(
        `size ${data.length}B != ${EEPROM_SIZE}B`
      );
    }
    if (data.length < SPLASH_BASE + 36) {
      return {
        ok: false,
        error: "File too small to contain bootsplash_t at 0x0080",
        sizeBytes: data.length,
        warnings,
      };
    }

    const consoleFlags = data[SPLASH_BASE + 3];
    const consoleNameColor = data[SPLASH_BASE + 4];
    const sizeFlag = data[SPLASH_BASE + 6];
    const startFrame = data[SPLASH_BASE + 7];
    const endFrame = data[SPLASH_BASE + 8];
    const spriteCount = data[SPLASH_BASE + 9];
    const paletteFlags = data[SPLASH_BASE + 10];
    const tilesCount = data[SPLASH_BASE + 11];
    const palOffset = u16le(data, SPLASH_BASE + 12);
    const tsOffset = u16le(data, SPLASH_BASE + 14);
    const tmOffset = u16le(data, SPLASH_BASE + 16);
    const hDest = u16le(data, SPLASH_BASE + 18);
    const vDest = u16le(data, SPLASH_BASE + 20);
    const tmW = data[SPLASH_BASE + 22];
    const tmH = data[SPLASH_BASE + 23];
    const codePtr = u32le(data, SPLASH_BASE + 24);
    const posH = [data[SPLASH_BASE + 28], data[SPLASH_BASE + 29]];
    const posV = [data[SPLASH_BASE + 30], data[SPLASH_BASE + 31]];

    const splashEnabled = (consoleFlags & 0x80) !== 0;
    const is2bpp = (paletteFlags & 0x80) !== 0;
    const palCount = paletteFlags & 0x7f;
    const colorsPerPal = is2bpp ? 4 : 2;
    const bytesPerPal = colorsPerPal * 2;
    const tileBytes = is2bpp ? 16 : 8;

    const palAbs = SPLASH_BASE + palOffset;
    const tsAbs = SPLASH_BASE + tsOffset;
    const tmAbs = SPLASH_BASE + tmOffset;

    const palLen = palCount * bytesPerPal;
    const tsLen = tilesCount * tileBytes;
    const tmLen = tmW * tmH * 2;
    const usedBytes = Math.max(palOffset + palLen, tsOffset + tsLen, tmOffset + tmLen);
    const usedEndAbs = SPLASH_BASE + usedBytes;

    if (!splashEnabled) {
      warnings.push("splash_disabled");
    }
    if (usedEndAbs > data.length) {
      warnings.push("out_of_bounds");
    } else if (usedBytes > SPLASH_MAX_STD) {
      warnings.push("over_standard_03bd");
    }

    const palettesRgb = [];
    const palettesHex = [];
    for (let p = 0; p < palCount; p++) {
      const rgbList = [];
      const hexList = [];
      for (let c = 0; c < colorsPerPal; c++) {
        const off = palAbs + p * bytesPerPal + c * 2;
        const word = off + 2 <= data.length ? u16le(data, off) : 0;
        rgbList.push(bgr12ToRgb(word));
        hexList.push(bgr12ToHex(word));
      }
      palettesRgb.push(rgbList);
      palettesHex.push(hexList);
    }

    return {
      ok: true,
      raw: data,
      sizeBytes: data.length,
      crc32: crc32Hex(data),
      consoleFlags,
      consoleNameColor,
      sizeFlag,
      splashEnabled,
      startFrame,
      endFrame,
      spriteCount,
      paletteFlags,
      is2bpp,
      bpp: is2bpp ? 2 : 1,
      palCount,
      tilesCount,
      palOffset,
      tsOffset,
      tmOffset,
      palAbs,
      tsAbs,
      tmAbs,
      hDest,
      vDest,
      tmW,
      tmH,
      codePtr,
      posH,
      posV,
      usedBytes,
      usedEndAbs,
      remainingBytes: Math.max(0, data.length - usedEndAbs),
      palettesRgb,
      palettesHex,
      sound: parseEepromSound(data),
      hasCustomCode: codePtr !== 0 && (data[SPLASH_BASE + (codePtr & 0xffff)] !== 0xcb),
      warnings,
    };
  }

  // Parse native WonderSwan bootsplash sound table at offset 0x00A2 (relative 0x0022)
  function parseEepromSound(data) {
    if (!data || data.length < SPLASH_BASE + 0x2c) {
      return { enabled: false, sampleOffset: 0, samples: [], channels: [] };
    }
    const sampleOff = u16le(data, SPLASH_BASE + 0x22);
    const chOffs = [];
    for (let i = 0; i < 4; i++) {
      chOffs.push(u16le(data, SPLASH_BASE + 0x24 + i * 2));
    }
    const validChs = chOffs.filter((o) => o !== 0xffff && o !== 0 && SPLASH_BASE + o < data.length);
    if (sampleOff === 0xffff || sampleOff === 0 || validChs.length === 0) {
      return { enabled: false, sampleOffset: sampleOff, chOffs, samples: [], channels: [] };
    }
    const sampleAbs = SPLASH_BASE + sampleOff;
    const firstChRel = Math.min.apply(null, validChs);
    const sampleByteLen = Math.max(0, Math.min(64, firstChRel - sampleOff));
    const numSamples = Math.floor(sampleByteLen / 16);
    const samples = [];
    for (let s = 0; s < numSamples; s++) {
      const wave = [];
      for (let i = 0; i < 16; i++) {
        const b = data[sampleAbs + s * 16 + i] || 0;
        wave.push((b & 0x0f) / 15 * 2 - 1);
        wave.push(((b >> 4) & 0x0f) / 15 * 2 - 1);
      }
      samples.push(wave);
    }

    const channels = [];
    for (let c = 0; c < 4; c++) {
      const co = chOffs[c];
      const notes = [];
      if (co !== 0xffff && co !== 0 && SPLASH_BASE + co < data.length) {
        let p = SPLASH_BASE + co;
        let totalFrames = 0;
        for (let guard = 0; guard < 120 && p + 4 <= data.length; guard++) {
          const pitch = u16le(data, p);
          const vol = data[p + 2];
          const dur = data[p + 3];
          p += 4;
          if (dur === 0 || pitch === 0xffff) {
            break;
          }
          const isHalt = (pitch & 0x8000) !== 0;
          const period = pitch & 0x07ff;
          const freq = (pitch & 0x7fff) > 0 && period < 2048 ? 3072000 / (32 * (2048 - period)) : 0;
          const volL = (vol & 0x0f) / 15;
          const volR = ((vol >> 4) & 0x0f) / 15;
          const gain = (pitch & 0x7fff) > 0 ? Math.max(volL, volR) : 0;
          const stepDur = Math.min(dur, 64);
          notes.push({ startFrame: totalFrames, durFrames: stepDur, freq, gain, pitch, vol, dur });
          totalFrames += stepDur;
          if (isHalt || totalFrames > 360) break;
        }
      }
      channels.push(notes);
    }

    return {
      enabled: channels.some((ch) => ch.length > 0) && samples.length > 0,
      sampleOffset: sampleOff,
      chOffs,
      samples,
      channels,
    };
  }

  // Play decoded WonderSwan native sound via WebAudio API
  let activeAudioCtx = null;
  function playSplashSound(splash, onEnd) {
    if (!splash || !splash.sound || !splash.sound.enabled) return null;
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (activeAudioCtx) { try { activeAudioCtx.close(); } catch (_) {} }
      const ctx = new AudioCtx();
      activeAudioCtx = ctx;
      const now = ctx.currentTime + 0.03;
      const fps = 75.47;
      const snd = splash.sound;
      let maxEnd = 0;

      snd.channels.forEach((notes, chIdx) => {
        if (!notes || notes.length === 0) return;
        const wave = snd.samples[Math.min(chIdx, snd.samples.length - 1)] || snd.samples[0];
        const N = wave.length;
        const real = new Float32Array(17);
        const imag = new Float32Array(17);
        for (let k = 1; k <= 16; k++) {
          let re = 0, im = 0;
          for (let n = 0; n < N; n++) {
            const ang = (2 * Math.PI * k * n) / N;
            re += wave[n] * Math.cos(ang);
            im -= wave[n] * Math.sin(ang);
          }
          real[k] = (2 * re) / N;
          imag[k] = (2 * im) / N;
        }
        const pw = ctx.createPeriodicWave(real, imag, { disableNormalization: false });

        notes.forEach((note) => {
          const t0 = now + note.startFrame / fps;
          const t1 = t0 + Math.max(0.015, note.durFrames / fps);
          if (t1 > maxEnd) maxEnd = t1;
          if (note.gain <= 0.01 || note.freq < 40 || note.freq > 12000) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.setPeriodicWave(pw);
          osc.frequency.setValueAtTime(note.freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(note.gain * 0.14, t0 + 0.006);
          gain.gain.setValueAtTime(note.gain * 0.13, Math.max(t0 + 0.007, t1 - 0.008));
          gain.gain.linearRampToValueAtTime(0.0001, t1);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t1 + 0.01);
        });
      });

      const ms = Math.max(100, Math.round((maxEnd - ctx.currentTime) * 1000) + 120);
      const timer = setTimeout(() => {
        if (typeof onEnd === "function") onEnd();
      }, ms);
      return { stop: () => { clearTimeout(timer); try { ctx.close(); } catch (_) {} } };
    } catch (_) {
      return null;
    }
  }

  // Real 16-bit V30MZ (x86-16) per-frame animation callbacks invoked via CALL FAR [0x0600:codeOff]
  function buildAnimCode(animMode) {
    if (!animMode || animMode === "none") return new Uint8Array([0xcb]); // RETF
    if (animMode === "slide_y") {
      // Smooth drop-in via SCR1_Y (port 0x11)
      return new Uint8Array([
        0x60, 0x36, 0x8a, 0x06, 0x10, 0x70, 0x3c, 0x20,
        0x73, 0x0b, 0x2c, 0x20, 0xd0, 0xe0, 0xe6, 0x11,
        0x36, 0xfe, 0x06, 0x10, 0x70, 0x61, 0xcb,
      ]);
    }
    if (animMode === "slide_x") {
      // Smooth slide-in via SCR1_X (port 0x10)
      return new Uint8Array([
        0x60, 0x36, 0x8a, 0x06, 0x10, 0x70, 0x3c, 0x20,
        0x73, 0x0b, 0x2c, 0x20, 0xd0, 0xe0, 0xe6, 0x10,
        0x36, 0xfe, 0x06, 0x10, 0x70, 0x61, 0xcb,
      ]);
    }
    if (animMode === "bounce") {
      // Gentle vertical bobbing via SCR1_Y (port 0x11)
      return new Uint8Array([
        0x60, 0x36, 0x8a, 0x06, 0x10, 0x70, 0x36, 0xfe,
        0x06, 0x10, 0x70, 0x24, 0x0f, 0x3c, 0x08, 0x72,
        0x04, 0xf6, 0xd8, 0x04, 0x10, 0x2c, 0x04, 0xe6,
        0x11, 0x61, 0xcb,
      ]);
    }
    if (animMode === "pulse") {
      // Subtle palette shimmer on palette 0 color 1 (WS RAM 0xFE02)
      return new Uint8Array([
        0x60, 0x36, 0x8a, 0x06, 0x10, 0x70, 0x36, 0xfe,
        0x06, 0x10, 0x70, 0x24, 0x0f, 0xc0, 0xe8, 0x01,
        0x36, 0x88, 0x06, 0x02, 0xfe, 0x61, 0xcb,
      ]);
    }
    return new Uint8Array([0xcb]);
  }

  // Native WonderSwan bootsplash sound presets (16-byte sawtooth waveform + PPPP VV DD)
  function buildSoundPreset(preset) {
    if (!preset || preset === "none") return null;
    const sample = new Uint8Array([
      0xff, 0xee, 0xdd, 0xcc, 0xbb, 0xaa, 0x99, 0x88,
      0x77, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11, 0x00,
    ]);
    const f2p = (hz) => Math.max(0, Math.min(2047, Math.round(2048 - 96000 / hz)));
    const mkNote = (hz, vol, dur, halt) => {
      const p = (hz > 0 ? f2p(hz) : 0) | (halt ? 0x8000 : 0);
      return [p & 0xff, (p >> 8) & 0xff, vol & 0xff, dur & 0xff];
    };
    const end = [0x00, 0x80, 0x00, 0x01]; // pitch bit15=1 halts channel cleanly on real Boot ROM
    let ch0 = [];
    const digiWave = new Uint8Array([
      0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0xee, 0xee, 0xee, 0xee, 0xee, 0xee, 0xee, 0xee,
      0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11,
    ]);
    if (preset === "digivice") {
      const dCh0 = [].concat(
        mkNote(987.77, 0x88, 4, false), mkNote(0, 0x00, 2, false),
        mkNote(1318.51, 0x99, 4, false), mkNote(0, 0x00, 2, false),
        mkNote(987.77, 0x88, 4, false), mkNote(0, 0x00, 2, false),
        mkNote(1318.51, 0x99, 5, false), mkNote(1479.98, 0x99, 5, false), mkNote(1661.22, 0xaa, 5, false),
        mkNote(1975.53, 0xbb, 12, false), mkNote(1975.53, 0x77, 8, false), mkNote(1975.53, 0x33, 6, false),
        end
      );
      const dCh1 = [].concat(
        mkNote(0, 0x00, 18, false),
        mkNote(659.25, 0x55, 5, false), mkNote(739.99, 0x55, 5, false), mkNote(830.61, 0x66, 5, false),
        mkNote(987.77, 0x77, 12, false), mkNote(987.77, 0x44, 8, false), mkNote(987.77, 0x22, 6, false),
        end
      );
      return { sample: digiWave, channels: [new Uint8Array(dCh0), new Uint8Array(dCh1)] };
    }
    if (preset === "digivice_evo") {
      const eCh0 = [].concat(
        mkNote(1046.5, 0x99, 4, false), mkNote(1567.98, 0x99, 4, false),
        mkNote(1046.5, 0x99, 4, false), mkNote(1567.98, 0x99, 4, false),
        mkNote(1174.66, 0xaa, 3, false), mkNote(1760.0, 0xaa, 3, false),
        mkNote(1174.66, 0xaa, 3, false), mkNote(1760.0, 0xaa, 3, false),
        mkNote(1318.51, 0xbb, 2, false), mkNote(1975.53, 0xbb, 2, false),
        mkNote(1318.51, 0xbb, 2, false), mkNote(1975.53, 0xbb, 2, false),
        mkNote(2093.0, 0xcc, 14, false), mkNote(2093.0, 0x88, 9, false), mkNote(2093.0, 0x44, 7, false),
        end
      );
      const eCh1 = [].concat(
        mkNote(0, 0x00, 16, false),
        mkNote(587.33, 0x55, 6, false), mkNote(587.33, 0x55, 6, false),
        mkNote(659.25, 0x66, 4, false), mkNote(659.25, 0x66, 4, false),
        mkNote(1046.5, 0x88, 14, false), mkNote(1046.5, 0x55, 9, false), mkNote(1046.5, 0x22, 7, false),
        end
      );
      return { sample: digiWave, channels: [new Uint8Array(eCh0), new Uint8Array(eCh1)] };
    }
    if (preset === "digivice_battle") {
      const bCh0 = [].concat(
        mkNote(1760.0, 0xbb, 4, false), mkNote(1318.51, 0x99, 4, false), mkNote(0, 0x00, 3, false),
        mkNote(1760.0, 0xbb, 4, false), mkNote(1318.51, 0x99, 4, false), mkNote(0, 0x00, 4, false),
        mkNote(880.0, 0xaa, 4, false), mkNote(1174.66, 0xaa, 4, false), mkNote(1318.51, 0xbb, 4, false),
        mkNote(1760.0, 0xcc, 16, false), mkNote(1760.0, 0x66, 8, false),
        end
      );
      const bCh1 = [].concat(
        mkNote(440.0, 0x66, 8, false), mkNote(0, 0x00, 3, false),
        mkNote(440.0, 0x66, 8, false), mkNote(0, 0x00, 4, false),
        mkNote(440.0, 0x77, 4, false), mkNote(587.33, 0x77, 4, false), mkNote(659.25, 0x88, 4, false),
        mkNote(880.0, 0x99, 16, false), mkNote(880.0, 0x44, 8, false),
        end
      );
      return { sample: digiWave, channels: [new Uint8Array(bCh0), new Uint8Array(bCh1)] };
    }
    if (preset === "digivice_hatch") {
      const hCh0 = [].concat(
        mkNote(523.25, 0x88, 4, false), mkNote(659.25, 0x88, 4, false), mkNote(0, 0x00, 3, false),
        mkNote(587.33, 0x88, 4, false), mkNote(783.99, 0x99, 4, false), mkNote(0, 0x00, 3, false),
        mkNote(659.25, 0x99, 4, false), mkNote(783.99, 0x99, 4, false), mkNote(1046.5, 0xaa, 5, false),
        mkNote(1318.51, 0xbb, 6, false), mkNote(1567.98, 0xbb, 14, false), mkNote(1567.98, 0x55, 8, false),
        end
      );
      const hCh1 = [].concat(
        mkNote(0, 0x00, 22, false),
        mkNote(523.25, 0x55, 8, false), mkNote(659.25, 0x66, 11, false),
        mkNote(783.99, 0x77, 14, false), mkNote(783.99, 0x33, 8, false),
        end
      );
      return { sample: digiWave, channels: [new Uint8Array(hCh0), new Uint8Array(hCh1)] };
    }
    if (preset === "chime") {
      ch0 = [].concat(mkNote(523.25, 0x88, 8, false), mkNote(783.99, 0x99, 8, false), mkNote(1046.5, 0xaa, 18, false), end);
    } else if (preset === "fanfare") {
      ch0 = [].concat(mkNote(392.0, 0x88, 6, false), mkNote(523.25, 0x88, 6, false), mkNote(659.25, 0x99, 6, false), mkNote(783.99, 0xaa, 20, false), end);
    } else if (preset === "blip") {
      ch0 = [].concat(mkNote(880.0, 0x99, 5, false), mkNote(1318.5, 0xaa, 9, false), end);
    }
    if (ch0.length === 0) return null;
    return { sample, channels: [new Uint8Array(ch0)] };
  }

  function decodeTilePixels(data, tileAbs, is2bpp) {
    const out = new Uint8Array(64);
    for (let y = 0; y < 8; y++) {
      if (is2bpp) {
        const b0 = data[tileAbs + y * 2] || 0;
        const b1 = data[tileAbs + y * 2 + 1] || 0;
        for (let x = 0; x < 8; x++) {
          const shift = 7 - x;
          out[y * 8 + x] = ((b0 >> shift) & 1) | (((b1 >> shift) & 1) << 1);
        }
      } else {
        const b0 = data[tileAbs + y] || 0;
        for (let x = 0; x < 8; x++) {
          out[y * 8 + x] = (b0 >> (7 - x)) & 1;
        }
      }
    }
    return out;
  }

  function renderSplashToCanvas(splash, canvas, opts) {
    if (!splash || !splash.ok || !canvas) return;
    const o = opts || {};
    const ctx = canvas.getContext("2d");
    canvas.width = SCREEN_W;
    canvas.height = SCREEN_H;

    // Background color from palette 0 color 0 (or clean white/light fallback)
    const bg = (splash.palettesRgb[0] && splash.palettesRgb[0][0]) || [244, 246, 250];
    ctx.fillStyle = o.bgColor || `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Optional animation progress (0..1) + real motion mode preview
    const progress = typeof o.progress === "number" ? Math.max(0, Math.min(1, o.progress)) : 1;
    const animMode = o.animMode || "none";
    const fadeAlpha = animMode === "none" ? 1 : (progress < 0.12 ? progress / 0.12 : 1);
    let offsetX = 0;
    let offsetY = 0;
    if (animMode === "slide_y") {
      offsetY = progress < 0.45 ? Math.round((1 - progress / 0.45) * -48) : 0;
    } else if (animMode === "slide_x") {
      offsetX = progress < 0.45 ? Math.round((1 - progress / 0.45) * 64) : 0;
    } else if (animMode === "bounce") {
      const f = Math.floor(progress * 64) & 15;
      offsetY = (f < 8 ? f : 16 - f) - 4;
    }

    const tw = Math.min(32, splash.tmW || 0);
    const th = Math.min(32, splash.tmH || 0);
    if (tw <= 0 || th <= 0) return;

    // Detect dynamic V30MZ-code-driven official dumps (tiny tilemap or all-black init palette)
    const pal0 = splash.palettesRgb && splash.palettesRgb[0];
    const allBlackPal = Array.isArray(pal0) && pal0.every((c) => c[0] === 0 && c[1] === 0 && c[2] === 0);
    const isCodeDriven = !!splash.hasCustomCode && (tw * th <= 16 || allBlackPal);
    if (isCodeDriven) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("V30MZ Code-Driven Splash", SCREEN_W / 2, 46);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "9px sans-serif";
      ctx.fillText(`Map: ${tw}×${th} | ${splash.tilesCount} tiles | ${splash.bpp}bpp`, SCREEN_W / 2, 66);
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("Preview full anim in higan / ares", SCREEN_W / 2, 86);
      ctx.fillText("(click Play to hear native audio)", SCREEN_W / 2, 102);
      if (o.showConsoleText !== false) {
        ctx.fillStyle = "rgba(226,232,240,0.85)";
        ctx.font = "bold 10px monospace";
        ctx.fillText("WonderSwan Color", SCREEN_W / 2, SCREEN_H - 14);
      }
      return;
    }

    const img = ctx.getImageData(0, 0, SCREEN_W, SCREEN_H);
    const buf = img.data;
    const tileBytes = splash.is2bpp ? 16 : 8;

    // Center tilemap on 224x144 WonderSwan LCD for crisp WYSIWYG preview
    const startX = Math.floor((SCREEN_W - tw * 8) / 2) + offsetX;
    const startY = Math.floor((SCREEN_H - th * 8) / 2) - 8 + offsetY;

    for (let ty = 0; ty < th; ty++) {
      for (let tx = 0; tx < tw; tx++) {
        const entryOff = splash.tmAbs + (ty * tw + tx) * 2;
        if (entryOff + 2 > splash.raw.length) continue;
        const entry = u16le(splash.raw, entryOff);
        const rawTileIdx = entry & 0x01ff;
        // WonderSwan Boot ROM loads built-in font at tiles 0x00..0x2D; custom splash tiles start at 0x2E
        const tileIdx = rawTileIdx >= 0x2e ? rawTileIdx - 0x2e : rawTileIdx;
        const palIdx = (entry >> 9) & 0x000f;
        const hFlip = (entry & 0x4000) !== 0;
        const vFlip = (entry & 0x8000) !== 0;
        if (tileIdx >= splash.tilesCount) continue;
        const pal = splash.palettesRgb[palIdx] || splash.palettesRgb[0];
        if (!pal) continue;

        const tileAbs = splash.tsAbs + tileIdx * tileBytes;
        if (tileAbs + tileBytes > splash.raw.length) continue;
        const pixels = decodeTilePixels(splash.raw, tileAbs, splash.is2bpp);

        for (let py = 0; py < 8; py++) {
          const sy = startY + ty * 8 + py;
          if (sy < 0 || sy >= SCREEN_H) continue;
          const srcY = vFlip ? 7 - py : py;
          for (let px = 0; px < 8; px++) {
            const sx = startX + tx * 8 + px;
            if (sx < 0 || sx >= SCREEN_W) continue;
            const srcX = hFlip ? 7 - px : px;
            const ci = pixels[srcY * 8 + srcX];
            const rgb = pal[ci] || pal[0];
            const di = (sy * SCREEN_W + sx) * 4;
            buf[di] = Math.round(bg[0] + (rgb[0] - bg[0]) * fadeAlpha);
            buf[di + 1] = Math.round(bg[1] + (rgb[1] - bg[1]) * fadeAlpha);
            buf[di + 2] = Math.round(bg[2] + (rgb[2] - bg[2]) * fadeAlpha);
            buf[di + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle console name text at bottom (matches Bandai Boot ROM look)
    if (o.showConsoleText !== false) {
      const lum = (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 1000;
      ctx.fillStyle = lum > 130 ? `rgba(20,28,46,${(0.75 * fadeAlpha).toFixed(2)})` : `rgba(232,240,255,${(0.85 * fadeAlpha).toFixed(2)})`;
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("WonderSwan Color", SCREEN_W / 2, SCREEN_H - 14);
    }
  }

  function colorDist2(a, b) {
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
  }

  function quantizePalette(rgba, count) {
    // Simple deterministic luminance-bucket quantization (fast, offline, reliable)
    const samples = [];
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3] < 128) continue;
      samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
    if (samples.length === 0) {
      const base = [];
      for (let i = 0; i < count; i++) {
        const v = Math.round((i / Math.max(1, count - 1)) * 255);
        base.push(rgbToBgr12(v, v, v));
      }
      return base;
    }
    samples.sort((a, b) => (a[0] * 299 + a[1] * 587 + a[2] * 114) - (b[0] * 299 + b[1] * 587 + b[2] * 114));
    const palette = [];
    for (let k = 0; k < count; k++) {
      const lo = Math.floor((k * samples.length) / count);
      const hi = Math.max(lo + 1, Math.floor(((k + 1) * samples.length) / count));
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let i = lo; i < hi; i++) {
        sr += samples[i][0];
        sg += samples[i][1];
        sb += samples[i][2];
        n++;
      }
      palette.push(rgbToBgr12(sr / n, sg / n, sb / n));
    }
    return palette;
  }

  function buildEepromFromRgba(rgba, width, height, opts) {
    const o = opts || {};
    const is2bpp = o.bpp !== 1;
    const colorsPerPal = is2bpp ? 4 : 2;
    const startFrame = Math.max(0, Math.min(255, Number(o.startFrame ?? 32)));
    const endFrame = Math.max(startFrame, Math.min(255, Number(o.endFrame ?? 180)));
    const tmW = Math.floor(width / 8);
    const tmH = Math.floor(height / 8);

    const paletteBgr12 = Array.isArray(o.paletteBgr12) && o.paletteBgr12.length === colorsPerPal
      ? o.paletteBgr12
      : quantizePalette(rgba, colorsPerPal);
    const palRgb = paletteBgr12.map(bgr12ToRgb);

    // Encode tiles with deduplication
    const tileBytes = is2bpp ? 16 : 8;
    const uniqueTiles = [];
    const tileMapHash = new Map();
    const tilemap = new Uint16Array(tmW * tmH);

    for (let ty = 0; ty < tmH; ty++) {
      for (let tx = 0; tx < tmW; tx++) {
        const tbuf = new Uint8Array(tileBytes);
        for (let py = 0; py < 8; py++) {
          let b0 = 0;
          let b1 = 0;
          for (let px = 0; px < 8; px++) {
            const idx = ((ty * 8 + py) * width + (tx * 8 + px)) * 4;
            const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2], a = rgba[idx + 3];
            let ci = 0;
            if (a >= 128) {
              let best = 1e18;
              for (let c = 0; c < palRgb.length; c++) {
                const d = colorDist2([r, g, b], palRgb[c]);
                if (d < best) { best = d; ci = c; }
              }
            }
            const shift = 7 - px;
            if (ci & 1) b0 |= 1 << shift;
            if (is2bpp && (ci & 2)) b1 |= 1 << shift;
          }
          if (is2bpp) {
            tbuf[py * 2] = b0;
            tbuf[py * 2 + 1] = b1;
          } else {
            tbuf[py] = b0;
          }
        }
        const key = Array.from(tbuf).join(",");
        let ti = tileMapHash.get(key);
        if (ti === undefined) {
          ti = uniqueTiles.length;
          tileMapHash.set(key, ti);
          uniqueTiles.push(tbuf);
        }
        // Custom splash tiles are loaded into VRAM starting at tile index 0x2E (46)
        tilemap[ty * tmW + tx] = (ti + 0x2e) & 0x01ff;
      }
    }

    const palOffset = 0x0036;
    const palLen = colorsPerPal * 2;
    const tsOffset = palOffset + palLen;
    const tsLen = uniqueTiles.length * tileBytes;
    const tmOffset = tsOffset + tsLen;
    const tmLen = tilemap.length * 2;

    // Real V30MZ animation callback code + native WonderSwan sound table
    const animCode = buildAnimCode(o.animMode || "none");
    const codeOffset = tmOffset + tmLen;
    const codePtr = (0x0600 << 16) | (codeOffset & 0xffff);

    const sndPreset = buildSoundPreset(o.soundPreset || "none");
    const sndSampleOffset = codeOffset + animCode.length;
    let totalSplash = sndSampleOffset;
    const chOffsets = [0xffff, 0xffff, 0xffff, 0xffff];
    if (sndPreset) {
      let cur = sndSampleOffset + sndPreset.sample.length;
      sndPreset.channels.forEach((chBytes, i) => {
        if (i < 4) {
          chOffsets[i] = cur;
          cur += chBytes.length;
        }
      });
      totalSplash = cur;
    }
    const endAbs = SPLASH_BASE + totalSplash;

    const eeprom = new Uint8Array(EEPROM_SIZE);
    if (o.baseEeprom && o.baseEeprom.length === EEPROM_SIZE) {
      eeprom.set(o.baseEeprom);
      // Clear previous splash region only, keeping user header 0x0000..0x007F intact
      eeprom.fill(0, SPLASH_BASE, Math.min(EEPROM_SIZE, SPLASH_BASE + 0x0700));
    }

    // Standard WonderSwan Color bootsplash_t header
    const rowStart = Math.max(0, Math.floor((18 - tmH) / 2) - 1);
    const colStart = Math.max(0, Math.floor((28 - tmW) / 2));
    const hDest = 0x0800 + rowStart * 64 + colStart * 2;
    const vDest = 0x0800 + colStart * 64 + rowStart * 2;

    eeprom[SPLASH_BASE + 3] = 0x83; // Enable custom boot splash
    eeprom[SPLASH_BASE + 4] = 0x00;
    eeprom[SPLASH_BASE + 5] = 0x00;
    eeprom[SPLASH_BASE + 6] = 0x01; // size flag (up to 0x3BD standard)
    eeprom[SPLASH_BASE + 7] = startFrame;
    eeprom[SPLASH_BASE + 8] = endFrame;
    eeprom[SPLASH_BASE + 9] = 0x00;
    eeprom[SPLASH_BASE + 10] = (is2bpp ? 0x80 : 0x00) | 0x01; // 1 palette
    eeprom[SPLASH_BASE + 11] = Math.min(255, uniqueTiles.length);
    writeU16le(eeprom, SPLASH_BASE + 12, palOffset);
    writeU16le(eeprom, SPLASH_BASE + 14, tsOffset);
    writeU16le(eeprom, SPLASH_BASE + 16, tmOffset);
    writeU16le(eeprom, SPLASH_BASE + 18, hDest);
    writeU16le(eeprom, SPLASH_BASE + 20, vDest);
    eeprom[SPLASH_BASE + 22] = tmW;
    eeprom[SPLASH_BASE + 23] = tmH;
    writeU32le(eeprom, SPLASH_BASE + 24, codePtr);
    eeprom[SPLASH_BASE + 28] = 0x70;
    eeprom[SPLASH_BASE + 29] = 0x6c;
    eeprom[SPLASH_BASE + 30] = 0x44;
    eeprom[SPLASH_BASE + 31] = 0x48;
    // Write native sound header at 0x0080 + 0x22
    writeU16le(eeprom, SPLASH_BASE + 0x22, sndPreset ? sndSampleOffset : 0xffff);
    for (let i = 0; i < 4; i++) {
      writeU16le(eeprom, SPLASH_BASE + 0x24 + i * 2, chOffsets[i]);
    }

    // Write palette
    for (let i = 0; i < paletteBgr12.length; i++) {
      writeU16le(eeprom, SPLASH_BASE + palOffset + i * 2, paletteBgr12[i]);
    }
    // Write tiles
    for (let i = 0; i < uniqueTiles.length; i++) {
      const dst = SPLASH_BASE + tsOffset + i * tileBytes;
      if (dst + tileBytes <= EEPROM_SIZE) {
        eeprom.set(uniqueTiles[i], dst);
      }
    }
    // Write tilemap
    for (let i = 0; i < tilemap.length; i++) {
      const dst = SPLASH_BASE + tmOffset + i * 2;
      if (dst + 2 <= EEPROM_SIZE) {
        writeU16le(eeprom, dst, tilemap[i]);
      }
    }
    // Write V30MZ animation code
    if (SPLASH_BASE + codeOffset + animCode.length <= EEPROM_SIZE) {
      eeprom.set(animCode, SPLASH_BASE + codeOffset);
    }
    // Write native sound sample & channel note streams
    if (sndPreset) {
      const sDst = SPLASH_BASE + sndSampleOffset;
      if (sDst + sndPreset.sample.length <= EEPROM_SIZE) {
        eeprom.set(sndPreset.sample, sDst);
      }
      sndPreset.channels.forEach((chBytes, i) => {
        if (i < 4 && chOffsets[i] !== 0xffff) {
          const cDst = SPLASH_BASE + chOffsets[i];
          if (cDst + chBytes.length <= EEPROM_SIZE) {
            eeprom.set(chBytes, cDst);
          }
        }
      });
    }

    const overflow = endAbs > SPLASH_MAX_ABS;
    const overStandard = totalSplash > SPLASH_MAX_STD;

    return {
      ok: !overflow,
      overflow,
      overStandard,
      eeprom,
      usedBytes: totalSplash,
      endAbs,
      limitStd: SPLASH_MAX_STD,
      limitAbs: SPLASH_MAX_ABS,
      uniqueTiles: uniqueTiles.length,
      tmW,
      tmH,
      bpp: is2bpp ? 2 : 1,
      palettesHex: [paletteBgr12.map(bgr12ToHex)],
      crc32: crc32Hex(eeprom),
    };
  }

  function createDemoSplash(presetName) {
    // Pure canvas-generated original demo splashes (safe for GitHub Pages)
    if (typeof document === "undefined") return null;
    const w = 112;
    const h = 40;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");

    if (presetName === "hualazimo7") {
      ctx.fillStyle = "#0e172a";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("HUALAZIMO7", w / 2, h / 2 - 4);
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 8px monospace";
      ctx.fillText("WSC STUDIO", w / 2, h / 2 + 10);
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("WSC BOOT", w / 2, h / 2);
    }

    const id = ctx.getImageData(0, 0, w, h);
    return buildEepromFromRgba(id.data, w, h, {
      bpp: 2,
      startFrame: 24,
      endFrame: 160,
    });
  }

  function parseBfb(input) {
    const data = input instanceof Uint8Array ? input : new Uint8Array(input);
    const warnings = [];
    if (data.length < 4) {
      return {
        ok: false,
        isBfb: false,
        error: "File too small (minimum 4 bytes: 'bF' + 2-byte LE load address)",
        sizeBytes: data.length,
      };
    }
    const isBfb = data[0] === 0x62 && data[1] === 0x46;
    const loadAddr = u16le(data, 2);
    const isPic = loadAddr === 0xffff;
    const payloadBytes = data.length - 4;
    const endAddr = isPic ? 0 : loadAddr + payloadBytes;

    if (!isBfb) warnings.push("missing_magic");
    if (isBfb && !isPic && (loadAddr < BFB_RAM_MIN || endAddr > BFB_RAM_MAX + 1)) {
      warnings.push("outside_ram_range");
    }
    if (payloadBytes === 0) warnings.push("empty_payload");

    return {
      ok: true,
      isBfb,
      magicHex: `${data[0].toString(16).toUpperCase().padStart(2, "0")} ${data[1].toString(16).toUpperCase().padStart(2, "0")}`,
      loadAddr,
      loadAddrHex: "0x" + loadAddr.toString(16).toUpperCase().padStart(4, "0"),
      isPic,
      endAddrHex: isPic ? "PIC" : "0x" + endAddr.toString(16).toUpperCase().padStart(4, "0"),
      payloadBytes,
      sizeBytes: data.length,
      crc32: crc32Hex(data),
      warnings,
    };
  }

  function wrapRawToBfb(rawInput, loadAddr) {
    const raw = rawInput instanceof Uint8Array ? rawInput : new Uint8Array(rawInput);
    const addr = (Number(loadAddr) || 0x6800) & 0xffff;
    const out = new Uint8Array(4 + raw.length);
    out[0] = 0x62; // 'b'
    out[1] = 0x46; // 'F'
    writeU16le(out, 2, addr);
    out.set(raw, 4);
    return out;
  }

  function hasWebSerial() {
    return typeof navigator !== "undefined" && !!navigator.serial;
  }

  async function sendBfbWebSerial(dataInput, baudRate, onLog) {
    const log = typeof onLog === "function" ? onLog : function () {};
    if (!hasWebSerial()) {
      return { ok: false, error: "WebSerial not supported in this browser (use Chrome/Edge on desktop)." };
    }
    const data = dataInput instanceof Uint8Array ? dataInput : new Uint8Array(dataInput);
    const info = parseBfb(data);
    if (!info.isBfb) {
      return { ok: false, error: "Invalid .bfb header (missing 'bF' magic)." };
    }
    let port = null;
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: Number(baudRate) || 38400 });
      const writer = port.writable.getWriter();
      const chunk = 256;
      for (let i = 0; i < data.length; i += chunk) {
        await writer.write(data.slice(i, i + chunk));
        log(`Sent ${Math.min(i + chunk, data.length)} / ${data.length} bytes`);
      }
      writer.releaseLock();
      await port.close();
      return { ok: true, bytesSent: data.length, crc32: info.crc32 };
    } catch (err) {
      try { if (port) await port.close(); } catch (_) {}
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }

  function downloadBytes(bytes, filename) {
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  return {
    EEPROM_SIZE,
    SPLASH_BASE,
    SPLASH_MAX_STD,
    SPLASH_MAX_ABS,
    SCREEN_W,
    SCREEN_H,
    parseEepromSplash,
    parseEepromSound,
    playSplashSound,
    buildAnimCode,
    buildSoundPreset,
    renderSplashToCanvas,
    buildEepromFromRgba,
    createDemoSplash,
    parseBfb,
    wrapRawToBfb,
    hasWebSerial,
    sendBfbWebSerial,
    downloadBytes,
    crc32Hex,
  };
});
