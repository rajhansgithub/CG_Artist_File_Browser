// Colours of the 3D stage that follow the theme and the accent, and a hook that keeps a scene in step with them.
import { useEffect } from 'react';
import * as THREE from 'three';
import { accentHex3d, onAccentChange } from './accent';

const isLight = () => document.documentElement.getAttribute('data-theme') === 'light';

// background and the two grid colours of the current theme, as 0xRRGGBB
export function stageColors() {
  return isLight()
    ? { bg: 0xefeee9, grid1: 0xb9b6ac, grid2: 0xdcdad2 }
    : { bg: 0x101112, grid1: 0x3a3f3d, grid2: 0x202322 };
}

// Recolours what depends on the theme or the accent: background, grid, wire overlays and the selection outline.
// Call after a change; the scene is drawn again by the caller (needsRender).
export function applyStageColors(scene, extra) {
  if (!scene) return;
  const c = stageColors();
  const acc = accentHex3d();
  if (scene.background?.setHex) scene.background.setHex(c.bg);
  const grids = [];
  scene.traverse((o) => {
    if (o.isGridHelper) grids.push(o);
    else if (o.userData?.isWireframeOverlay && o.material?.color) o.material.color.setHex(acc);
    else if (o.userData?.wireMat?.color) o.userData.wireMat.color.setHex(acc);
    else if (o.isBoxHelper && o.material?.color) o.material.color.setHex(acc);
  });
  // a grid keeps its colours in vertex colours (4 vertices per line pair, the centre line is the first colour)
  const c1 = new THREE.Color(c.grid1);
  const c2 = new THREE.Color(c.grid2);
  for (const g of grids) {
    const attr = g.geometry.getAttribute('color');
    if (!attr) continue;
    const lines = attr.count / 4;
    const mid = (lines - 1) / 2;
    for (let i = 0; i < lines; i++) {
      const col = i === mid ? c1 : c2;
      for (let v = 0; v < 4; v++) attr.setXYZ(i * 4 + v, col.r, col.g, col.b);
    }
    attr.needsUpdate = true;
  }
  extra?.(c, acc);
}

// Keep a scene in step with accent and theme changes. sceneRef.current may be null while loading.
export function useStageSync(sceneRef, needsRenderRef, extra) {
  useEffect(() => {
    const run = () => {
      applyStageColors(sceneRef.current, extra);
      if (needsRenderRef) needsRenderRef.current = true;
    };
    const stop = onAccentChange(run);
    window.addEventListener('cg-theme-change', run);
    return () => {
      stop();
      window.removeEventListener('cg-theme-change', run);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
