import * as THREE from 'three';
import type { RoomFurnitureItem } from '../../types/assistant';

/**
 * Generates a procedural tile / wood floor CanvasTexture in sRGB color space.
 */
export function createFloorTexture(
  hexColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = new THREE.Color(hexColor);
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    const isWood = hsl.h > 0.04 && hsl.h < 0.14 && hsl.s > 0.15;

    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, size, size);

    if (isWood) {
      // Wood planks with subtle grain variation
      const plankH = size / 8;
      for (let i = 0; i < 8; i++) {
        const y = i * plankH;
        const delta = (i % 2 === 0 ? 1 : -1) * 0.025 + ((i * 37) % 10) * 0.004 - 0.02;
        const col = new THREE.Color().setHSL(
          hsl.h,
          Math.min(1, hsl.s),
          THREE.MathUtils.clamp(hsl.l + delta, 0.08, 0.92)
        );
        ctx.fillStyle = `#${col.getHexString()}`;
        ctx.fillRect(0, y, size, plankH - 2);

        // Subtle grain lines
        ctx.strokeStyle = 'rgba(40, 22, 8, 0.12)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 6; g++) {
          ctx.beginPath();
          ctx.moveTo(0, y + 6 + g * 9);
          ctx.bezierCurveTo(
            size * 0.3,
            y + 4 + g * 9,
            size * 0.7,
            y + 10 + g * 9,
            size,
            y + 6 + g * 9
          );
          ctx.stroke();
        }
        // Staggered plank seam
        ctx.fillStyle = 'rgba(20, 10, 4, 0.32)';
        ctx.fillRect(0, y + plankH - 2, size, 2);
        const jointX = ((i * 173 + 90) % (size - 40)) + 20;
        ctx.fillRect(jointX, y, 2, plankH);
      }
    } else {
      // Large-format architectural tile / marble grid
      const cells = 2;
      const cell = size / cells;
      const grout = hsl.l < 0.35 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const tint = (r + c) % 2 === 0 ? 0.012 : -0.012;
          const col = new THREE.Color().setHSL(
            hsl.h,
            hsl.s,
            THREE.MathUtils.clamp(hsl.l + tint, 0.08, 0.96)
          );
          ctx.fillStyle = `#${col.getHexString()}`;
          ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
        }
      }
      // Subtle marble veins
      ctx.strokeStyle =
        hsl.l < 0.35 ? 'rgba(148,163,184,0.10)' : 'rgba(100,116,139,0.09)';
      ctx.lineWidth = 2;
      for (let v = 0; v < 5; v++) {
        ctx.beginPath();
        ctx.moveTo(0, (v * 110) % size);
        ctx.bezierCurveTo(
          size * 0.33,
          (v * 110 + 70) % size,
          size * 0.66,
          (v * 110 - 50 + size) % size,
          size,
          (v * 110 + 30) % size
        );
        ctx.stroke();
      }
      // Grout seams
      ctx.strokeStyle = grout;
      ctx.lineWidth = 3;
      for (let i = 0; i <= cells; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(size, i * cell);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Helper to create a shadow-ready box mesh with bottom-left or center pivot adjustments.
 */
function addPart(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
  return mesh;
}

/**
 * Builds a composite multi-part 3D furniture Group centered on (0, 0, 0) at bottom (y = 0).
 * 1 Three.js unit = 1 foot so dimensions match the 2D Room Planner directly.
 */
export function buildFurnitureGroup(
  item: RoomFurnitureItem,
  isSelected: boolean,
  isSoftwareGl: boolean
): THREE.Group {
  const g = new THREE.Group();
  g.name = `furniture_${item.id}`;
  g.userData = { furnitureId: item.id, kind: item.kind };

  const W = Math.max(0.4, item.wFt);
  const D = Math.max(0.4, item.hFt);

  const primaryColor = new THREE.Color(item.color || '#38bdf8');
  const woodDark = new THREE.MeshStandardMaterial({
    color: 0x3f2d21,
    roughness: 0.62,
    metalness: 0.04,
  });
  const woodLight = new THREE.MeshStandardMaterial({
    color: 0xc29b6e,
    roughness: 0.52,
    metalness: 0.04,
  });
  const fabricMain = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.88,
    metalness: 0.0,
  });
  const fabricSoft = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.92,
    metalness: 0.0,
  });
  const metalGold = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.22,
    metalness: 0.92,
  });
  const metalChrome = new THREE.MeshStandardMaterial({
    color: 0xd4d8de,
    roughness: 0.16,
    metalness: 0.95,
  });
  const matteDark = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.42,
    metalness: 0.25,
  });
  const stoneTop = new THREE.MeshStandardMaterial({
    color: 0xe6e8ec,
    roughness: 0.25,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbce6ff,
    roughness: 0.06,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.42,
    clearcoat: 1.0,
    depthWrite: false,
  });

  switch (item.kind) {
    case 'bed': {
      // 4 wood legs + base platform + tall headboard + mattress + duvet + 2 pillows + brass trim
      const legH = 0.55;
      const lx = W / 2 - 0.35;
      const lz = D / 2 - 0.35;
      addPart(g, 0.25, legH, 0.25, -lx, legH / 2, -lz, woodDark);
      addPart(g, 0.25, legH, 0.25, lx, legH / 2, -lz, woodDark);
      addPart(g, 0.25, legH, 0.25, -lx, legH / 2, lz, woodDark);
      addPart(g, 0.25, legH, 0.25, lx, legH / 2, lz, woodDark);
      // Base frame
      addPart(g, W, 0.65, D, 0, legH + 0.325, 0, woodLight);
      // Headboard
      addPart(g, W + 0.2, 3.6, 0.35, 0, 1.8, -D / 2 + 0.18, woodDark);
      addPart(g, W - 0.2, 2.3, 0.14, 0, 2.15, -D / 2 + 0.42, fabricMain);
      // Brass headboard accent strip
      addPart(g, W + 0.22, 0.08, 0.38, 0, 3.6, -D / 2 + 0.18, metalGold, false);
      // Mattress
      addPart(g, W - 0.25, 0.65, D - 0.45, 0, legH + 0.96, 0.1, fabricSoft);
      // Duvet / quilt overlay
      addPart(g, W - 0.12, 0.26, D * 0.62, 0, legH + 1.32, D * 0.16, fabricMain);
      // Folded top sheet rim
      addPart(g, W - 0.18, 0.16, 0.65, 0, legH + 1.38, -D * 0.12, fabricSoft);
      // Two plush pillows
      const pw = Math.min(2.1, (W - 1.0) / 2);
      addPart(g, pw, 0.35, 1.15, -W * 0.23, legH + 1.44, -D / 2 + 1.15, fabricSoft);
      addPart(g, pw, 0.35, 1.15, W * 0.23, legH + 1.44, -D / 2 + 1.15, fabricSoft);
      break;
    }

    case 'wardrobe': {
      const H = 7.4;
      // Plinth base
      addPart(g, W - 0.08, 0.32, D - 0.12, 0, 0.16, 0, woodDark);
      // Main carcass
      addPart(g, W, H - 0.55, D, 0, 0.32 + (H - 0.55) / 2, 0, woodLight);
      // Top cornice trim
      addPart(g, W + 0.12, 0.23, D + 0.1, 0, H - 0.115, 0, woodDark);
      // Shutter panels (2 or 3 depending on width)
      const doors = W >= 5.2 ? 3 : 2;
      const dw = (W - 0.12) / doors;
      for (let i = 0; i < doors; i++) {
        const dx = -W / 2 + 0.06 + dw * (i + 0.5);
        addPart(g, dw - 0.05, H - 0.95, 0.08, dx, 0.4 + (H - 0.95) / 2, D / 2 + 0.03, fabricMain);
        // Tall brushed-gold handle
        const hx = i % 2 === 0 ? dx + dw * 0.34 : dx - dw * 0.34;
        addPart(g, 0.06, 1.4, 0.1, hx, 3.6, D / 2 + 0.1, metalGold, false);
      }
      // Subtle loft line band
      addPart(g, W + 0.02, 0.07, 0.1, 0, 5.4, D / 2 + 0.05, woodDark, false);
      break;
    }

    case 'sofa': {
      // Tapered legs
      const lx = W / 2 - 0.3;
      const lz = D / 2 - 0.25;
      addPart(g, 0.2, 0.45, 0.2, -lx, 0.225, -lz, woodDark);
      addPart(g, 0.2, 0.45, 0.2, lx, 0.225, -lz, woodDark);
      addPart(g, 0.2, 0.45, 0.2, -lx, 0.225, lz, woodDark);
      addPart(g, 0.2, 0.45, 0.2, lx, 0.225, lz, woodDark);
      // Base rail
      addPart(g, W, 0.52, D, 0, 0.45 + 0.26, 0, woodDark);
      // Backrest shell
      addPart(g, W, 1.95, 0.55, 0, 1.72, -D / 2 + 0.28, fabricMain);
      // Left & right armrests
      addPart(g, 0.52, 1.42, D - 0.1, -W / 2 + 0.26, 1.46, 0.02, fabricMain);
      addPart(g, 0.52, 1.42, D - 0.1, W / 2 - 0.26, 1.46, 0.02, fabricMain);
      // 3 Seat cushions + 3 Back cushions
      const innerW = W - 1.12;
      const count = W >= 5.5 ? 3 : 2;
      const cw = innerW / count;
      for (let i = 0; i < count; i++) {
        const cx = -innerW / 2 + cw * (i + 0.5);
        addPart(g, cw - 0.08, 0.52, D - 0.68, cx, 1.24, 0.22, fabricSoft);
        addPart(g, cw - 0.1, 1.15, 0.36, cx, 1.98, -D / 2 + 0.72, fabricSoft);
      }
      // 2 Accent cushions
      const p1 = addPart(g, 0.85, 0.82, 0.24, -innerW / 2 + 0.48, 1.85, -D / 2 + 1.05, fabricMain);
      p1.rotation.z = 0.22;
      const p2 = addPart(g, 0.85, 0.82, 0.24, innerW / 2 - 0.48, 1.85, -D / 2 + 1.05, fabricMain);
      p2.rotation.z = -0.22;
      break;
    }

    case 'tv': {
      // Back fluted wood accent panel
      addPart(g, W, 6.2, 0.14, 0, 3.1, -D / 2 + 0.08, woodLight);
      const slats = Math.min(12, Math.max(6, Math.floor(W * 1.6)));
      for (let i = 0; i < slats; i++) {
        const sx = -W / 2 + 0.25 + (i * (W - 0.5)) / Math.max(1, slats - 1);
        addPart(g, 0.08, 6.0, 0.08, sx, 3.1, -D / 2 + 0.18, woodDark, false);
      }
      // Low console cabinet
      addPart(g, W, 1.45, D * 0.85, 0, 1.05, 0.08, matteDark);
      // Marble top strip
      addPart(g, W + 0.06, 0.1, D * 0.88, 0, 1.82, 0.08, stoneTop);
      // Brass drawer pulls
      addPart(g, 0.8, 0.05, 0.06, -W * 0.25, 1.15, D * 0.48, metalGold, false);
      addPart(g, 0.8, 0.05, 0.06, W * 0.25, 1.15, D * 0.48, metalGold, false);
      // Flat screen TV
      const tvW = Math.min(W * 0.82, 5.2);
      const tvH = tvW * 0.56;
      addPart(g, tvW + 0.14, tvH + 0.14, 0.14, 0, 3.65, -D / 2 + 0.36, matteDark);
      const screenMat = new THREE.MeshStandardMaterial({
        color: 0x050910,
        roughness: 0.12,
        metalness: 0.65,
      });
      addPart(g, tvW, tvH, 0.04, 0, 3.65, -D / 2 + 0.44, screenMat, false);
      // Soundbar
      addPart(g, tvW * 0.65, 0.2, 0.26, 0, 2.02, -D / 2 + 0.48, matteDark);
      break;
    }

    case 'table': {
      // Center coffee table with glass/marble top & lower wood shelf
      const lx = W / 2 - 0.24;
      const lz = D / 2 - 0.24;
      addPart(g, 0.16, 1.38, 0.16, -lx, 0.69, -lz, woodDark);
      addPart(g, 0.16, 1.38, 0.16, lx, 0.69, -lz, woodDark);
      addPart(g, 0.16, 1.38, 0.16, -lx, 0.69, lz, woodDark);
      addPart(g, 0.16, 1.38, 0.16, lx, 0.69, lz, woodDark);
      // Lower shelf
      addPart(g, W - 0.3, 0.1, D - 0.3, 0, 0.48, 0, woodLight);
      // Frame apron
      addPart(g, W - 0.1, 0.14, D - 0.1, 0, 1.36, 0, metalGold, false);
      // Glass/marble tabletop
      addPart(g, W, 0.12, D, 0, 1.48, 0, glassMat, false);
      break;
    }

    case 'dining': {
      // Table
      const lx = W / 2 - 0.35;
      const lz = D / 2 - 0.35;
      addPart(g, 0.22, 2.45, 0.22, -lx, 1.225, -lz, woodDark);
      addPart(g, 0.22, 2.45, 0.22, lx, 1.225, -lz, woodDark);
      addPart(g, 0.22, 2.45, 0.22, -lx, 1.225, lz, woodDark);
      addPart(g, 0.22, 2.45, 0.22, lx, 1.225, lz, woodDark);
      addPart(g, W, 0.18, D, 0, 2.52, 0, stoneTop);
      // 4 minimalist chairs tucked neatly
      const chairs = [
        { x: -W * 0.24, z: -D / 2 - 0.35, rot: 0 },
        { x: W * 0.24, z: -D / 2 - 0.35, rot: 0 },
        { x: -W * 0.24, z: D / 2 + 0.35, rot: Math.PI },
        { x: W * 0.24, z: D / 2 + 0.35, rot: Math.PI },
      ];
      chairs.forEach((c) => {
        const ch = new THREE.Group();
        addPart(ch, 1.25, 0.14, 1.25, 0, 1.48, 0, fabricMain);
        addPart(ch, 1.22, 1.35, 0.14, 0, 2.18, -0.56, woodDark);
        addPart(ch, 0.1, 1.45, 0.1, -0.52, 0.725, -0.52, woodDark);
        addPart(ch, 0.1, 1.45, 0.1, 0.52, 0.725, -0.52, woodDark);
        addPart(ch, 0.1, 1.45, 0.1, -0.52, 0.725, 0.52, woodDark);
        addPart(ch, 0.1, 1.45, 0.1, 0.52, 0.725, 0.52, woodDark);
        ch.position.set(c.x, 0, c.z);
        ch.rotation.y = c.rot;
        g.add(ch);
      });
      break;
    }

    case 'kitchen': {
      // Base cabinets
      addPart(g, W - 0.1, 0.3, D - 0.15, 0, 0.15, -0.05, matteDark);
      addPart(g, W, 2.55, D - 0.08, 0, 1.575, 0, fabricMain);
      // Granite / quartz countertop
      addPart(g, W + 0.08, 0.16, D + 0.08, 0, 2.93, 0.02, stoneTop);
      // Backsplash panel
      addPart(g, W, 2.1, 0.08, 0, 4.02, -D / 2 + 0.04, stoneTop);
      // Wall overhead cabinets
      addPart(g, W, 2.0, D * 0.55, 0, 6.0, -D * 0.22, woodLight);
      // Sink basin + chrome faucet
      addPart(g, 1.8, 0.08, 1.2, -W * 0.22, 3.02, 0.05, metalChrome, false);
      addPart(g, 0.1, 0.85, 0.1, -W * 0.22, 3.45, -0.45, metalChrome, false);
      addPart(g, 0.1, 0.1, 0.42, -W * 0.22, 3.86, -0.28, metalChrome, false);
      // Glass hob + 2 burners
      addPart(g, 2.1, 0.05, 1.25, W * 0.22, 3.03, 0.04, matteDark, false);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.06, 16), metalChrome);
      b1.position.set(W * 0.22 - 0.48, 3.06, 0.04);
      g.add(b1);
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 16), metalChrome);
      b2.position.set(W * 0.22 + 0.48, 3.06, 0.04);
      g.add(b2);
      break;
    }

    case 'desk': {
      // Desktop slab
      addPart(g, W, 0.16, D, 0, 2.48, 0, woodLight);
      // Drawer pedestal on right
      addPart(g, Math.min(1.25, W * 0.32), 2.4, D - 0.16, W / 2 - Math.min(0.65, W * 0.16), 1.2, 0, matteDark);
      // Steel leg frame on left
      addPart(g, 0.12, 2.4, 0.12, -W / 2 + 0.2, 1.2, -D / 2 + 0.2, metalChrome);
      addPart(g, 0.12, 2.4, 0.12, -W / 2 + 0.2, 1.2, D / 2 - 0.2, metalChrome);
      // Monitor
      addPart(g, 0.5, 0.08, 0.4, 0, 2.6, -D * 0.22, matteDark);
      addPart(g, 0.1, 0.55, 0.1, 0, 2.9, -D * 0.26, matteDark);
      addPart(g, 1.75, 1.05, 0.08, 0, 3.4, -D * 0.22, matteDark);
      // Simple chair
      const chair = new THREE.Group();
      addPart(chair, 1.35, 0.18, 1.3, 0, 1.48, 0, fabricMain);
      addPart(chair, 1.25, 1.35, 0.16, 0, 2.25, 0.56, fabricMain);
      addPart(chair, 0.16, 1.4, 0.16, 0, 0.72, 0, metalChrome);
      addPart(chair, 1.15, 0.1, 0.16, 0, 0.1, 0, metalChrome);
      addPart(chair, 0.16, 0.1, 1.15, 0, 0.1, 0, metalChrome);
      chair.position.set(-W * 0.12, 0, D / 2 + 0.6);
      g.add(chair);
      break;
    }

    case 'door': {
      const H = 7.0;
      // Outer timber frame
      addPart(g, W, H, D + 0.15, 0, H / 2, 0, woodDark);
      // Recessed door leaf
      addPart(g, W - 0.28, H - 0.18, D * 0.55, 0, (H - 0.18) / 2, 0.04, fabricMain);
      // Brass handle
      addPart(g, 0.42, 0.08, 0.18, W / 2 - 0.52, 3.1, D * 0.42, metalGold, false);
      break;
    }

    case 'window': {
      const sillY = 2.8;
      const winH = 4.2;
      // Outer window frame
      addPart(g, W, 0.18, D + 0.18, 0, sillY, 0, stoneTop);
      addPart(g, W, 0.16, D + 0.12, 0, sillY + winH, 0, matteDark);
      addPart(g, 0.14, winH, D + 0.12, -W / 2 + 0.07, sillY + winH / 2, 0, matteDark);
      addPart(g, 0.14, winH, D + 0.12, W / 2 - 0.07, sillY + winH / 2, 0, matteDark);
      // Center mullion
      addPart(g, 0.1, winH, D + 0.08, 0, sillY + winH / 2, 0, matteDark, false);
      // Glass pane
      addPart(g, W - 0.28, winH - 0.2, 0.06, 0, sillY + winH / 2, 0, glassMat, false, false);
      break;
    }
  }

  // Selection highlight frame at ground level
  if (isSelected) {
    const ringGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 0.26, 0.08, D + 0.26));
    const ringMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const ring = new THREE.LineSegments(ringGeo, ringMat);
    ring.position.set(0, 0.06, 0);
    g.add(ring);
  }

  return g;
}

/**
 * Disposes every geometry, material, and texture inside an Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) std.map.dispose();
      m.dispose();
    }
  });
}
