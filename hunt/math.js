/* Reproduce the arithmetic of the published Node 24.22.1 matches.
   This file is a classic script on the spectator page only. Its lexical
   binding leaves window.Math and the player's game page unchanged.
   Adapted to JavaScript for the finite angles in Grimpack from
   https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/base/ieee754.cc
   The source blob is af206ce9495e14e38e49515ee6cbece89333d74e.
*/
// The following is adapted from fdlibm (http://www.netlib.org/fdlibm).
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// The original source code covered by the above license above has been
// modified significantly by Google Inc.
// Copyright 2016 the V8 project authors. All rights reserved.
/*
Copyright 2014, the V8 project authors. All rights reserved.
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
      copyright notice, this list of conditions and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.
    * Neither the name of Google Inc. nor the names of its
      contributors may be used to endorse or promote products derived
      from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

*/
const Math = ((native) => {
  "use strict";
  const bits = new DataView(new ArrayBuffer(8));
  function upper(x) {
    bits.setFloat64(0, x);
    return bits.getUint32(0) & 0x7fffffff;
  }
  function splitPart(word) {
    bits.setUint32(0, word);
    bits.setUint32(4, 0);
    return bits.getFloat64(0);
  }
  const s = [
      -0.16666666666666632, 0.00833333333332249, -0.0001984126982985795, 0.0000027557313707070068,
      -2.5050760253406863e-8, 1.58969099521155e-10,
    ],
    c = [
      0.0416666666666666, -0.001388888888887411, 0.00002480158728947673, -2.7557314351390663e-7,
      2.087572321298175e-9, -1.1359647557788195e-11,
    ];
  // Preserve the order of operations. An ulp of drift can change a turn
  // after a collision and eventually a whole campaign.
  function smallSin(x, tail, reduced) {
    if (upper(x) < 0x3e400000) return x;
    const z = x * x,
      v = z * x,
      r = s[1] + z * (s[2] + z * (s[3] + z * (s[4] + z * s[5])));
    return reduced ? x - (z * (0.5 * tail - v * r) - tail - v * s[0]) : x + v * (s[0] + z * r);
  }
  function smallCos(x, tail) {
    const hi = upper(x);
    if (hi < 0x3e400000) return 1;
    const z = x * x,
      r = z * (c[0] + z * (c[1] + z * (c[2] + z * (c[3] + z * (c[4] + z * c[5])))));
    const q = hi < 0x3fd33333 ? 0 : hi > 0x3fe90000 ? 0.28125 : splitPart(hi - 0x200000);
    return 1 - q - (0.5 * z - q - (z * r - x * tail));
  }
  const halves = Array.from({ length: 32 }, (_, i) => upper(((i + 1) * native.PI) / 2));
  function turn(x, cosine) {
    const hi = upper(x);
    if (hi <= 0x3fe921fb) return cosine ? smallCos(x, 0) : smallSin(x, 0, false);
    if (hi > 0x413921fb) return cosine ? native.cos(x) : native.sin(x);
    const a = native.abs(x),
      n = hi < 0x4002d97c ? 1 : native.floor(a * (2 / native.PI) + 0.5);
    let r = a - n * 1.57079632673412561417,
      w = n * 6.07710050650619224932e-11;
    if (hi < 0x4002d97c) {
      if (hi === halves[0]) {
        r -= 6.0771005063039659766e-11;
        w = 2.02226624879595063154e-21;
      }
    } else if (n >= 32 || hi === halves[n - 1]) {
      const exp = hi >>> 20;
      if (exp - (upper(r - w) >>> 20) > 16) {
        let prev = r;
        w = n * 6.0771005063039659766e-11;
        r = prev - w;
        w = n * 2.02226624879595063154e-21 - (prev - r - w);
        if (exp - (upper(r - w) >>> 20) > 49) {
          prev = r;
          w = n * 2.0222662487111664558e-21;
          r = prev - w;
          w = n * 8.47842766036889956997e-32 - (prev - r - w);
        }
      }
    }
    const head = r - w,
      tail = r - head - w;
    const phase = (n + Number(cosine)) & 3;
    const value = phase & 1 ? smallCos(head, tail) : smallSin(head, tail, true);
    return phase >= 2 !== (!cosine && x < 0) ? -value : value;
  }
  const hi = [0.4636476090008061, 0.7853981633974483, 0.982793723247329, 1.5707963267948966],
    lo = [2.2698777452961687e-17, 3.061616997868383e-17, 1.3903311031230998e-17, 6.123233995736766e-17],
    a = [
      0.3333333333333293, -0.19999999999876483, 0.14285714272503466, -0.11111110405462356, 0.09090887133436507,
      -0.0769187620504483, 0.06661073137387531, -0.058335701337905735, 0.049768779946159324, -0.036531572744216916,
      0.016285820115365782,
    ];
  function positiveAtan(x) {
    let bin = -1;
    if (x < 0.4375) {
      if (x < 2 ** -27) return x;
    } else if (x < 0.6875) {
      bin = 0;
      x = (2 * x - 1) / (2 + x);
    } else if (x < 1.1875) {
      bin = 1;
      x = (x - 1) / (x + 1);
    } else if (x < 2.4375) {
      bin = 2;
      x = (x - 1.5) / (1 + 1.5 * x);
    } else {
      bin = 3;
      x = -1 / x;
    }
    const z = x * x,
      w = z * z;
    const first = z * (a[0] + w * (a[2] + w * (a[4] + w * (a[6] + w * (a[8] + w * a[10])))));
    const second = w * (a[1] + w * (a[3] + w * (a[5] + w * (a[7] + w * a[9]))));
    const p = x * (first + second);
    return bin < 0 ? x - p : hi[bin] - (p - lo[bin] - x);
  }
  function atan2(y, x) {
    if (!x || !y || !Number.isFinite(x) || !Number.isFinite(y)) return native.atan2(y, x);
    const delta = (upper(y) - upper(x)) >> 20;
    if (delta > 60) return ((y < 0 ? -1 : 1) * native.PI) / 2;
    const base = x < 0 && delta < -60 ? 0 : positiveAtan(native.abs(y / x));
    const angle = x < 0 ? native.PI - (base - 1.2246467991473532e-16) : base;
    return y < 0 ? -angle : angle;
  }
  function hypot(x, y) {
    if (arguments.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) return native.hypot(...arguments);
    const scale = native.max(native.abs(x), native.abs(y));
    if (!scale) return 0;
    const u = x / scale,
      v = y / scale;
    return scale * native.sqrt(u * u + v * v);
  }
  return Object.freeze(
    Object.assign(Object.create(native), { sin: (x) => turn(x, false), cos: (x) => turn(x, true), atan2, hypot }),
  );
})(globalThis.Math);
if (typeof module !== "undefined" && module.exports) module.exports = Math;
