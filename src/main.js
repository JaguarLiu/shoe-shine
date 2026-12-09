import * as THREE from 'three';
import './style.css';
import { STEPS, getRatingTier } from './steps.js';
import { SHOES_CATALOG } from './shoesCatalog.js';
import { ShoeSurfaceController } from './shoeMaterial.js';
import { WorkshopTools3D } from './tools3d.js';
import { WorkshopParticles } from './particles.js';
import { AsmrAudioEngine } from './audio.js';
import { createStudioEnvironment, buildWorkshopBackdrop } from './workshopScene.js';

const deviceStageEl = document.getElementById('device-stage');
const appEl = document.getElementById('app');
const canvas = document.getElementById('scene-canvas');
const stepListEl = document.getElementById('step-list');
const stepBannerEl = document.getElementById('step-banner');
const stepPillEl = document.getElementById('step-pill');
const stepTitleEl = document.getElementById('step-title');
const stepDescEl = document.getElementById('step-desc');
const chargeChipEl = document.getElementById('charge-chip');
const btnPrevStep = document.getElementById('btn-prev-step');
const btnNextStep = document.getElementById('btn-next-step');
const btnShoePicker = document.getElementById('btn-shoe-picker');
const btnTiltMode = document.getElementById('btn-tilt-mode');
const btnSound = document.getElementById('btn-sound');
const soundIconEl = document.getElementById('sound-icon');
const btnViewMode = document.getElementById('btn-view-mode');
const viewIconEl = document.getElementById('view-icon');
const btnReset = document.getElementById('btn-reset');
const dipFoamBadgeEl = document.getElementById('dip-foam-badge');
const dipCreamBadgeEl = document.getElementById('dip-cream-badge');
const revealPanelEl = document.getElementById('reveal-panel');
const gradeBadgeEl = document.getElementById('grade-badge');
const gradeScoreEl = document.getElementById('grade-score');
const gradeCommentEl = document.getElementById('grade-comment');
const stepScoreGridEl = document.getElementById('step-score-grid');
const residueWarningEl = document.getElementById('residue-warning');
const compareSliderEl = document.getElementById('compare-slider');
const btnPickAnother = document.getElementById('btn-pick-another');
const btnReplay = document.getElementById('btn-replay');
const shoeModalEl = document.getElementById('shoe-picker-modal');
const shoeCardsEl = document.getElementById('shoe-cards');
const btnClosePicker = document.getElementById('btn-close-picker');
const toastEl = document.getElementById('step-toast');

// --- Renderer & Scene ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x16100c);
scene.environment = createStudioEnvironment(renderer);

const camera = new THREE.PerspectiveCamera(36, 0.5, 0.1, 30);

// Warm artisan workshop lighting
const ambientLight = new THREE.AmbientLight(0xffe8cf, 0.38);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
keyLight.position.set(-2.2, 2.8, 5.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffcb99, 0.95);
fillLight.position.set(3.2, -1.8, 3.8);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0xffe4b8, 2.4, 12, 1.5);
rimLight.position.set(1.6, 2.2, 2.6);
scene.add(rimLight);

const stageGroup = new THREE.Group();
scene.add(stageGroup);

const stations = buildWorkshopBackdrop(stageGroup);

// --- Game Systems ---
const shoeSurface = new ShoeSurfaceController();
const tools3D = new WorkshopTools3D(stageGroup);
const particles = new WorkshopParticles(stageGroup);
const audio = new AsmrAudioEngine();

let shoeMesh = null;
let shoeShadowInner = null;
let shoeShadowOuter = null;
let activeShoe = SHOES_CATALOG[0];
let isSwitchingShoe = false;
let isPickerOpen = true;

// --- Game State ---
let currentStepIndex = 0;
let hoveredBenchTool = -1;
let isGameComplete = false;
let tiltMode = false;
let isPhoneFrame = true;
let soundEnabled = true;

// Dip-and-deplete charges (start completely dry — must dip before applying!)
let foamCharge = 0.0;
let creamCharge = 0.0;
let lastDipTime = 0;
let lastEmptyHintTime = 0;
let lastPhysicsHintTime = 0;
let circleSyncCounter = 0;

let targetRotX = 0.06;
let targetRotY = 0.0;
let currentRotX = 0.06;
let currentRotY = 0.0;

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2(99, 99);
let isPrimaryDown = false;
let isTiltingDrag = false;
let lastClientX = 0;
let lastClientY = 0;
let lastHitUv = null;
let lastHitWorld = new THREE.Vector3(0.0, 0.18, 0.25);
let pointerOverShoe = false;
let pointerSpeed = 0;
const pointerVel = new THREE.Vector2(0, 0);

