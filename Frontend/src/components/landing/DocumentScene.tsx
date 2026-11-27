'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';

export type HeroMotion = { progress: number; invalidate?: () => void };

function makeDocumentTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#C0C0C0'; c.fillRect(0, 0, 768, 1024);
  c.strokeStyle = '#777777'; c.lineWidth = 2; c.strokeRect(36, 36, 696, 952);
  c.fillStyle = '#2A2A2A'; c.font = '600 20px sans-serif'; c.fillText('DOCUMIND / KNOWLEDGE CORE', 64, 82);
  c.fillStyle = '#555555'; c.font = '16px sans-serif'; c.fillText('CONCEPT STUDY     /     SECTION A—A', 64, 118);
  c.strokeStyle = '#626262'; c.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    c.beginPath(); c.ellipse(384, 415, 65 + i * 27, 65 + i * 27, 0, 0, Math.PI * 2); c.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    c.beginPath(); c.arc(384 + Math.cos(a) * 133, 415 + Math.sin(a) * 133, 10, 0, Math.PI * 2); c.stroke();
  }
  c.setLineDash([8, 6]);
  c.beginPath(); c.moveTo(115, 415); c.lineTo(650, 415); c.moveTo(384, 180); c.lineTo(384, 650); c.stroke();
  c.setLineDash([]);
  c.strokeRect(174, 208, 420, 414);
  c.strokeStyle = '#E10600'; c.lineWidth = 3; c.strokeRect(150, 682, 470, 78);
  c.fillStyle = '#2A2A2A'; c.font = '18px sans-serif'; c.fillText('SOURCE / CONTEXT / EVIDENCE', 174, 730);
  c.strokeStyle = '#555555'; c.lineWidth = 2;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(64, 812 + i * 22); c.lineTo(i % 2 ? 480 : 704, 812 + i * 22); c.stroke(); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function DocumentStack({ motion, onReady, onError }: { motion: RefObject<HeroMotion>; onReady: () => void; onError: () => void }) {
  const group = useRef<THREE.Group>(null);
  const layers = useRef<(THREE.Group | null)[]>([]);
  const progress = useRef(0);
  const announced = useRef(false);
  const { invalidate, camera, size, gl } = useThree();
  useEffect(() => {
    const controller = motion.current;
    // Explicit mutable bridge between GSAP and R3F; no React render state is changed.
    // oxlint-disable-next-line react/immutability
    controller.invalidate = invalidate;
    return () => { if (controller.invalidate === invalidate) delete controller.invalidate; };
  }, [motion, invalidate]);
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', onError);
    return () => canvas.removeEventListener('webglcontextlost', onError);
  }, [gl, onError]);
  useEffect(() => {
    const orthographic = camera as THREE.OrthographicCamera;
    // R3F owns this mutable Three.js camera; updating its projection is imperative.
    // oxlint-disable-next-line react/immutability
    orthographic.zoom = Math.min(size.width, size.height) / 7.3;
    orthographic.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  const texture = useMemo(() => makeDocumentTexture(), []);
  const edges = useMemo(() => {
    const box = new THREE.BoxGeometry(3.25, .09, 4.25);
    const geometry = new THREE.EdgesGeometry(box);
    box.dispose();
    return geometry;
  }, []);
  useEffect(() => () => { texture.dispose(); edges.dispose(); }, [texture, edges]);
  useFrame((_, delta) => {
    if (!group.current) return;
    if (!announced.current) { announced.current = true; onReady(); }
    progress.current = THREE.MathUtils.damp(progress.current, motion.current.progress, 8, Math.min(delta, .05));
    const p = progress.current;
    group.current.rotation.y = -.35 + p * .32;
    group.current.rotation.z = -.12 + p * .06;
    layers.current.forEach((layer, i) => { if (layer) layer.position.y = (i - 2.5) * (.22 + p * .24); });
    camera.position.set(5 - p * .6, 6.5 + p * .5, 8);
    camera.lookAt(0, 0, 0);
    if (Math.abs(p - motion.current.progress) > .0001) invalidate();
  });
  return <group ref={group} rotation={[.12, -.35, -.15]}>
    {[0, 1, 2, 3, 4, 5].map(i => <group key={i} ref={node => { layers.current[i] = node; }} position={[0, (i - 2.5) * .22, 0]}>
      <mesh>
        <boxGeometry args={[3.25, .09, 4.25]} />
        <meshStandardMaterial color={i === 2 ? '#E10600' : '#C0C0C0'} metalness={.55} roughness={.28} emissive={i === 2 ? '#E10600' : '#000000'} emissiveIntensity={.35} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={i === 2 ? '#E10600' : '#C0C0C0'} transparent opacity={.5} />
      </lineSegments>
      {i === 5 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .046, 0]}>
        <planeGeometry args={[3.25, 4.25]} /><meshStandardMaterial map={texture} metalness={.4} roughness={.32} />
      </mesh>}
      {i === 2 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .046, 0]}><planeGeometry args={[3.2, 4.2]} /><meshBasicMaterial color="#E10600" /></mesh>}
    </group>)}
    {[-1.55, 1.55].flatMap(x => [-2, 2].map(z => <mesh key={`${x}-${z}`} position={[x, -.1, z]}><boxGeometry args={[.008, 1.8, .008]} /><meshBasicMaterial color="#777777" transparent opacity={.35} /></mesh>))}
  </group>;
}

export default function DocumentScene({ active, motion, onReady, onError }: { active: boolean; motion: RefObject<HeroMotion>; onReady: () => void; onError: () => void }) {
  return <Canvas orthographic camera={{ position: [5, 6.5, 8], zoom: 65 }} dpr={[1, 1.5]} frameloop={active ? 'demand' : 'never'} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} aria-hidden="true">
    <ambientLight intensity={1.4} /><directionalLight position={[3, 6, 2]} intensity={3} /><directionalLight position={[-4, 2, -3]} intensity={2} /><pointLight position={[0, -.5, 2]} intensity={3} color="#E10600" />
    <DocumentStack motion={motion} onReady={onReady} onError={onError} />
  </Canvas>;
}
