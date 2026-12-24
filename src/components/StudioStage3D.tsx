import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface StudioStage3DProps {
  isPlaying: boolean;
  isAnalyzing: boolean;
  isSpeaking: boolean;
  energyBias: number; // 0..1 progress or subtle variation
  tiltEnabled: boolean;
}

// Pre-allocated math helpers outside render loop (zero GC churn)
const _dummy = new THREE.Object3D();
const _baseColor = new THREE.Color('#1f293b');
const _activeColor = new THREE.Color('#f97316');
const _coolColor = new THREE.Color('#38bdf8');
const _tempColor = new THREE.Color();

function createStudioFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, size, size);

    // Subtle fine grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Accent major grid lines
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.14)';
    ctx.lineWidth = 1.5;
    const major = 256;
    for (let i = 0; i <= size; i += major) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Tiny intersection dots
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    for (let x = 0; x <= size; x += major) {
      for (let y = 0; y <= size; y += major) {
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      12,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const StudioStage3D: React.FC<StudioStage3DProps> = ({
  isPlaying,
  isAnalyzing,
  isSpeaking,
  energyBias,
  tiltEnabled,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Store reactive flags in refs so WebGL scene never re-initializes
  const stateRef = useRef({
    isPlaying,
    isAnalyzing,
    isSpeaking,
    energyBias,
    tiltEnabled,
  });

  useEffect(() => {
    stateRef.current = {
      isPlaying,
      isAnalyzing,
      isSpeaking,
      energyBias,
      tiltEnabled,
    };
  }, [isPlaying, isAnalyzing, isSpeaking, energyBias, tiltEnabled]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    // Detect software WebGL strictly for rendering cost (not scene content)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored
    );

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06080d');
    scene.fog = new THREE.FogExp2('#06080d', 0.032);

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 3.2, 13.5);
    camera.lookAt(0, 0.9, 0);

    // Balanced warm/cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight('#7ab8ff', '#0b0e15', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffe4c4', 2.1);
    keyLight.position.set(7, 11, 9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 35;
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 14;
      keyLight.shadow.camera.bottom = -14;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#f97316', 1.9);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    const cyanFill = new THREE.PointLight('#0ea5e9', 18, 28, 2);
    cyanFill.position.set(9, 4.5, -5);
    scene.add(cyanFill);

    const warmCore = new THREE.PointLight('#f97316', 14, 24, 2);
    warmCore.position.set(-8, 2.2, -3);
    scene.add(warmCore);

    // Disposable resource registry
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // 1. Studio Floor Grid
    const floorTex = createStudioFloorTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    textures.push(floorTex);

    const floorGeo = new THREE.PlaneGeometry(72, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    geometries.push(floorGeo);
    materials.push(floorMat);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.2;
    floor.receiveShadow = true;
    scene.add(floor);

    // 2. Stepped Architectural Soundstage Plinth (Composite multi-part group)
    const plinthGroup = new THREE.Group();
    plinthGroup.position.set(0, -2.2, -2.2);

    const outerBaseGeo = new THREE.CylinderGeometry(8.6, 9.2, 0.28, 72);
    const outerBaseMat = new THREE.MeshStandardMaterial({
      color: '#111622',
      roughness: 0.65,
      metalness: 0.45,
    });
    const outerBase = new THREE.Mesh(outerBaseGeo, outerBaseMat);
    outerBase.position.y = 0.14;
    outerBase.receiveShadow = true;
    plinthGroup.add(outerBase);
    geometries.push(outerBaseGeo);
    materials.push(outerBaseMat);

    const metalTrimGeo = new THREE.TorusGeometry(8.65, 0.04, 14, 96);
    const metalTrimMat = new THREE.MeshStandardMaterial({
      color: '#c26d38',
      roughness: 0.22,
      metalness: 0.92,
      emissive: '#f97316',
      emissiveIntensity: 0.45,
    });
    const metalTrim = new THREE.Mesh(metalTrimGeo, metalTrimMat);
    metalTrim.rotation.x = Math.PI / 2;
    metalTrim.position.y = 0.29;
    plinthGroup.add(metalTrim);
    geometries.push(metalTrimGeo);
    materials.push(metalTrimMat);

    const innerDiskGeo = new THREE.CylinderGeometry(6.8, 7.1, 0.18, 64);
    const innerDiskMat = new THREE.MeshStandardMaterial({
      color: '#0c111a',
      roughness: 0.28,
      metalness: 0.78,
    });
    const innerDisk = new THREE.Mesh(innerDiskGeo, innerDiskMat);
    innerDisk.position.y = 0.36;
    plinthGroup.add(innerDisk);
    geometries.push(innerDiskGeo);
    materials.push(innerDiskMat);

    const innerGlowRingGeo = new THREE.TorusGeometry(6.82, 0.025, 12, 96);
    const innerGlowRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.5,
    });
    const innerGlowRing = new THREE.Mesh(innerGlowRingGeo, innerGlowRingMat);
    innerGlowRing.rotation.x = Math.PI / 2;
    innerGlowRing.position.y = 0.46;
    plinthGroup.add(innerGlowRing);
    geometries.push(innerGlowRingGeo);
    materials.push(innerGlowRingMat);

    // Contact shadow plane
    const shadowTex = createContactShadowTexture();
    textures.push(shadowTex);
    const shadowGeo = new THREE.PlaneGeometry(24, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    plinthGroup.add(contactShadow);
    geometries.push(shadowGeo);
    materials.push(shadowMat);

    scene.add(plinthGroup);

    // 3. Sweeping 3D Acoustic Equalizer Ribbon Array (InstancedMesh, 48 pillars)
    const BAR_COUNT = 48;
    const barGeo = new THREE.BoxGeometry(0.28, 1.0, 0.36);
    barGeo.translate(0, 0.5, 0); // bottom-center pivot so bars grow upward cleanly
    const barMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.84,
      emissive: '#0a0e16',
      emissiveIntensity: 0.35,
    });
    geometries.push(barGeo);
    materials.push(barMat);

    const eqBars = new THREE.InstancedMesh(barGeo, barMat, BAR_COUNT);
    eqBars.frustumCulled = false;
    eqBars.castShadow = !isSoftwareGl;
    eqBars.receiveShadow = true;
    scene.add(eqBars);

    const barAngles: number[] = [];
    const barRadii: number[] = [];
    for (let i = 0; i < BAR_COUNT; i += 1) {
      const t = i / (BAR_COUNT - 1);
      // Wide theatrical crescent behind the center monitor
      barAngles.push(THREE.MathUtils.lerp(-Math.PI * 0.88, -Math.PI * 0.12, t));
      barRadii.push(9.6 + Math.sin(t * Math.PI) * 1.4);
    }

    // 4. Composite Floating Architectural Orbital Gimbals (depth parallax anchor)
    const gimbalGroup = new THREE.Group();
    gimbalGroup.position.set(0, 1.1, -6.2);

    const outerArcGeo = new THREE.TorusGeometry(6.9, 0.055, 16, 128);
    const outerArcMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.24,
      metalness: 0.92,
    });
    const outerArc = new THREE.Mesh(outerArcGeo, outerArcMat);
    outerArc.rotation.x = 0.28;
    gimbalGroup.add(outerArc);
    geometries.push(outerArcGeo);
    materials.push(outerArcMat);

    const innerArcGeo = new THREE.TorusGeometry(5.5, 0.035, 12, 112, Math.PI * 1.45);
    const innerArcMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.78,
    });
    const innerArc = new THREE.Mesh(innerArcGeo, innerArcMat);
    innerArc.rotation.z = 0.4;
    innerArc.rotation.y = -0.35;
    gimbalGroup.add(innerArc);
    geometries.push(innerArcGeo);
    materials.push(innerArcMat);

    const secondaryArcGeo = new THREE.TorusGeometry(4.35, 0.028, 12, 96, Math.PI * 1.1);
    const secondaryArcMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.7,
    });
    const secondaryArc = new THREE.Mesh(secondaryArcGeo, secondaryArcMat);
    secondaryArc.rotation.x = -0.55;
    secondaryArc.rotation.z = 1.6;
    gimbalGroup.add(secondaryArc);
    geometries.push(secondaryArcGeo);
    materials.push(secondaryArcMat);

    scene.add(gimbalGroup);

    // 5. Atmospheric Floating Light Motes (InstancedMesh)
    const MOTE_COUNT = 56;
    const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.42,
    });
    geometries.push(moteGeo);
    materials.push(moteMat);

    const motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    motes.frustumCulled = false;
    const moteData: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
    for (let i = 0; i < MOTE_COUNT; i += 1) {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((i * 7919 + 1313) % 10000) / 10000;
      const r3 = ((i * 4211 + 887) % 10000) / 10000;
      moteData.push({
        x: (r1 - 0.5) * 26,
        y: r2 * 9 - 1.5,
        z: -1 - r3 * 13,
        speed: 0.25 + r2 * 0.55,
        phase: r1 * Math.PI * 2,
      });
    }
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer parallax state
    const pointer = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      if (!stateRef.current.tiltEnabled) {
        pointer.x = 0;
        pointer.y = 0;
        return;
      }
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let isDisposed = false;
    let smoothedEnergy = 0.25;
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function updateScene(dt: number) {
      const st = stateRef.current;
      elapsed += prefersReducedMotion ? 0 : dt;

      const targetEnergy = st.isAnalyzing
        ? 1.0
        : st.isSpeaking
          ? 0.92
          : st.isPlaying
            ? 0.62
            : 0.26;
      smoothedEnergy = THREE.MathUtils.damp(smoothedEnergy, targetEnergy, 3.8, dt);

      // Camera smooth parallax
      const targetCamX = st.tiltEnabled && !prefersReducedMotion ? pointer.x * 1.45 : 0;
      const targetCamY =
        3.15 + (st.tiltEnabled && !prefersReducedMotion ? -pointer.y * 0.65 : 0);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 2.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 2.5, dt);
      camera.lookAt(0, 0.7, -1.8);

      // Rotate orbital studio rings gracefully
      gimbalGroup.rotation.y = elapsed * (st.isAnalyzing ? 0.28 : 0.06);
      innerArc.rotation.z = 0.4 + elapsed * (st.isAnalyzing ? 0.55 : 0.14);
      secondaryArc.rotation.z = 1.6 - elapsed * (st.isSpeaking ? 0.4 : 0.1);
      innerGlowRingMat.emissiveIntensity = st.isAnalyzing
        ? 1.35
        : st.isSpeaking
          ? 1.05
          : 0.55;
      metalTrimMat.emissiveIntensity = st.isSpeaking
        ? 0.95
        : st.isPlaying
          ? 0.62
          : 0.35;

      // Update 48 instanced 3D acoustic bars along the wide rear arc
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const angle = barAngles[i];
        const radius = barRadii[i];
        const x = Math.cos(angle) * radius;
        const z = -2.2 + Math.sin(angle) * radius;

        const norm = i / (BAR_COUNT - 1);
        const centerWeight = 0.45 + 0.55 * Math.sin(norm * Math.PI);
        const wave =
          0.5 +
          0.5 *
            Math.sin(
              elapsed * (st.isAnalyzing ? 5.2 : st.isSpeaking ? 4.4 : 2.1) +
                i * 0.42 +
                st.energyBias * 6.0
            );
        const secondaryWave = 0.5 + 0.5 * Math.cos(elapsed * 1.4 - i * 0.27);
        const heightScale =
          0.45 + centerWeight * (wave * 2.8 + secondaryWave * 1.4) * smoothedEnergy;

        _dummy.position.set(x, -1.85, z);
        _dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        _dummy.scale.set(1, heightScale, 1);
        _dummy.updateMatrix();
        eqBars.setMatrixAt(i, _dummy.matrix);

        const highlight = Math.min(1, heightScale / 4.2);
        if (st.isAnalyzing) {
          _tempColor.copy(_baseColor).lerp(_coolColor, highlight * 0.95);
        } else {
          _tempColor.copy(_baseColor).lerp(_activeColor, highlight * 0.92);
        }
        eqBars.setColorAt(i, _tempColor);
      }
      eqBars.instanceMatrix.needsUpdate = true;
      if (eqBars.instanceColor) eqBars.instanceColor.needsUpdate = true;

      // Update drifting light motes
      for (let i = 0; i < MOTE_COUNT; i += 1) {
        const m = moteData[i];
        const yOff = Math.sin(elapsed * m.speed + m.phase) * 0.45;
        const xOff = Math.cos(elapsed * m.speed * 0.5 + m.phase) * 0.25;
        _dummy.position.set(m.x + xOff, m.y + yOff, m.z);
        _dummy.rotation.set(elapsed * 0.4 + m.phase, elapsed * 0.3, 0);
        const s = 0.7 + 0.5 * Math.sin(elapsed * 1.2 + m.phase);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    function tick() {
      if (isDisposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      updateScene(dt);
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Initial synchronous draw & start loop
    updateScene(0.016);
    renderer.render(scene, camera);
    if (!prefersReducedMotion) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_65%,rgba(234,88,12,0.18),transparent_55%),radial-gradient(ellipse_at_80%_25%,rgba(14,165,233,0.12),transparent_48%),linear-gradient(180deg,#06080d_0%,#0b101b_60%,#07090f_100%)]"
      />
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
    />
  );
};
