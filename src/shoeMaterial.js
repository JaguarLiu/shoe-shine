import * as THREE from 'three';

const STATE_W = 256;
const STATE_H = 512;

/**
 * Manages the 2.5D sculpted shoe PBR material, custom multi-stage shader,
 * dual dynamic RGBA DataTexture state maps, and accurate leather-mask coverage tracking.
 */
export class ShoeSurfaceController {
  constructor() {
    this.stateA = new Float32Array(STATE_W * STATE_H * 4);
    this.stateB = new Float32Array(STATE_W * STATE_H * 4);
    // Dedicated peak foam coverage tracker so Step 2 (Foam Scrub) keeps its true score
    // even after Step 3 (Blade Scrape) cleanly shaves the visible foam away!
    this.peakFoam = new Float32Array(STATE_W * STATE_H);

    this.texA = this._createDataTexture(this.stateA);
    this.texB = this._createDataTexture(this.stateB);

    this.leatherMaskData = null;
    this.totalLeatherWeight = 1;

    this.uniforms = {
      uDirtyMap: { value: null },
      uCleanMap: { value: null },
      uPolishedMap: { value: null },
      uMaskMap: { value: null },
      uStateA: { value: this.texA },
      uStateB: { value: this.texB },
      uTime: { value: 0 },
      uCompareActive: { value: 0.0 },
      uCompareSplit: { value: 1.0 },
      uCreamPasteColor: { value: new THREE.Vector3(0.42, 0.17, 0.055) }
    };

    this.material = null;
    this.loadedTextures = [];
    this.needsUploadA = false;
    this.needsUploadB = false;
  }