const projVec = new THREE.Vector3();
let toastTimer = null;

// --- Build Top Circular Icon Step Flow ---
function buildCircularStepper() {
  stepListEl.innerHTML = '';

  STEPS.forEach((step, idx) => {
    const li = document.createElement('li');
    li.className = 'flow-node';
    li.dataset.index = String(idx);
    li.title = `${idx + 1}. ${step.title}`;
    li.innerHTML = `
      <div class="flow-circle">
        ${step.svgIcon}
        <span class="flow-badge-num">${idx + 1}</span>
      </div>
      <span class="flow-label">${step.shortName}</span>
    `;
    li.addEventListener('click', () => {
      if (isGameComplete) return;
      selectStep(idx);
    });
    stepListEl.appendChild(li);
  });
}

function updateChargeUI() {
  const step = STEPS[currentStepIndex];

  tools3D.setCharges(foamCharge, creamCharge);

  if (step.requiresDip === 'foam') {
    chargeChipEl.classList.remove('hidden', 'ready', 'empty');
    if (foamCharge > 0.02) {
      chargeChipEl.textContent = foamCharge > 0.45 ? '🫧 泡沫充足' : '🫧 泡沫快沒了';
      chargeChipEl.classList.add('ready');
    } else {
      chargeChipEl.textContent = '🫧 請先沾泡沫';
      chargeChipEl.classList.add('empty');
    }
  } else if (step.requiresDip === 'cream') {
    chargeChipEl.classList.remove('hidden', 'ready', 'empty');
    if (creamCharge > 0.02) {
      chargeChipEl.textContent = creamCharge > 0.45 ? '🍯 鞋油充足' : '🍯 鞋油快沒了';
      chargeChipEl.classList.add('ready');
    } else {
      chargeChipEl.textContent = '🍯 請先沾鞋油';
      chargeChipEl.classList.add('empty');
    }
  } else {
    chargeChipEl.classList.add('hidden');
  }

  const needsFoam = !isGameComplete && step.requiresDip === 'foam' && foamCharge <= 0.02;
  const needsCream = !isGameComplete && step.requiresDip === 'cream' && creamCharge <= 0.02;

  dipFoamBadgeEl.classList.toggle('hidden', isGameComplete);
  dipCreamBadgeEl.classList.toggle('hidden', isGameComplete);

  dipFoamBadgeEl.classList.toggle('needs-dip', needsFoam);
  dipFoamBadgeEl.classList.toggle('loaded', !isGameComplete && step.requiresDip === 'foam' && foamCharge > 0.02);
  dipFoamBadgeEl.querySelector('.dip-text').textContent = needsFoam ? '沾泡沫!' : '泡沫碗';

  dipCreamBadgeEl.classList.toggle('needs-dip', needsCream);
  dipCreamBadgeEl.classList.toggle('loaded', !isGameComplete && step.requiresDip === 'cream' && creamCharge > 0.02);
  dipCreamBadgeEl.querySelector('.dip-text').textContent = needsCream ? '沾鞋油!' : '鞋油罐';
}

function syncTopStepCircles() {
  const scores = shoeSurface.getAllStepScores();
  stepListEl.querySelectorAll('.flow-node').forEach((el, idx) => {
    el.classList.remove('active', 'done');
    const numEl = el.querySelector('.flow-badge-num');
    // Update Step 5 tooltip dynamically to match selected shoe's cream color
    if (idx === 4) {
      el.title = `5. 塗抹${activeShoe.creamLabel}`;
    }
    const isActuallyDone = scores[idx] >= 65;
    if (!isGameComplete && idx === currentStepIndex) {
      el.classList.add('active');
      numEl.textContent = isActuallyDone ? '✓' : String(idx + 1);
    } else if (isActuallyDone) {
      el.classList.add('done');
      numEl.textContent = '✓';
    } else {
      numEl.textContent = String(idx + 1);
    }
  });
}

function updateUI() {
  const step = STEPS[currentStepIndex];

  syncTopStepCircles();

  if (isGameComplete) {
    stepBannerEl.classList.add('hidden');
    revealPanelEl.classList.remove('hidden');
  } else {
    stepBannerEl.classList.remove('hidden');
    revealPanelEl.classList.add('hidden');
    stepPillEl.textContent = `STEP ${currentStepIndex + 1} / ${STEPS.length}`;
    if (step.requiresDip === 'cream') {
      stepTitleEl.textContent = `塗抹${activeShoe.creamLabel}`;
    } else {
      stepTitleEl.textContent = step.title;
    }
    stepDescEl.textContent = step.description;

    btnPrevStep.classList.toggle('hidden', currentStepIndex === 0);
    const isLast = currentStepIndex === STEPS.length - 1;
    btnNextStep.textContent = isLast ? '完成驗收 ✨' : '下一步 →';
    btnNextStep.classList.toggle('finish-btn', isLast);
  }

  btnTiltMode.classList.toggle('active', tiltMode);
  canvas.classList.toggle('tilt-cursor', tiltMode || isGameComplete);
  updateChargeUI();
}

