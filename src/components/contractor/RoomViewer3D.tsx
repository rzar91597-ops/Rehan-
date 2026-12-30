import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  RotateCw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { RoomFurnitureItem } from '../../types/assistant';
import {
  buildFurnitureGroup,
  createFloorTexture,
  disposeObject3D,
} from './room3dModels';

interface RoomViewer3DProps {
  roomName: string;
  lenFt: number;
  widFt: number;
  floorHex: string;
  wallHex: string;
  items: RoomFurnitureItem[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveSelected: (dx: number, dy: number) => void;
  onRotateSelected: () => void;
  onDeleteSelected: () => void;
}

type CameraPreset = 'iso' | 'top' | 'eye' | 'front';
type LightingMood = 'daylight' | 'warm' | 'studio';

const WALL_HEIGHT_FT = 9.5;
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function RoomViewer3D({
  roomName,
  lenFt,
  widFt,
  floorHex,
  wallHex,
  items,
  selectedId,
  onSelect,
  onMoveSelected,
  onRotateSelected,
  onDeleteSelected,
}: RoomViewer3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [mood, setMood] = useState<LightingMood>('daylight');
  const [showCeiling, setShowCeiling] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const sceneApiRef = useRef<{
    rebuildRoom: (
      l: number,
      w: number,
      fHex: string,
      wHex: string,
      list: RoomFurnitureItem[],
      selId: string | null,
      ceiling: boolean
    ) => void;
    applyMood: (m: LightingMood) => void;
    goToPreset: (p: CameraPreset, l: number, w: number) => void;
    exportPng: () => void;
  } | null>(null);

  const safeLen = Math.max(6, Math.min(40, lenFt || 14));
  const safeWid = Math.max(6, Math.min(40, widFt || 12));
  const selectedItem = items.find((i) => i.id === selectedId) || null;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.Fog(0x0b1220, 42, 110);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 160);
    camera.position.set(safeLen * 0.92, WALL_HEIGHT_FT * 1.45, safeWid * 1.18);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Mandatory studio environment map for PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 4;
    controls.maxDistance = 58;
    controls.target.set(0, 1.8, 0);
    controls.update();

    // Warm/cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b2f24, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    keyLight.position.set(16, 22, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.7);
    rimLight.position.set(-16, 12, -14);
    scene.add(rimLight);

    const roomWarmBulb = new THREE.PointLight(0xffcf86, 18, 34, 1.6);
    roomWarmBulb.position.set(0, WALL_HEIGHT_FT - 1.4, 0);
    scene.add(roomWarmBulb);

    // Subtle ground studio grid outside the room
    const baseGrid = new THREE.GridHelper(90, 45, 0x1e3a5f, 0x132238);
    baseGrid.position.y = -0.22;
    scene.add(baseGrid);

    const roomGroup = new THREE.Group();
    const furnitureGroup = new THREE.Group();
    scene.add(roomGroup);
    scene.add(furnitureGroup);

    // Coalesced on-demand renderer with software-WebGL pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitioning = false;
    let lastTs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        renderDirty = false;