  _createDataTexture(floatArray) {
    const u8 = new Uint8Array(floatArray.length);
    const tex = new THREE.DataTexture(u8, STATE_W, STATE_H, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }

  async init(shoeConfig) {
    const base = shoeConfig ? shoeConfig.assetBase : './assets/shoes/brown';
    const q = shoeConfig && shoeConfig.v ? `?v=${shoeConfig.v}` : '';
    const loaded = await this._loadPackTextures(base, q);
    this._applyPackTextures(loaded, shoeConfig);

    const mat = new THREE.MeshPhysicalMaterial({
      map: loaded.dirtyTex,
      normalMap: loaded.normalTex,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.9,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.52,
      envMapIntensity: 1.55,
      transparent: true,
      alphaTest: 0.12
    });

    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vShoeUv;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vShoeUv = uv;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vShoeUv;
          uniform sampler2D uDirtyMap;
          uniform sampler2D uCleanMap;
          uniform sampler2D uPolishedMap;
          uniform sampler2D uMaskMap;
          uniform sampler2D uStateA;
          uniform sampler2D uStateB;
          uniform float uTime;
          uniform float uCompareActive;
          uniform float uCompareSplit;
          uniform vec3 uCreamPasteColor;

          float shoeHash(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }

          float shoeNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = shoeHash(i);
            float b = shoeHash(i + vec2(1.0, 0.0));
            float c = shoeHash(i + vec2(0.0, 1.0));
            float d = shoeHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }

          float foamBubbles(vec2 uv) {
            vec2 p = uv * vec2(38.0, 76.0);
            float n1 = shoeNoise(p);
            float n2 = shoeNoise(p * 2.4 + 7.1);
            float n3 = shoeNoise(p * 5.2 - 3.4);
            return clamp(n1 * 0.5 + n2 * 0.32 + n3 * 0.18, 0.0, 1.0);
          }
          `
        )
        .replace(
          '#include <map_fragment>',
          `
          vec4 dirtySample = texture2D(uDirtyMap, vShoeUv);
          vec4 cleanSample = texture2D(uCleanMap, vShoeUv);
          vec4 polishedSample = texture2D(uPolishedMap, vShoeUv);
          vec4 zoneMask = texture2D(uMaskMap, vShoeUv);

          vec4 sA = texture2D(uStateA, vShoeUv);
          vec4 sB = texture2D(uStateB, vShoeUv);

          float leatherMask = zoneMask.r;
          float toeVampMask = zoneMask.g;
          float creviceMask = zoneMask.b;

          float dustCleared = sA.r;
          float foamCov = sA.g;
          float scrapedClean = sA.b;
          float dried = sA.a;
          float creamApplied = sB.r;
          float buffed = sB.g;
          float wetRes = sB.b;

          float isBeforeSide = 0.0;
          if (uCompareActive > 0.5) {
            isBeforeSide = step(uCompareSplit, vShoeUv.x);
          }

          float effDustCleared = mix(dustCleared, 0.0, isBeforeSide);
          float effFoam = mix(foamCov, 0.0, isBeforeSide);
          float effScraped = mix(scrapedClean, 0.0, isBeforeSide);
          float effDried = mix(dried, 0.0, isBeforeSide);
          float effCream = mix(creamApplied, 0.0, isBeforeSide);
          float effBuffed = mix(buffed, 0.0, isBeforeSide);
          float effWet = mix(wetRes, 0.0, isBeforeSide);

          // 1. Dusty layer on worn leather
          float dustNoise = shoeNoise(vShoeUv * vec2(18.0, 36.0)) * 0.65 + shoeNoise(vShoeUv * vec2(55.0, 110.0)) * 0.35;
          float dustAmount = (1.0 - effDustCleared) * leatherMask * (0.28 + creviceMask * 0.55 + dustNoise * 0.28);
          vec3 dustColor = vec3(0.70, 0.63, 0.54);
          vec3 col = mix(dirtySample.rgb, dustColor, clamp(dustAmount * 0.62, 0.0, 0.68));

          // 2. Clean matte leather emerges once scraped
          col = mix(col, cleanSample.rgb, effScraped * leatherMask);

          // 3. Damp darkening while wet (after foaming/scraping, before blow-drying)
          float dampness = effWet * (1.0 - effDried * 0.85) * leatherMask;
          col *= (1.0 - dampness * 0.28);

          // 4. Rich polish cream application (color dynamically matches selected shoe!)
          // Skipping dust removal leaves slight murky dust haze trapped under the cream
          vec3 creamPasteCol = mix(polishedSample.rgb, uCreamPasteColor, 0.26);
          creamPasteCol = mix(creamPasteCol, dustColor, (1.0 - effDustCleared) * 0.14);
          float creamMix = effCream * leatherMask;
          col = mix(col, creamPasteCol, creamMix);

          // 5. Mirror Buffing: physically requires applied shoe cream + dry, foam-free leather!
          float bubbles = foamBubbles(vShoeUv);
          float foamAlpha = smoothstep(0.06, 0.72, effFoam) * leatherMask;
          float effectiveBuff = effBuffed * smoothstep(0.08, 0.55, effCream) * (1.0 - foamAlpha) * (1.0 - dampness * 0.6);
          vec3 buffedCol = polishedSample.rgb * (1.0 + toeVampMask * 0.06);
          col = mix(col, buffedCol, effectiveBuff * leatherMask);

          // 6. Thick frothy white soap foam layer
          float bubbleMask = smoothstep(0.18, 0.85, effFoam + (bubbles - 0.5) * 0.42) * leatherMask;
          vec3 foamCol = mix(vec3(0.86, 0.89, 0.92), vec3(0.99, 0.995, 1.0), bubbles);
          foamCol = mix(foamCol, vec3(0.89, 0.84, 0.77), (1.0 - effScraped) * 0.16);
          col = mix(col, foamCol, clamp(bubbleMask * 0.94, 0.0, 0.95));

          if (uCompareActive > 0.5 && uCompareSplit > 0.01 && uCompareSplit < 0.99) {
            float lineDist = abs(vShoeUv.x - uCompareSplit);
            float lineGlow = smoothstep(0.008, 0.0, lineDist);
            col = mix(col, vec3(1.0, 0.85, 0.48), lineGlow * 0.9);
          }

          diffuseColor.rgb = col;
          diffuseColor.a = dirtySample.a;

          float shoeRoughness = 0.92;
          shoeRoughness = mix(shoeRoughness, 0.82, effDustCleared * leatherMask);
          shoeRoughness = mix(shoeRoughness, 0.34, dampness);
          shoeRoughness = mix(shoeRoughness, 0.76, effDried * effScraped * leatherMask);
          shoeRoughness = mix(shoeRoughness, 0.52, creamMix * (1.0 - effectiveBuff));
          float mirrorRough = mix(0.22, 0.10, toeVampMask) + (1.0 - effDustCleared) * 0.10;
          shoeRoughness = mix(shoeRoughness, mirrorRough, effectiveBuff * leatherMask);
          shoeRoughness = mix(shoeRoughness, 0.56 - bubbles * 0.12, clamp(bubbleMask, 0.0, 1.0));
          shoeRoughness = mix(0.85, shoeRoughness, clamp(leatherMask + 0.15, 0.0, 1.0));

          float shoeClearcoat = (effectiveBuff * (0.85 + toeVampMask * 0.15) * (0.65 + 0.35 * effDustCleared) + dampness * 0.38) * leatherMask * (1.0 - foamAlpha);
          float shoeClearcoatRoughness = mix(0.32, 0.055, effectiveBuff * (0.7 + toeVampMask * 0.3));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = shoeRoughness;`
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat = saturate(shoeClearcoat);
            material.clearcoatRoughness = clamp(shoeClearcoatRoughness, 0.055, 0.95);
          #endif
          `
        );
    };

    this.material = mat;
    return { material: mat, dirtyTex: loaded.dirtyTex, heightImage: loaded.heightTex.image };
  }

  async _loadPackTextures(base, q = '') {
    const loader = new THREE.TextureLoader();
    const loadTex = (url, isColor = false) =>
      new Promise((resolve, reject) => {
        loader.load(
          url,
          (t) => {
            if (isColor) t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 8;
            t.needsUpdate = true;
            resolve(t);
          },
          undefined,
          reject
        );
      });

    const [dirtyTex, cleanTex, polishedTex, heightTex, normalTex, maskTex] = await Promise.all([
      loadTex(`${base}/shoe_albedo_dirty.png${q}`, true),
      loadTex(`${base}/shoe_albedo_clean.png${q}`, true),
      loadTex(`${base}/shoe_albedo_polished.png${q}`, true),
      loadTex(`${base}/shoe_height.png${q}`, false),
      loadTex(`${base}/shoe_normal.png${q}`, false),
      loadTex(`${base}/shoe_mask.png${q}`, false)
    ]);

    return { dirtyTex, cleanTex, polishedTex, heightTex, normalTex, maskTex };
  }

  _applyPackTextures(pack, shoeConfig) {
    // Dispose old textures to avoid GPU memory leaks when switching shoes
    this.loadedTextures.forEach((t) => t.dispose());
    this.loadedTextures = [
      pack.dirtyTex,
      pack.cleanTex,
      pack.polishedTex,
      pack.heightTex,
      pack.normalTex,
      pack.maskTex
    ];

    this.uniforms.uDirtyMap.value = pack.dirtyTex;
    this.uniforms.uCleanMap.value = pack.cleanTex;
    this.uniforms.uPolishedMap.value = pack.polishedTex;
    this.uniforms.uMaskMap.value = pack.maskTex;

    if (shoeConfig && shoeConfig.creamPasteRgb) {
      this.uniforms.uCreamPasteColor.value.set(...shoeConfig.creamPasteRgb);
    }

    if (this.material) {
      this.material.map = pack.dirtyTex;
      this.material.normalMap = pack.normalTex;
      this.material.needsUpdate = true;
    }

    this._extractLeatherMask(pack.maskTex.image);
  }

  async switchShoe(shoeConfig) {
    const q = shoeConfig && shoeConfig.v ? `?v=${shoeConfig.v}` : '';
    const pack = await this._loadPackTextures(shoeConfig.assetBase, q);
    this._applyPackTextures(pack, shoeConfig);
    this.reset();
    return { dirtyTex: pack.dirtyTex, heightImage: pack.heightTex.image };
  }

  _extractLeatherMask(img) {
    const c = document.createElement('canvas');
    c.width = STATE_W;
    c.height = STATE_H;
    const ctx = c.getContext('2d');
    ctx.translate(0, STATE_H);
    ctx.scale(1, -1);
    ctx.drawImage(img, 0, 0, STATE_W, STATE_H);

    const data = ctx.getImageData(0, 0, STATE_W, STATE_H).data;
    this.leatherMaskData = new Float32Array(STATE_W * STATE_H);
    let sum = 0;
    for (let i = 0; i < STATE_W * STATE_H; i++) {
      const m = data[i * 4] / 255.0;
      const active = m > 0.32 ? m : 0;
      this.leatherMaskData[i] = active;
      sum += active;
    }
    this.totalLeatherWeight = Math.max(sum, 1);
  }

  reset() {
    this.stateA.fill(0);
    this.stateB.fill(0);
    this.peakFoam.fill(0);
    this.uniforms.uCompareActive.value = 0.0;
    this.uniforms.uCompareSplit.value = 1.0;
    this.needsUploadA = true;
    this.needsUploadB = true;
    this.syncTextures();
  }

  /**
   * Apply a brush stroke with true physical cause-and-effect dependencies!
   * Returns { delta, blockedReason } where blockedReason explains why a stroke couldn't take effect.
   */
  applyStroke(stepIndex, u, v, radiusUv, strength) {
    if (!this.leatherMaskData) return { delta: 0, blockedReason: null };

    const rx = Math.ceil(radiusUv * STATE_W);
    const ry = Math.ceil(radiusUv * 0.5 * STATE_H);
    const cx = Math.floor(u * STATE_W);
    const cy = Math.floor(v * STATE_H);

    const x0 = Math.max(0, cx - rx);
    const x1 = Math.min(STATE_W - 1, cx + rx);
    const y0 = Math.max(0, cy - ry);
    const y1 = Math.min(STATE_H - 1, cy + ry);

    let deltaAccum = 0;
    let touchedLeather = 0;
    let blockedCounts = {
      need_foam: 0,
      not_wet: 0,
      foam_still_on: 0,
      wet_for_cream: 0,
      need_cream: 0,
      wet_for_buff: 0,
      washed_polish: 0
    };

    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / Math.max(ry, 1);
      const dy2 = dy * dy;
      if (dy2 >= 1.0) continue;

      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / Math.max(rx, 1);
        const d2 = dx * dx + dy2;
        if (d2 >= 1.0) continue;

        const idx = y * STATE_W + x;
        const mask = this.leatherMaskData[idx];
        if (mask <= 0.01) continue;

        touchedLeather++;
        const falloff = stepIndex === 2
          ? Math.pow(1.0 - d2, 0.45)
          : Math.pow(1.0 - d2, 1.35);
        const amt = strength * falloff;
        const off = idx * 4;

        if (stepIndex === 0) {
          // Step 0: Dry Brush -> clears dust (slower if thick foam is blocking it)
          const foamCov = this.stateA[off + 1];
          const effAmt = foamCov > 0.3 ? amt * 0.25 : amt;
          const prev = this.stateA[off];
          const next = Math.min(1.0, prev + effAmt);
          this.stateA[off] = next;
          deltaAccum += next - prev;
          this.needsUploadA = true;
        } else if (stepIndex === 1) {
          // Step 1: Foam Scrub -> applies white lather, RE-WETS leather (resets dried),
          // and STRIPS any previously applied shoe cream / mirror buff!
          const prev = this.stateA[off + 1];
          const next = Math.min(1.0, prev + amt);
          this.stateA[off + 1] = next;
          if (next > this.peakFoam[idx]) {
            this.peakFoam[idx] = next;
          }
          // Re-wet & undo prior blow-dry on foamed pixels
          this.stateB[off + 2] = Math.max(this.stateB[off + 2], next * 0.95);
          this.stateA[off + 3] = Math.max(0.0, this.stateA[off + 3] - amt * 1.45);
          // Soap strips away existing cream & mirror polish!
          if (this.stateB[off] > 0.15 || this.stateB[off + 1] > 0.15) {
            blockedCounts.washed_polish++;
          }
          this.stateB[off] = Math.max(0.0, this.stateB[off] - amt * 1.35);
          this.stateB[off + 1] = Math.max(0.0, this.stateB[off + 1] - amt * 1.65);

          deltaAccum += next - prev;
          this.needsUploadA = true;
          this.needsUploadB = true;
        } else if (stepIndex === 2) {
          // Step 2: Rambo Blade Scrape -> requires actual foam present on the leather!
          const foamCov = this.stateA[off + 1];
          if (foamCov <= 0.08) {
            if (this.stateA[off + 2] < 0.85) {
              blockedCounts.need_foam++;
            }
            continue;
          }
          const removed = Math.min(foamCov, amt * 1.45);
          this.stateA[off + 1] = foamCov - removed;
          const prev = this.stateA[off + 2];
          // Scraping clean rises proportionally as foam is shaved cleanly away
          const next = Math.min(1.0, prev + amt * 1.15);
          this.stateA[off + 2] = next;
          // Freshly scraped leather is damp & needs blow-drying
          this.stateB[off + 2] = Math.max(this.stateB[off + 2], 0.92);
          this.stateA[off + 3] = Math.max(0.0, this.stateA[off + 3] - amt * 0.9);

          deltaAccum += (next - prev) + removed * 0.5;
          this.needsUploadA = true;
          this.needsUploadB = true;
        } else if (stepIndex === 3) {
          // Step 3: Hairdryer -> requires wet leather with foam already scraped off!
          const foamCov = this.stateA[off + 1];
          const wet = this.stateB[off + 2];
          if (foamCov >= 0.42) {
            blockedCounts.foam_still_on++;
            continue;
          }
          if (wet <= 0.06 && this.stateA[off + 3] < 0.85) {
            blockedCounts.not_wet++;
            continue;
          }
          if (wet > 0.01) {
            const prevDry = this.stateA[off + 3];
            const newWet = Math.max(0.0, wet - amt * 1.25);
            this.stateB[off + 2] = newWet;
            const nextDry = Math.min(1.0, Math.max(prevDry, 1.0 - newWet));
            this.stateA[off + 3] = nextDry;
            deltaAccum += (nextDry - prevDry) + (wet - newWet) * 0.4;
            this.needsUploadA = true;
            this.needsUploadB = true;
          }
        } else if (stepIndex === 4) {
          // Step 4: Apply Shoe Cream -> blocked by unscraped foam, weakened on wet leather;
          // fresh cream also clouds prior mirror buff until buffed again!
          const foamCov = this.stateA[off + 1];
          const wet = this.stateB[off + 2];
          if (foamCov > 0.35) {
            blockedCounts.foam_still_on++;
            continue;
          }
          let effAmt = amt;
          if (wet > 0.32) {
            blockedCounts.wet_for_cream++;
            effAmt = amt * 0.28; // wet leather resists oil absorption
          }
          const prev = this.stateB[off];
          const next = Math.min(1.0, prev + effAmt);
          this.stateB[off] = next;
          // Applying fresh paste temporarily dims prior buff so player re-buffs
          this.stateB[off + 1] = Math.max(0.0, this.stateB[off + 1] - effAmt * 0.75);
          deltaAccum += next - prev;
          this.needsUploadB = true;
        } else if (stepIndex === 5) {
          // Step 5: Buffing Cloth -> requires shoe cream applied & foam-free/dry leather!
          const foamCov = this.stateA[off + 1];
          const wet = this.stateB[off + 2];
          const cream = this.stateB[off];
          if (foamCov > 0.25 || wet > 0.35) {
            blockedCounts.wet_for_buff++;
            continue;
          }
          if (cream <= 0.14) {
            blockedCounts.need_cream++;
            continue;
          }
          const prev = this.stateB[off + 1];
          // Max shine achievable is bounded by how thoroughly cream was applied there
          const maxBuff = Math.min(1.0, cream * 1.15);
          const next = Math.min(maxBuff, prev + amt);
          this.stateB[off + 1] = next;
          deltaAccum += Math.max(0, next - prev);
          this.needsUploadB = true;
        }
      }
    }

    // Determine dominant physical feedback hint if stroke was substantially blocked
    let blockedReason = null;
    if (touchedLeather > 0) {
      const threshold = touchedLeather * 0.45;
      if (blockedCounts.washed_polish > threshold) blockedReason = 'washed_polish';
      else if (blockedCounts.need_foam > threshold && deltaAccum < 0.02) blockedReason = 'need_foam';
      else if (blockedCounts.foam_still_on > threshold && deltaAccum < 0.02) blockedReason = 'foam_still_on';
      else if (blockedCounts.not_wet > threshold && deltaAccum < 0.02) blockedReason = 'not_wet';
      else if (blockedCounts.wet_for_cream > threshold) blockedReason = 'wet_for_cream';
      else if (blockedCounts.wet_for_buff > threshold && deltaAccum < 0.02) blockedReason = 'wet_for_buff';
      else if (blockedCounts.need_cream > threshold && deltaAccum < 0.02) blockedReason = 'need_cream';
    }

    return { delta: deltaAccum, blockedReason };
  }

  fillStepComplete(stepIndex) {
    if (!this.leatherMaskData) return;
    for (let i = 0; i < STATE_W * STATE_H; i++) {
      if (this.leatherMaskData[i] <= 0.01) continue;
      const off = i * 4;
      if (stepIndex === 0) {
        this.stateA[off] = 1.0;
      } else if (stepIndex === 1) {
        this.stateA[off + 1] = 1.0;
        this.stateB[off + 2] = 0.95;
      } else if (stepIndex === 2) {
        this.stateA[off + 1] = 0.0;
        this.stateA[off + 2] = 1.0;
        this.stateB[off + 2] = 0.95;
      } else if (stepIndex === 3) {
        this.stateA[off + 3] = 1.0;
        this.stateB[off + 2] = 0.0;
      } else if (stepIndex === 4) {
        this.stateB[off] = 1.0;
      } else if (stepIndex === 5) {
        this.stateB[off + 1] = 1.0;
      }
    }
    this.needsUploadA = true;
    this.needsUploadB = true;
    this.syncTextures();
  }

  getStepProgress(stepIndex) {
    if (!this.leatherMaskData) return 0;
    let sum = 0;
    for (let i = 0; i < STATE_W * STATE_H; i++) {
      const w = this.leatherMaskData[i];
      if (w <= 0.01) continue;
      const off = i * 4;
      let val = 0;
      if (stepIndex === 0) val = this.stateA[off];
      else if (stepIndex === 1) val = this.peakFoam[i];
      else if (stepIndex === 2) val = this.stateA[off + 2];
      else if (stepIndex === 3) val = this.stateA[off + 3];
      else if (stepIndex === 4) val = this.stateB[off];
      else if (stepIndex === 5) val = this.stateB[off + 1];
      sum += val * w;
    }
    return Math.min(1.0, sum / this.totalLeatherWeight);
  }

  /**
   * Returns an integer 0..100 completion score for a single step
   * (normalized slightly so covering >= 90% of exterior leather counts as 100%).
   */
  getStepScorePercent(stepIndex) {
    const raw = this.getStepProgress(stepIndex);
    return Math.min(100, Math.round((raw / 0.90) * 100));
  }

  getAllStepScores() {
    return [0, 1, 2, 3, 4, 5].map((idx) => this.getStepScorePercent(idx));
  }

  /**
   * Checks leftover unscraped foam and undried moisture for authentic finish penalties!
   */
  getResidueStats() {
    if (!this.leatherMaskData) return { leftoverFoamPct: 0, leftoverWetPct: 0 };
    let foamSum = 0;
    let wetSum = 0;
    for (let i = 0; i < STATE_W * STATE_H; i++) {
      const w = this.leatherMaskData[i];
      if (w <= 0.01) continue;
      const off = i * 4;
      if (this.stateA[off + 1] > 0.18) foamSum += w;
      if (this.stateB[off + 2] > 0.25) wetSum += w;
    }
    return {
      leftoverFoamPct: Math.min(100, Math.round((foamSum / this.totalLeatherWeight) * 100)),
      leftoverWetPct: Math.min(100, Math.round((wetSum / this.totalLeatherWeight) * 100))
    };
  }

  syncTextures() {
    if (this.needsUploadA) {
      const dst = this.texA.image.data;
      for (let i = 0; i < dst.length; i++) {
        dst[i] = Math.min(255, Math.max(0, (this.stateA[i] * 255) | 0));
      }
      this.texA.needsUpdate = true;
      this.needsUploadA = false;
    }
    if (this.needsUploadB) {
      const dst = this.texB.image.data;
      for (let i = 0; i < dst.length; i++) {
        dst[i] = Math.min(255, Math.max(0, (this.stateB[i] * 255) | 0));
      }
      this.texB.needsUpdate = true;
      this.needsUploadB = false;
    }
  }
}