function showToast(msg, duration = 2000) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, duration);
}

function selectStep(idx, fromBenchPickup = false) {
  currentStepIndex = Math.max(0, Math.min(STEPS.length - 1, idx));
  tools3D.setTool(STEPS[currentStepIndex].toolType);
  audio.stopLoop();
  updateUI();

  const step = STEPS[currentStepIndex];
  if (fromBenchPickup) {
    const slot = stations.slots[currentStepIndex];
    if (slot) {
      tools3D.triggerDipPulse(slot.slotGroup.position);
    }
  }

  if (step.requiresDip === 'foam' && foamCharge <= 0.02) {
    showToast('🫧 拿起泡沫刷！先沾右側泡沫碗再刷鞋', 2100);
  } else if (step.requiresDip === 'cream' && creamCharge <= 0.02) {
    showToast('🍯 拿起鞋油刷！先沾右側鞋油罐再上色', 2100);
  } else if (fromBenchPickup) {
    showToast(`已拿起：${step.toolLabel}`, 1200);
  }
}

// --- Dipping Logic (Foam Bowl & Cognac Polish Jar) ---
function performDip(kind) {
  if (isGameComplete) return;
  const now = performance.now();
  if (now - lastDipTime < 260) return;
  lastDipTime = now;

  if (kind === 'foam' && currentStepIndex !== 1) {
    selectStep(1);
  } else if (kind === 'cream' && currentStepIndex !== 4) {
    selectStep(4);
  }

  if (kind === 'foam') {
    foamCharge = 1.0;
    stations.foamStation.bounce = 1.0;
    const pos = stations.foamStation.group.position;
    tools3D.triggerDipPulse(pos);
    particles.emit('foamBrush', new THREE.Vector3(pos.x, pos.y, pos.z + 0.18), new THREE.Vector2(0, 0), 8);
    audio.playDipSound('foam');
    showToast('🫧 已沾滿綿密泡沫，開始刷洗鞋面！', 1400);
  } else {
    creamCharge = 1.0;
    stations.creamStation.bounce = 1.0;
    const pos = stations.creamStation.group.position;
    tools3D.triggerDipPulse(pos);
    particles.emit('creamDauber', new THREE.Vector3(pos.x, pos.y, pos.z + 0.18), new THREE.Vector2(0, 0), 7);
    audio.playDipSound('cream');
    showToast(`🍯 已沾滿${activeShoe.creamLabel}，均勻塗抹鞋面！`, 1400);
  }

  updateChargeUI();
}

function finishAndEvaluate() {
  if (isGameComplete) return;
  isGameComplete = true;
  audio.stopLoop();

  const stepScores = shoeSurface.getAllStepScores();
  const rawAvg = stepScores.reduce((acc, s) => acc + s, 0) / stepScores.length;

  // Authentic residue penalties for leftover unscraped foam or undried moisture!
  const { leftoverFoamPct, leftoverWetPct } = shoeSurface.getResidueStats();
  const penalties = [];
  let totalPenalty = 0;
  if (leftoverFoamPct >= 10) {
    const p = Math.min(25, Math.round(leftoverFoamPct * 0.28));
    totalPenalty += p;
    penalties.push(`殘留泡沫 ${leftoverFoamPct}%（-${p}%）`);
  }
  if (leftoverWetPct >= 15) {
    const p = Math.min(12, Math.round(leftoverWetPct * 0.14));
    totalPenalty += p;
    penalties.push(`尚未烘乾 ${leftoverWetPct}%（-${p}%）`);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(rawAvg - totalPenalty)));
  const tier = getRatingTier(finalScore);

  gradeBadgeEl.textContent = tier.title;
  gradeBadgeEl.className = `grade-badge tier-${tier.key}`;
  gradeScoreEl.textContent = `${finalScore}%`;
  gradeCommentEl.textContent = tier.comment;

  if (penalties.length > 0) {
    residueWarningEl.textContent = `⚠️ 流程扣分：${penalties.join(' · ')}`;
    residueWarningEl.classList.remove('hidden');
  } else {
    residueWarningEl.classList.add('hidden');
  }

  stepScoreGridEl.innerHTML = STEPS.map((step, i) => {
    const val = stepScores[i];
    const cls = val >= 71 ? 'high' : val >= 51 ? 'mid' : 'low';
    return `
      <div class="score-cell">
        <span class="score-cell-name">${i + 1}. ${step.toolLabel}</span>
        <span class="score-cell-val ${cls}">${val}%</span>
      </div>
    `;
  }).join('');

  // Keep the shoe steady and centered after finishing (no auto swaying)
  targetRotX = 0.06;
  targetRotY = 0.0;
  shoeSurface.uniforms.uCompareActive.value = 1.0;
  shoeSurface.uniforms.uCompareSplit.value = 1.0;
  compareSliderEl.value = '100';

  if (finalScore >= 51) {
    audio.playStepComplete(finalScore >= 71);
    particles.emitCelebration(new THREE.Vector3(0.0, 0.18, 0.25));
  } else {
    audio.playStepComplete(false);
  }

  showToast(`🏆 評鑑結果：${tier.title}（總完成度 ${finalScore}%）`, 3200);
  updateUI();
}

