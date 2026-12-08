/* ==========================================================================
 * PCG Visual Lab — Standard FastStart ISO-BMFF H.264 MP4 Muxer (100% Offline)
 * Produces broadcast-standard, non-fragmented MP4 (ftyp + moov + mdat)
 * with BT.709 colr box & valid avcC — plays natively on iPhone (iOS),
 * Android, WeChat, Xiaohongshu, Douyin, Jianying, QuickTime & all browsers!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  function concatUint8(arrays) {
    let total = 0;
    for (let i = 0; i < arrays.length; i++) total += arrays[i].byteLength;
    const out = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < arrays.length; i++) {
      out.set(arrays[i], offset);
      offset += arrays[i].byteLength;
    }
    return out;
  }

  function u32(v) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v >>> 0, false);
    return b;
  }

  function u16(v) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v & 0xffff, false);
    return b;
  }

  function ascii(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return out;
  }

  function box(type, ...parts) {
    const payload = concatUint8(parts);
    return concatUint8([u32(payload.byteLength + 8), ascii(type), payload]);
  }

  function fullBox(type, version, flags, ...parts) {
    const vf = new Uint8Array(4);
    vf[0] = version & 0xff;
    vf[1] = (flags >>> 16) & 0xff;
    vf[2] = (flags >>> 8) & 0xff;
    vf[3] = flags & 0xff;
    return box(type, vf, ...parts);
  }

  // Split Annex-B byte stream into raw NAL units (fallback if encoder didn't emit AVCC)
  function splitAnnexBNals(bytes) {
    const nals = [];
    let i = 0;
    const len = bytes.length;
    const findStart = (pos) => {
      for (let p = pos; p < len - 3; p++) {
        if (bytes[p] === 0 && bytes[p + 1] === 0) {
          if (bytes[p + 2] === 1) return { pos: p, size: 3 };
          if (p + 3 < len && bytes[p + 2] === 0 && bytes[p + 3] === 1) return { pos: p, size: 4 };
        }
      }
      return null;
    };
    let cur = findStart(0);
    while (cur) {
      const dataStart = cur.pos + cur.size;
      const next = findStart(dataStart);
      const dataEnd = next ? next.pos : len;
      if (dataEnd > dataStart) {
        nals.push(bytes.subarray(dataStart, dataEnd));
      }
      cur = next;
    }
    return nals;
  }

  function isAnnexB(bytes) {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0 &&
      bytes[1] === 0 &&
      (bytes[2] === 1 || (bytes[2] === 0 && bytes[3] === 1))
    );
  }

  function buildAvcCFromSpsPps(sps, pps) {
    const profile = sps.length > 1 ? sps[1] : 0x4d;
    const compat = sps.length > 2 ? sps[2] : 0x40;
    const level = sps.length > 3 ? sps[3] : 0x28;
    return concatUint8([
      new Uint8Array([1, profile, compat, level, 0xff, 0xe1]),
      u16(sps.length),
      sps,
      new Uint8Array([1]),
      u16(pps.length),
      pps
    ]);
  }

  function annexBToAvcc(bytes) {
    const nals = splitAnnexBNals(bytes);
    let sps = null;
    let pps = null;
    const avccParts = [];
    for (let i = 0; i < nals.length; i++) {
      const nal = nals[i];
      const nalType = nal[0] & 0x1f;
      if (nalType === 7 && !sps) sps = nal;
      if (nalType === 8 && !pps) pps = nal;
      avccParts.push(u32(nal.length), nal);
    }
    return {
      data: concatUint8(avccParts),
      sps,
      pps
    };
  }

  class FastStartMP4Muxer {
    constructor(width, height, fps = 30) {
      this.width = width & ~1;
      this.height = height & ~1;
      this.fps = fps;
      this.timescale = 90000;
      this.defaultDelta = Math.round(this.timescale / fps);
      this.avcC = null;
      this.samples = []; // { data: Uint8Array, isKey: boolean, delta: number }
    }

    addVideoSample(rawBytes, isKey, decoderDescription) {
      let bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);

      if (decoderDescription && !this.avcC) {
        const desc = decoderDescription instanceof Uint8Array
          ? decoderDescription
          : new Uint8Array(decoderDescription);
        if (desc.length >= 7 && desc[0] === 1) {
          this.avcC = new Uint8Array(desc);
        }
      }

      if (isAnnexB(bytes)) {
        const conv = annexBToAvcc(bytes);
        bytes = conv.data;
        if (!this.avcC && conv.sps && conv.pps) {
          this.avcC = buildAvcCFromSpsPps(conv.sps, conv.pps);
        }
      }

      if (bytes.byteLength > 0) {
        this.samples.push({
          data: bytes,
          isKey: !!isKey,
          delta: this.defaultDelta
        });
      }
    }

    buildBlob() {
      const count = this.samples.length;
      if (count === 0) return null;

      // Fallback minimal avcC if somehow not provided
      const avcCData = this.avcC || new Uint8Array([1, 0x4d, 0x40, 0x28, 0xff, 0xe1, 0, 0, 1, 0, 0]);
      const totalDuration = count * this.defaultDelta;

      // 1. ftyp box (standard universally compatible MP4)
      const ftyp = box(
        'ftyp',
        ascii('isom'),
        u32(0x00000200),
        ascii('isom'),
        ascii('iso2'),
        ascii('avc1'),
        ascii('mp41')
      );

      // Helper to build moov given exact mdat payload offset
      const buildMoov = (mdatDataOffset) => {
        const identityMatrix = concatUint8([
          u32(0x00010000), u32(0), u32(0),
          u32(0), u32(0x00010000), u32(0),
          u32(0), u32(0), u32(0x40000000)
        ]);

        // mvhd
        const mvhd = fullBox(
          'mvhd', 0, 0,
          u32(0), u32(0),
          u32(this.timescale),
          u32(totalDuration),
          u32(0x00010000), // rate 1.0
          u16(0x0100),     // volume 1.0
          new Uint8Array(10),
          identityMatrix,
          new Uint8Array(24),
          u32(2) // next_track_ID
        );

        // tkhd
        const tkhd = fullBox(
          'tkhd', 0, 0x000003,
          u32(0), u32(0),
          u32(1), // track_ID
          u32(0),
          u32(totalDuration),
          new Uint8Array(8),
          u16(0), u16(0), u16(0), u16(0),
          identityMatrix,
          u32(this.width << 16),
          u32(this.height << 16)
        );

        // mdhd
        const mdhd = fullBox(
          'mdhd', 0, 0,
          u32(0), u32(0),
          u32(this.timescale),
          u32(totalDuration),
          u16(0x55c4), // language 'und'
          u16(0)
        );

        // hdlr
        const hdlr = fullBox(
          'hdlr', 0, 0,
          u32(0),
          ascii('vide'),
          new Uint8Array(12),
          ascii('VideoHandler\0')
        );

        // vmhd
        const vmhd = fullBox('vmhd', 0, 1, new Uint8Array(8));

        // dinf -> dref -> url
        const urlBox = fullBox('url ', 0, 1);
        const dref = fullBox('dref', 0, 0, u32(1), urlBox);
        const dinf = box('dinf', dref);

        // stsd -> avc1 -> avcC + colr (BT.709 so colors match accurately on iOS!)
        const avcCBox = box('avcC', avcCData);
        const colrBox = box(
          'colr',
          ascii('nclx'),
          u16(1), // BT.709 primaries
          u16(1), // BT.709 transfer
          u16(1), // BT.709 matrix
          new Uint8Array([0]) // limited/standard video range flag
        );

        const compressorName = new Uint8Array(32);
        const avc1 = box(
          'avc1',
          new Uint8Array(6),
          u16(1), // data_reference_index
          new Uint8Array(16),
          u16(this.width),
          u16(this.height),
          u32(0x00480000), // 72 dpi
          u32(0x00480000), // 72 dpi
          u32(0),
          u16(1), // frame_count
          compressorName,
          u16(0x0018), // depth 24
          u16(0xffff), // pre_defined -1
          avcCBox,
          colrBox
        );
        const stsd = fullBox('stsd', 0, 0, u32(1), avc1);

        // stts (constant frame rate: 1 clean entry!)
        const stts = fullBox('stts', 0, 0, u32(1), u32(count), u32(this.defaultDelta));

        // stss (IDR keyframes — 1-based indices)
        const keyIndices = [];
        for (let i = 0; i < count; i++) {
          if (this.samples[i].isKey || i === 0) keyIndices.push(i + 1);
        }
        const stssParts = [u32(keyIndices.length)];
        for (let i = 0; i < keyIndices.length; i++) stssParts.push(u32(keyIndices[i]));
        const stss = fullBox('stss', 0, 0, ...stssParts);

        // stsc (all samples in 1 contiguous chunk inside mdat)
        const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(count), u32(1));

        // stsz
        const stszBuf = new Uint8Array(8 + count * 4);
        const stszDv = new DataView(stszBuf.buffer);
        stszDv.setUint32(0, 0, false); // variable sample sizes
        stszDv.setUint32(4, count, false);
        for (let i = 0; i < count; i++) {
          stszDv.setUint32(8 + i * 4, this.samples[i].data.byteLength, false);
        }
        const stsz = fullBox('stsz', 0, 0, stszBuf);

        // stco (chunk 1 starts right after ftyp + moov + 8-byte mdat header)
        const stco = fullBox('stco', 0, 0, u32(1), u32(mdatDataOffset));

        const stbl = box('stbl', stsd, stts, stss, stsc, stsz, stco);
        const minf = box('minf', vmhd, dinf, stbl);
        const mdia = box('mdia', mdhd, hdlr, minf);
        const trak = box('trak', tkhd, mdia);
        return box('moov', mvhd, trak);
      };

      // First pass calculates exact moov size; second pass stamps exact FastStart stco offset!
      const moovMeasure = buildMoov(0);
      const mdatDataOffset = ftyp.byteLength + moovMeasure.byteLength + 8;
      const moov = buildMoov(mdatDataOffset);

      let mdatPayloadSize = 0;
      for (let i = 0; i < count; i++) mdatPayloadSize += this.samples[i].data.byteLength;
      const mdatHeader = concatUint8([u32(mdatPayloadSize + 8), ascii('mdat')]);

      const blobParts = [ftyp, moov, mdatHeader];
      for (let i = 0; i < count; i++) blobParts.push(this.samples[i].data);
      return new Blob(blobParts, { type: 'video/mp4' });
    }
  }

  PCGLab.FastStartMP4Muxer = FastStartMP4Muxer;
})(window);