        if (transitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7, dt);
          if (
            camera.position.distanceTo(_targetPos) < 0.08 &&
            controls.target.distanceTo(_targetLook) < 0.06
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            transitioning = false;
          } else {
            renderDirty = true;
          }
        }

        const stillDamping = controls.update();
        if (stillDamping) renderDirty = true;

        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('start', () => {
      transitioning = false;
    });
    controls.addEventListener('change', requestRender);

    // Raycasting selection (distinguish click from orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(furnitureGroup.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.furnitureId) {
          obj = obj.parent;
        }
        onSelectRef.current(obj?.userData?.furnitureId || null);
      } else {
        onSelectRef.current(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const rebuildRoom = (
      l: number,
      w: number,
      fHex: string,
      wHex: string,
      list: RoomFurnitureItem[],
      selId: string | null,
      ceiling: boolean
    ) => {
      disposeObject3D(roomGroup);
      roomGroup.clear();
      disposeObject3D(furnitureGroup);
      furnitureGroup.clear();

      // Floor slab with procedural texture
      const floorTex = createFloorTexture(fHex, renderer.capabilities.getMaxAnisotropy());
      floorTex.repeat.set(Math.max(1, l / 4), Math.max(1, w / 4));
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.42,
        metalness: 0.04,
      });
      const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(l + 0.8, 0.2, w + 0.8), floorMat);
      floorSlab.position.set(0, -0.1, 0);
      floorSlab.receiveShadow = true;
      roomGroup.add(floorSlab);

      // Architectural walls (cutaway front/right low lip so camera sees inside clearly)
      const wallT = 0.4;
      const backWallMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(wHex).lerp(new THREE.Color(0xf1f5f9), 0.72),
        roughness: 0.82,
        metalness: 0.02,
      });
      const accentWallMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(wHex),
        roughness: 0.74,
        metalness: 0.05,
      });
      const skirtingMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.5,
        metalness: 0.15,
      });

      // Back wall (North, -Z)
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(l + wallT * 2, WALL_HEIGHT_FT, wallT),
        accentWallMat
      );
      backWall.position.set(0, WALL_HEIGHT_FT / 2, -w / 2 - wallT / 2);
      backWall.receiveShadow = true;
      backWall.castShadow = true;
      roomGroup.add(backWall);

      // Left wall (West, -X)
      const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(wallT, WALL_HEIGHT_FT, w),
        backWallMat
      );
      leftWall.position.set(-l / 2 - wallT / 2, WALL_HEIGHT_FT / 2, 0);
      leftWall.receiveShadow = true;
      leftWall.castShadow = true;
      roomGroup.add(leftWall);

      // Cutaway low trim walls on front & right so room silhouette reads sharply
      const lowH = 0.65;
      const rightLip = new THREE.Mesh(
        new THREE.BoxGeometry(wallT, lowH, w + wallT),
        skirtingMat
      );
      rightLip.position.set(l / 2 + wallT / 2, lowH / 2, 0);
      roomGroup.add(rightLip);

      const frontLip = new THREE.Mesh(
        new THREE.BoxGeometry(l + wallT * 2, lowH, wallT),
        skirtingMat
      );
      frontLip.position.set(0, lowH / 2, w / 2 + wallT / 2);
      roomGroup.add(frontLip);

      // Baseboards on tall walls
      const bbBack = new THREE.Mesh(new THREE.BoxGeometry(l, 0.35, 0.08), skirtingMat);
      bbBack.position.set(0, 0.175, -w / 2 + 0.04);
      roomGroup.add(bbBack);
      const bbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, w), skirtingMat);
      bbLeft.position.set(-l / 2 + 0.04, 0.175, 0);
      roomGroup.add(bbLeft);

      // Optional POP False Ceiling with glowing cove strip
      if (ceiling) {
        const ceilMat = new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.78,
          metalness: 0.0,
          transparent: true,
          opacity: 0.88,
        });
        const outerBand = new THREE.Mesh(new THREE.BoxGeometry(l, 0.32, w), ceilMat);
        outerBand.position.set(0, WALL_HEIGHT_FT, 0);
        roomGroup.add(outerBand);

        // Recessed cove glow rectangle
        const coveMat = new THREE.MeshStandardMaterial({
          color: 0xfff3d1,
          emissive: 0xffd27d,
          emissiveIntensity: 1.5,
          roughness: 0.3,
        });
        const coveFrame = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(2, l - 2.6), 0.14, Math.max(2, w - 2.6)),
          coveMat
        );
        coveFrame.position.set(0, WALL_HEIGHT_FT - 0.16, 0);
        roomGroup.add(coveFrame);
      }

      // Mount every composite furniture item mapped from 2D top-left feet coords
      for (const it of list) {
        const fg = buildFurnitureGroup(it, it.id === selId, isSoftwareGl);
        const cx = it.xFt + it.wFt / 2 - l / 2;
        const cz = it.yFt + it.hFt / 2 - w / 2;
        fg.position.set(cx, 0, cz);
        furnitureGroup.add(fg);
      }

      requestRender();
    };

    const applyMood = (m: LightingMood) => {
      if (m === 'daylight') {
        scene.background = new THREE.Color(0x0b1220);
        (scene.fog as THREE.Fog).color.set(0x0b1220);
        hemiLight.color.set(0xdbeafe);
        hemiLight.groundColor.set(0x3b2f24);
        hemiLight.intensity = 1.0;
        keyLight.color.set(0xfff4df);
        keyLight.intensity = 2.0;
        rimLight.color.set(0x7dd3fc);
        rimLight.intensity = 0.72;
        roomWarmBulb.intensity = 14;
      } else if (m === 'warm') {
        scene.background = new THREE.Color(0x080b14);
        (scene.fog as THREE.Fog).color.set(0x080b14);
        hemiLight.color.set(0x475569);
        hemiLight.groundColor.set(0x2a1b10);
        hemiLight.intensity = 0.55;
        keyLight.color.set(0xffb86c);
        keyLight.intensity = 1.0;
        rimLight.color.set(0x38bdf8);
        rimLight.intensity = 0.55;
        roomWarmBulb.intensity = 42;
      } else {
        scene.background = new THREE.Color(0xe2e8f0);
        (scene.fog as THREE.Fog).color.set(0xe2e8f0);
        hemiLight.color.set(0xffffff);
        hemiLight.groundColor.set(0x94a3b8);
        hemiLight.intensity = 1.15;
        keyLight.color.set(0xffffff);
        keyLight.intensity = 1.85;
        rimLight.color.set(0xcbd5e1);
        rimLight.intensity = 0.7;
        roomWarmBulb.intensity = 8;
      }
      requestRender();
    };

    const goToPreset = (p: CameraPreset, l: number, w: number) => {
      if (p === 'iso') {
        _targetPos.set(l * 0.92, WALL_HEIGHT_FT * 1.45, w * 1.18);
        _targetLook.set(0, 1.8, 0);
      } else if (p === 'top') {
        _targetPos.set(0, Math.max(l, w) * 1.45, 0.5);
        _targetLook.set(0, 0, 0);
      } else if (p === 'eye') {
        _targetPos.set(l * 0.36, 4.4, w * 0.42);
        _targetLook.set(-l * 0.1, 2.8, -w * 0.25);
      } else {
        _targetPos.set(0, 6.2, w * 1.25);
        _targetLook.set(0, 2.4, 0);
      }
      transitioning = true;
      requestRender();
    };

    const exportPng = () => {
      renderer.render(scene, camera);
      const src = renderer.domElement;
      const out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(src, 0, 0);
      ctx.fillStyle = 'rgba(6, 11, 20, 0.78)';
      ctx.fillRect(0, out.height - 54, out.width, 54);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`REHAN INTERIORS · ${roomName} (${safeLen}×${safeWid} ft) · 3D VIEW`, 20, out.height - 20);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Mob: 8738647315', out.width - 20, out.height - 21);

      const a = document.createElement('a');
      a.download = `rehan-interiors-3d-${roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.href = out.toDataURL('image/png');
      a.click();
    };

    sceneApiRef.current = { rebuildRoom, applyMood, goToPreset, exportPng };

    rebuildRoom(safeLen, safeWid, floorHex, wallHex, items, selectedId, showCeiling);
    applyMood(mood);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 640;
      const nh = container.clientHeight || 420;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeObject3D(roomGroup);
      disposeObject3D(furnitureGroup);
      envTex.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
    };
    // Mount WebGL canvas once so React UI updates never reset the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneApiRef.current?.rebuildRoom(
      safeLen,
      safeWid,
      floorHex,
      wallHex,
      items,
      selectedId,
      showCeiling
    );
  }, [safeLen, safeWid, floorHex, wallHex, items, selectedId, showCeiling]);

  useEffect(() => {
    sceneApiRef.current?.applyMood(mood);
  }, [mood]);

  const handlePreset = (p: CameraPreset) => {
    setCameraPreset(p);
    sceneApiRef.current?.goToPreset(p, safeLen, safeWid);
  };

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] rounded-2xl overflow-hidden border border-sky-500/35 bg-[#0B1220]">
      {/* Dedicated WebGL canvas container (zero sibling overlays inside) */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Minimal Top-Left Badge */}
      <div className="pointer-events-none absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-[#060B14]/85 border border-sky-500/30 text-[11px] font-semibold text-sky-100">
        3D Live · {roomName} ({safeLen}×{safeWid} ft)
      </div>

      {/* Collapsible Bottom Control Dock (zero viewport occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(94%,760px)] flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#060B14]/90 border border-sky-500/30 text-[10px] font-semibold text-sky-200 hover:bg-sky-900/60"
        >
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="w-full p-2.5 rounded-2xl bg-[#060B14]/92 border border-sky-500/30 shadow-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {/* Camera presets */}
              <div className="flex items-center gap-1">
                <Camera className="w-3.5 h-3.5 text-sky-400 mr-0.5" />
                {(
                  [
                    { id: 'iso', label: 'Iso' },
                    { id: 'front', label: 'Front' },
                    { id: 'eye', label: 'Inside' },
                    { id: 'top', label: 'Top' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePreset(p.id)}
                    className={`px-2 py-1 rounded-lg font-medium ${
                      cameraPreset === p.id
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Lighting mood + Ceiling toggle + PNG export */}
              <div className="flex flex-wrap items-center gap-1">
                <Sun className="w-3.5 h-3.5 text-amber-400 mr-0.5" />
                {(
                  [
                    { id: 'daylight', label: 'Day' },
                    { id: 'warm', label: 'Evening' },
                    { id: 'studio', label: 'Studio' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMood(m.id)}
                    className={`px-2 py-1 rounded-lg font-medium ${
                      mood === m.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setShowCeiling((v) => !v)}
                  className={`px-2 py-1 rounded-lg font-medium flex items-center gap-1 ${
                    showCeiling
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  Ceiling
                </button>

                <button
                  type="button"
                  onClick={() => sceneApiRef.current?.exportPng()}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  3D PNG
                </button>
              </div>
            </div>

            {selectedItem && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-sky-500/20 text-[11px]">
                <span className="text-sky-200 font-semibold truncate">
                  {selectedItem.label} ({selectedItem.wFt}×{selectedItem.hFt} ft)
                </span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onMoveSelected(-0.5, 0)} className="p-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700" title="Move Left"><ArrowLeft className="w-3 h-3" /></button>
                  <button type="button" onClick={() => onMoveSelected(0, -0.5)} className="p-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700" title="Move Back"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" onClick={() => onMoveSelected(0, 0.5)} className="p-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700" title="Move Forward"><ArrowDown className="w-3 h-3" /></button>
                  <button type="button" onClick={() => onMoveSelected(0.5, 0)} className="p-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700" title="Move Right"><ArrowRight className="w-3 h-3" /></button>
                  <button type="button" onClick={onRotateSelected} className="px-2 py-1 rounded bg-sky-600 text-white flex items-center gap-1"><RotateCw className="w-3 h-3" /> Rotate</button>
                  <button type="button" onClick={onDeleteSelected} className="px-2 py-1 rounded bg-rose-600 text-white flex items-center gap-1"><Trash2 className="w-3 h-3" /></button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