function buildShoePickerCards() {
  shoeCardsEl.innerHTML = '';
  SHOES_CATALOG.forEach((shoe) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shoe-card';
    btn.dataset.shoeId = shoe.id;
    btn.innerHTML = `
      <div class="shoe-card-img-wrap">
        <img class="shoe-card-img" src="${shoe.assetBase}/thumb.png${shoe.v ? `?v=${shoe.v}` : ''}" alt="${shoe.name}" />
      </div>
      <span class="shoe-card-name">${shoe.name}</span>
      <span class="shoe-card-tag">${shoe.tag}</span>
      <span class="shoe-card-cream">
        <span class="cream-dot" style="background:${shoe.swatchColor}"></span>
        ${shoe.creamLabel}
      </span>
    `;
    btn.addEventListener('click', () => {
      chooseShoe(shoe.id);
    });
    shoeCardsEl.appendChild(btn);
  });
  syncShoeCardSelection();
}

function syncShoeCardSelection() {
  shoeCardsEl.querySelectorAll('.shoe-card').forEach((card) => {
    card.classList.toggle('selected', card.dataset.shoeId === activeShoe.id);
  });
}

function openShoePicker() {
  isPickerOpen = true;
  audio.stopLoop();
  syncShoeCardSelection();
  shoeModalEl.classList.remove('hidden');
}

function closeShoePicker() {
  isPickerOpen = false;
  shoeModalEl.classList.add('hidden');
}

function applyShoeThemeProps(shoeConfig, dirtyTex, heightImage) {
  // Update 2.5D sculpted shoe geometry + shadow silhouettes
  if (shoeMesh && heightImage) {
    sculptShoeGeometry(shoeMesh.geometry, heightImage, 0.30);
  }
  if (shoeShadowInner && dirtyTex) {
    shoeShadowInner.material.map = dirtyTex;
    shoeShadowInner.material.needsUpdate = true;
  }
  if (shoeShadowOuter && dirtyTex) {
    shoeShadowOuter.material.map = dirtyTex;
    shoeShadowOuter.material.needsUpdate = true;
  }
  // Update 3D Polish Jar cream/lid color, 3D brush tip dollop color & particle tint!
  stations.setCreamTheme(shoeConfig);
  tools3D.setCreamColor(shoeConfig.creamTipHex);
  particles.setCreamColor(shoeConfig.creamParticleRgb);
}

async function chooseShoe(shoeId) {
  if (isSwitchingShoe) return;
  const found = SHOES_CATALOG.find((s) => s.id === shoeId);
  if (!found) return;

  if (found.id === activeShoe.id && !isGameComplete) {
    closeShoePicker();
    showToast(`👞 開始翻新：${found.name}`, 1600);
    return;
  }

  isSwitchingShoe = true;
  try {
    activeShoe = found;
    syncShoeCardSelection();
    const { dirtyTex, heightImage } = await shoeSurface.switchShoe(found);
    applyShoeThemeProps(found, dirtyTex, heightImage);

    isGameComplete = false;
    tiltMode = false;
    currentStepIndex = 0;
    foamCharge = 0.0;
    creamCharge = 0.0;
    targetRotX = 0.06;
    targetRotY = 0.0;
    selectStep(0);
    closeShoePicker();
    showToast(`👞 已換上：${found.name}（搭配${found.creamLabel}）`, 2200);
  } catch (err) {
    console.error('Failed to switch shoe:', err);
    showToast('切換鞋款失敗，請再試一次', 2200);
  } finally {
    isSwitchingShoe = false;
  }
}

function resetGame() {
  isGameComplete = false;
  tiltMode = false;
  currentStepIndex = 0;
  foamCharge = 0.0;
  creamCharge = 0.0;
  targetRotX = 0.06;
  targetRotY = 0.0;
  audio.stopLoop();
  shoeSurface.reset();
  selectStep(0);
  showToast(`👞 已重置${activeShoe.name}，開始翻新！`, 1800);
}

// --- Raycasting for 3D Bench Tools, Dip Stations & Shoe Surface ---
function hitBenchTool(ndc) {
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(stations.toolHitTargets, false);
  if (hits.length === 0) return -1;
  return hits[0].object.userData.toolIndex ?? -1;
}

function hitStation(ndc) {
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(stations.stationHitTargets, false);
  if (hits.length === 0) return null;
  return hits[0].object.userData.station || null;
}

function hitShoeSurface(ndc) {
  if (!shoeMesh) return null;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(shoeMesh, false);
  if (hits.length === 0) return null;
  const hit = hits[0];
  if (!hit.uv) return null;
  const localPt = stageGroup.worldToLocal(hit.point.clone());
  return { uv: hit.uv, localPos: localPt };
}

function paintInterpolatedStroke(uvA, uvB, localPos, moveDir) {
  const step = STEPS[currentStepIndex];

  let chargeFactor = 1.0;
  if (step.requiresDip === 'foam') {
    if (foamCharge <= 0.005) {
      const now = performance.now();
      if (now - lastEmptyHintTime > 1700) {
        lastEmptyHintTime = now;
        stations.foamStation.bounce = 0.7;
        showToast('🫧 刷頭沒泡沫了！先到右側泡沫碗沾取', 1600);
      }
      return;
    }
    chargeFactor = 0.35 + 0.65 * Math.min(1.0, foamCharge * 2.4);
  } else if (step.requiresDip === 'cream') {
    if (creamCharge <= 0.005) {
      const now = performance.now();
      if (now - lastEmptyHintTime > 1700) {
        lastEmptyHintTime = now;
        stations.creamStation.bounce = 0.7;
        showToast('🍯 刷頭沒鞋油了！先到右側鞋油罐沾取', 1600);
      }
      return;
    }
    chargeFactor = 0.35 + 0.65 * Math.min(1.0, creamCharge * 2.4);
  }

  const dist = uvA ? uvA.distanceTo(uvB) : 0;
  const subSteps = Math.max(1, Math.min(18, Math.ceil(dist / 0.012)));

  const PHYSICS_HINTS = {
    need_foam: '🔪 鞋面上沒有泡沫可刮，請先塗清潔泡沫！',
    foam_still_on: '🫧 還有厚重泡沫沒刮乾淨，先用藍波刀刮除！',
    not_wet: '💨 皮革目前是乾的，等起泡刮除後再烘乾！',
    wet_for_cream: '🍯 皮革還濕濕的不易吃油，建議先吹乾！',
    need_cream: `✨ 還沒上${activeShoe.creamLabel}，直接拋光出不了鏡面光澤！`,
    wet_for_buff: '✨ 鞋面還有泡沫或水氣，吹乾上油後再拋光！',
    washed_polish: '🫧 清潔泡沫會把剛上好的鞋油與光澤洗掉喔！'
  };

  let totalDelta = 0;
  let lastBlockedReason = null;
  for (let s = 1; s <= subSteps; s++) {
    const t = s / subSteps;
    const u = uvA ? THREE.MathUtils.lerp(uvA.x, uvB.x, t) : uvB.x;
    const v = uvA ? THREE.MathUtils.lerp(uvA.y, uvB.y, t) : uvB.y;
    const res = shoeSurface.applyStroke(
      currentStepIndex,
      u,
      v,
      step.brushRadius,
      (step.brushStrength * chargeFactor) / Math.sqrt(subSteps)
    );
    totalDelta += res.delta;
    if (res.blockedReason) lastBlockedReason = res.blockedReason;
  }

  if (lastBlockedReason && PHYSICS_HINTS[lastBlockedReason]) {
    const now = performance.now();
    if (now - lastPhysicsHintTime > 2100) {
      lastPhysicsHintTime = now;
      showToast(PHYSICS_HINTS[lastBlockedReason], 2000);
    }
  }

  // Periodically update top circular step checkmarks based on true physical completion
  circleSyncCounter++;
  if (circleSyncCounter >= 7) {
    circleSyncCounter = 0;
    syncTopStepCircles();
  }

  if (step.requiresDip === 'foam' && (dist > 0.001 || totalDelta > 0.001)) {
    const prev = foamCharge;
    const deplete = dist > 0 ? dist * 0.44 + 0.005 : 0.032;
    foamCharge = Math.max(0, foamCharge - deplete);
    updateChargeUI();
    if (prev > 0.005 && foamCharge <= 0.005) {
      foamCharge = 0;
      updateChargeUI();
      stations.foamStation.bounce = 0.85;
      showToast('🫧 泡沫用完了！再沾一下右側泡沫碗', 1800);
    }
  } else if (step.requiresDip === 'cream' && (dist > 0.001 || totalDelta > 0.001)) {
    const prev = creamCharge;
    const deplete = dist > 0 ? dist * 0.44 + 0.005 : 0.032;
    creamCharge = Math.max(0, creamCharge - deplete);
    updateChargeUI();
    if (prev > 0.005 && creamCharge <= 0.005) {
      creamCharge = 0;
      updateChargeUI();
      stations.creamStation.bounce = 0.85;
      showToast('🍯 鞋油用完了！再沾一下右側鞋油罐', 1800);
    }
  }

  const emitProb = step.toolType === 'hairdryer' ? 0.9 : 0.72;
  if (Math.random() < emitProb && (totalDelta > 0.002 || step.toolType === 'hairdryer' || step.toolType === 'buffCloth')) {
    const count = step.toolType === 'scraper' ? 4 : step.toolType === 'hairdryer' ? 3 : 2;
    particles.emit(step.toolType, localPos, moveDir, count);
  }
}

// --- Pointer & Touch Events ---
function updateNDC(e) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  updateNDC(e);
  lastClientX = e.clientX;
  lastClientY = e.clientY;

  if (e.button === 2 || tiltMode || isGameComplete) {
    isTiltingDrag = true;
    return;
  }

  isPrimaryDown = true;
  audio.ensureContext();

  // 1. Check if player tapped a physical 3D tool on the left tabletop!
  const toolHit = hitBenchTool(pointerNDC);
  if (toolHit >= 0) {
    selectStep(toolHit, true);
    isPrimaryDown = false;
    return;
  }

  // 2. Check if player tapped the 3D Foam Bowl or 3D Open Polish Jar on the right tabletop!
  const stationHit = hitStation(pointerNDC);
  if (stationHit) {
    performDip(stationHit);
    return;
  }

  // 3. Otherwise brush/interact with the shoe surface!
  const hit = hitShoeSurface(pointerNDC);
  if (hit) {
    pointerOverShoe = true;
    lastHitWorld.copy(hit.localPos);
    lastHitUv = hit.uv.clone();
    paintInterpolatedStroke(null, hit.uv, hit.localPos, new THREE.Vector2(0, 0));
  }
});

canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - lastClientX;
  const dy = e.clientY - lastClientY;
  lastClientX = e.clientX;
  lastClientY = e.clientY;

  updateNDC(e);

  if (isTiltingDrag) {
    targetRotY = THREE.MathUtils.clamp(targetRotY + dx * 0.0065, -0.58, 0.58);
    targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.0065, -0.48, 0.54);
    return;
  }

  if (!isPrimaryDown && !tiltMode && !isGameComplete) {
    targetRotY = pointerNDC.x * 0.10;
    targetRotX = 0.06 - pointerNDC.y * 0.08;
  }

  const speed = Math.hypot(dx, dy);
  pointerSpeed = Math.min(1.0, speed / 26.0);
  pointerVel.set(dx / 18.0, -dy / 18.0);

  // Detect hover over left physical bench tools for subtle 3D lift & cursor cue
  if (!isPrimaryDown && !tiltMode && !isGameComplete) {
    hoveredBenchTool = hitBenchTool(pointerNDC);
    const overStation = hitStation(pointerNDC);
    canvas.classList.toggle('pointer-hover', hoveredBenchTool >= 0 || Boolean(overStation));
  } else {
    hoveredBenchTool = -1;
    canvas.classList.remove('pointer-hover');
  }

  // Drag-to-dip into right-side 3D Foam Bowl / Polish Jar!
  if (isPrimaryDown && !isGameComplete) {
    const stationHit = hitStation(pointerNDC);
    const step = STEPS[currentStepIndex];
    if (stationHit === 'foam' && step.requiresDip === 'foam' && foamCharge < 0.92) {
      performDip('foam');
    } else if (stationHit === 'cream' && step.requiresDip === 'cream' && creamCharge < 0.92) {
      performDip('cream');
    }
  }

  const hit = hitShoeSurface(pointerNDC);
  if (hit) {
    pointerOverShoe = true;
    lastHitWorld.copy(hit.localPos);

    if (isPrimaryDown && !isGameComplete) {
      paintInterpolatedStroke(lastHitUv, hit.uv, hit.localPos, pointerVel);
      lastHitUv = hit.uv.clone();
    }
  } else {
    pointerOverShoe = false;
    raycaster.setFromCamera(pointerNDC, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.22);
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) {
      lastHitWorld.copy(stageGroup.worldToLocal(pt));
    }
    lastHitUv = null;
  }
});

function endPointer() {
  isPrimaryDown = false;
  isTiltingDrag = false;
  lastHitUv = null;
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => {
  pointerOverShoe = false;
  hoveredBenchTool = -1;
  if (!isTiltingDrag) isPrimaryDown = false;
});

// --- Direct Badge Click Handlers ---
dipFoamBadgeEl.addEventListener('click', (e) => {
  e.stopPropagation();
  performDip('foam');
});

dipCreamBadgeEl.addEventListener('click', (e) => {
  e.stopPropagation();
  performDip('cream');
});

// --- HUD Button Handlers ---
btnPrevStep.addEventListener('click', () => {
  if (currentStepIndex > 0) selectStep(currentStepIndex - 1);
});

btnNextStep.addEventListener('click', () => {
  if (currentStepIndex < STEPS.length - 1) {
    selectStep(currentStepIndex + 1);
    audio.playStepComplete(false);
  } else {
    finishAndEvaluate();
  }
});

btnTiltMode.addEventListener('click', () => {
  tiltMode = !tiltMode;
  if (!tiltMode && !isGameComplete) {
    targetRotX = 0.06;
    targetRotY = 0.0;
  } else if (tiltMode) {
    showToast('↻ 拖曳畫面可傾斜檢查鞋面光澤', 1800);
  }
  updateUI();
});

btnSound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  audio.setEnabled(soundEnabled);
  btnSound.classList.toggle('active', soundEnabled);
  soundIconEl.textContent = soundEnabled ? '🔊' : '🔇';
});

btnViewMode.addEventListener('click', () => {
  isPhoneFrame = !isPhoneFrame;
  deviceStageEl.classList.toggle('fullscreen-mode', !isPhoneFrame);
  btnViewMode.classList.toggle('active', isPhoneFrame);
  viewIconEl.textContent = isPhoneFrame ? '📱' : '🖥';
  updateCameraFraming();
});

btnReset.addEventListener('click', resetGame);
btnReplay.addEventListener('click', resetGame);
btnShoePicker.addEventListener('click', openShoePicker);
btnPickAnother.addEventListener('click', openShoePicker);
btnClosePicker.addEventListener('click', closeShoePicker);

compareSliderEl.addEventListener('input', (e) => {
  shoeSurface.uniforms.uCompareSplit.value = Number(e.target.value) / 100;
});

// --- Project 3D Station Positions to Floating Mobile Badges ---
function updateProjectedBadges() {
  const w = appEl.clientWidth;
  const h = appEl.clientHeight;
  if (w === 0 || h === 0) return;

  const placeBadge = (badgeEl, stationGroup, offsetY = -0.34) => {
    projVec.set(0, offsetY, 0.12);
    stationGroup.localToWorld(projVec);
    projVec.project(camera);
    const sx = (projVec.x * 0.5 + 0.5) * w;
    const sy = (-projVec.y * 0.5 + 0.5) * h;
    badgeEl.style.left = `${Math.max(40, Math.min(w - 38, sx))}px`;
    badgeEl.style.top = `${Math.max(115, Math.min(h - 150, sy))}px`;
  };

  placeBadge(dipFoamBadgeEl, stations.foamStation.group, -0.33);
  placeBadge(dipCreamBadgeEl, stations.creamStation.group, -0.45);
}

// --- Responsive Mobile-First Camera Framing ---
function updateCameraFraming() {
  const w = appEl.clientWidth || window.innerWidth;
  const h = appEl.clientHeight || window.innerHeight;
  const aspect = w / Math.max(h, 1);

  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);

  // Symmetric center framing so left 3D tool tray, center loafer & right 3D dip jars fit cleanly!
  const camDist = aspect < 0.65 ? 7.85 : aspect < 1.0 ? 6.9 : 5.75;
  camera.position.set(0.0, -0.22, camDist);
  camera.lookAt(0.0, 0.12, 0.08);
}
window.addEventListener('resize', updateCameraFraming);

function sculptShoeGeometry(geo, heightImg, heightScale = 0.30) {
  const c = document.createElement('canvas');
  const w = heightImg.width;
  const h = heightImg.height;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(heightImg, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const sampleH = (px, py) => {
    const cx = Math.min(w - 1, Math.max(0, px));
    const cy = Math.min(h - 1, Math.max(0, py));
    return data[(cy * w + cx) * 4] / 255.0;
  };

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const px = Math.floor(u * (w - 1));
    const py = Math.floor((1 - v) * (h - 1));
    const hVal =
      sampleH(px, py) * 0.4 +
      (sampleH(px - 2, py) + sampleH(px + 2, py) + sampleH(px, py - 2) + sampleH(px, py + 2)) * 0.15;
    pos.setZ(i, hVal * heightScale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

// --- Boot ---
async function boot() {
  buildCircularStepper();
  buildShoePickerCards();
  updateCameraFraming();

  const { material, dirtyTex, heightImage } = await shoeSurface.init(activeShoe);

  // Centered neatly between the left 3D tool tray and right 3D dip stations
  const shoeGeo = new THREE.PlaneGeometry(1.24, 2.48, 140, 240);
  sculptShoeGeometry(shoeGeo, heightImage, 0.30);
  shoeMesh = new THREE.Mesh(shoeGeo, material);
  shoeMesh.position.set(0.0, 0.20, 0.0);
  shoeMesh.castShadow = true;
  shoeMesh.receiveShadow = true;
  stageGroup.add(shoeMesh);

  const shadowMatInner = new THREE.MeshBasicMaterial({
    map: dirtyTex,
    color: 0x040201,
    transparent: true,
    opacity: 0.58,
    depthWrite: false
  });
  shoeShadowInner = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 2.54), shadowMatInner);
  shoeShadowInner.position.set(0.04, 0.16, -0.014);
  stageGroup.add(shoeShadowInner);

  const shadowMatOuter = new THREE.MeshBasicMaterial({
    map: dirtyTex,
    color: 0x050201,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });
  shoeShadowOuter = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 2.66), shadowMatOuter);
  shoeShadowOuter.position.set(0.08, 0.12, -0.018);
  stageGroup.add(shoeShadowOuter);

  applyShoeThemeProps(activeShoe, dirtyTex, heightImage);
  selectStep(0);

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    shoeSurface.uniforms.uTime.value = elapsed;

    currentRotX += (targetRotX - currentRotX) * Math.min(1, dt * 8.5);
    currentRotY += (targetRotY - currentRotY) * Math.min(1, dt * 8.5);
    stageGroup.rotation.x = currentRotX;
    stageGroup.rotation.y = currentRotY;

    rimLight.position.x = Math.sin(elapsed * 0.7) * 2.1;
    rimLight.position.y = Math.cos(elapsed * 0.5) * 1.9;

    pointerSpeed *= Math.max(0, 1 - dt * 10);
    pointerVel.multiplyScalar(Math.max(0, 1 - dt * 10));

    if (
      isPrimaryDown &&
      !isGameComplete &&
      pointerOverShoe &&
      STEPS[currentStepIndex].toolType === 'hairdryer' &&
      lastHitUv
    ) {
      paintInterpolatedStroke(lastHitUv, lastHitUv, lastHitWorld, new THREE.Vector2(0, 0));
    }

    shoeSurface.syncTextures();

    const step = STEPS[currentStepIndex];
    const needsFoam = !isGameComplete && step.requiresDip === 'foam' && foamCharge <= 0.02;
    const needsCream = !isGameComplete && step.requiresDip === 'cream' && creamCharge <= 0.02;
    stations.updateStations(dt, needsFoam, needsCream, currentStepIndex, isGameComplete, hoveredBenchTool);
    updateProjectedBadges();

    const showTool = !tiltMode && !isGameComplete && !isPickerOpen && hoveredBenchTool < 0;
    tools3D.update(dt, lastHitWorld, isPrimaryDown && pointerOverShoe, pointerVel, showTool);

    particles.update(dt);
    const hasSupply =
      step.requiresDip === 'foam'
        ? foamCharge > 0.005
        : step.requiresDip === 'cream'
          ? creamCharge > 0.005
          : true;
    const audioTool = hasSupply ? step.toolType : 'dryBrush';
    audio.update(audioTool, isPrimaryDown && pointerOverShoe && !isGameComplete, pointerSpeed, dt);

    renderer.render(scene, camera);
  }

  animate();
}

boot().catch((err) => {
  console.error('Failed to initialize 2.5D Mobile Shoe Shine app:', err);
  showToast('載入資源發生錯誤，請檢查 Console', 6000);
});
