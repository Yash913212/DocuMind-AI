'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { drawAtlasPlate } from './atlasPlate';
import type { LeafId, AtlasLeaf } from './atlasWalkthrough';
import { coverAngle, ramp, type CinemaMotion } from './timeline';
import { pageCascade } from './bookScrollMotion';

const SILVER = '#C0C0C0', CHARCOAL = '#2A2A2A', RED = '#E10600';
const worldOffset = (t: number) => -36 * ramp(t, 14.2, 16);
const bookPresence = (t: number) => ramp(t, .35, 1.8) * (1 - ramp(t, 10.8, 12.3)) + ramp(t, 16, 17.7);
const pageSegments = 28;
const pageCurve = Array.from({ length: pageSegments + 1 }, (_, i) => {
  const u = i / pageSegments;
  return { u, arc: Math.sin(u * Math.PI), slope: Math.PI * Math.cos(u * Math.PI) };
});

// Preserve each material's authored opacity while fading entire scene layers.
function fadeGroup(group: THREE.Group, opacity: number) {
  if (group.userData.fade === opacity) return;
  group.userData.fade = opacity;
  group.visible = opacity > .001;
  group.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (!material) return;
    for (const item of Array.isArray(material) ? material : [material]) {
      item.userData.baseOpacity ??= item.opacity;
      item.userData.baseDepthWrite ??= item.depthWrite;
      item.userData.baseTransparent ??= item.transparent;
      const transparent = item.userData.baseTransparent || opacity < .999;
      if (item.transparent !== transparent) {
        item.transparent = transparent;
        item.needsUpdate = true;
      }
      item.opacity = item.userData.baseOpacity * opacity;
      item.depthWrite = opacity > .99 && item.userData.baseDepthWrite;
    }
  });
}
type Props = { settled: boolean; step: LeafId; still: boolean; leaf: AtlasLeaf; motion: RefObject<CinemaMotion>; images: HTMLImageElement[]; onReady: () => void; onError: () => void; active: boolean; compact: boolean };

function TurningPage({ index, texture, plate, motion }: { plate?: THREE.Texture; index: number; texture: THREE.Texture; motion: RefObject<CinemaMotion> }) {
  const pivot = useRef<THREE.Group>(null);
  const back = useRef<THREE.MeshStandardMaterial>(null);
  const previousTurn = useRef(-1);
  const geometry = useMemo(() => new THREE.PlaneGeometry(2.78, 3.82, pageSegments, 1).translate(1.39, 0, 0), []);
  const reverse = useMemo(() => { const map = texture.clone(); map.repeat.x = -1; map.offset.x = 1; map.needsUpdate = true; return map; }, [texture]);
  useEffect(() => () => { geometry.dispose(); reverse.dispose(); }, [geometry, reverse]);
  useFrame(() => {
    if (!pivot.current) return;
    const t = motion.current.time;
    if (back.current) back.current.map = plate && motion.current.scroll > .45 ? plate : reverse;
    const opening = coverAngle(motion.current);
    const stagger = t >= 16 ? ramp(opening, .06 + index * .08, .89 + index * .03) : 1;
    const ripple = pageCascade(motion.current.turnProgress ?? 0, index, motion.current.turnStrength ?? 0);
    const baseTurn = ramp(t, 5.2 + index * .65, 7.6 + index * .65) * stagger * (1 - motion.current.fan * (.10 + index * .14));
    const turn = Math.max(0, baseTurn - ripple * .48);
    pivot.current.rotation.y = -turn * Math.PI * .985;
    pivot.current.rotation.z = Math.sin(index + (motion.current.turnProgress ?? 0) * Math.PI * 2) * ripple * .055;
    pivot.current.position.z = .24 + index * .009 + ripple * .14;
    if (turn === previousTurn.current) return;
    previousTurn.current = turn;
    const { position, normal } = geometry.attributes;
    const bend = Math.sin(turn * Math.PI) * .6;
    const curl = Math.sin(turn * Math.PI * 2) * .12;
    // Both edges of the sheet share the same curve and analytic normal.
    for (let i = 0; i < pageCurve.length; i++) {
      const { u, arc, slope } = pageCurve[i];
      const z = arc * bend + u * u * curl;
      const dx = -(slope * bend + 2 * u * curl) / 2.78;
      const nz = 1 / Math.sqrt(1 + dx * dx);
      position.setZ(i, z);
      position.setZ(i + pageCurve.length, z);
      normal.setXYZ(i, dx * nz, 0, nz);
      normal.setXYZ(i + pageCurve.length, dx * nz, 0, nz);
    }
    // R3F owns this mutable GPU buffer; frame updates do not mutate React state.
    // oxlint-disable-next-line react/immutability
    position.needsUpdate = true;
    // oxlint-disable-next-line react/immutability
    normal.needsUpdate = true;
  });
  return <group ref={pivot} position={[-1.39, 0, .24 + index * .009]}>
    <mesh geometry={geometry}><meshStandardMaterial map={texture} side={THREE.FrontSide} roughness={.78} metalness={.04} /></mesh>
    <mesh geometry={geometry}><meshStandardMaterial ref={back} map={reverse} side={THREE.BackSide} roughness={.78} metalness={.04} /></mesh>
  </group>;
}

function PageEdges() {
  const stack = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!stack.current) return;
    const matrix = new THREE.Matrix4();
    const silver = new THREE.Color(SILVER), shadow = new THREE.Color('#a2a2a2');
    for (let i = 0; i < 28; i++) {
      stack.current.setMatrixAt(i, matrix.makeTranslation(0, 0, -.16 + i * .012));
      stack.current.setColorAt(i, i % 3 ? shadow : silver);
    }
    stack.current.instanceMatrix.needsUpdate = true;
    if (stack.current.instanceColor) stack.current.instanceColor.needsUpdate = true;
  }, []);
  return <instancedMesh ref={stack} args={[undefined, undefined, 28]}><boxGeometry args={[2.85, 3.92, .003]} /><meshStandardMaterial roughness={.9} /></instancedMesh>;
}

function RagBook({ step, motion, cover, indexPage, page, readingPage, plate, still }: { step: LeafId; plate: THREE.Texture; still: boolean; readingPage: THREE.Texture | null; motion: RefObject<CinemaMotion>; cover: THREE.Texture; indexPage: THREE.Texture; page: THREE.Texture }) {
  const note = useRef<THREE.Group>(null);
  const lastPage = useRef<THREE.Texture | null>(null);
  const lastStep = useRef(step);
  const clickTurnStarted = useRef(-Infinity);
  const spine = useRef<THREE.MeshBasicMaterial>(null);
  const book = useRef<THREE.Group>(null), hinge = useRef<THREE.Group>(null);
  useFrame(state => {
    if (!book.current || !hinge.current) return;
    const { time: t, flight, bank, drift, scroll } = motion.current;
    const emerge = ramp(t, .3, 3.4), open = coverAngle(motion.current), finish = ramp(t, 17, 20);
    fadeGroup(book.current, bookPresence(t));
    if (note.current) {
      const reading = open > .45;
      if (readingPage !== lastPage.current) {
        clickTurnStarted.current = reading && lastPage.current && lastStep.current === step && !still ? performance.now() : -Infinity;
        lastStep.current = step;
        lastPage.current = readingPage;
      }
      const clickLift = 1 - ramp(performance.now() - clickTurnStarted.current, 0, 480);
      const lift = still ? 0 : Math.max(clickLift, motion.current.leafLift);
      note.current.visible = reading;
      note.current.rotation.y = -lift * Math.PI * .49;
      if (clickLift > 0 && reading && !still) state.invalidate();
    }
    const { reveal, insight } = motion.current;
    if (spine.current) spine.current.opacity = .85 * scroll * (1 - motion.current.close);
    const zoom = finish * (.45 + scroll * .17) - flight * .22;
    book.current.scale.setScalar(.78 + emerge * .22 + zoom - reveal * .27 + (motion.current.zoom ?? 0));
    book.current.position.set(open * 1.44 * book.current.scale.x, .72 - finish * .16 + drift * .08 - reveal * 1.0, worldOffset(t));
    book.current.rotation.set(
      -.16 + open * .09 + flight * .30 - insight * .29 + (motion.current.pitch ?? 0),
      -.5 + emerge * .18 + open * .23 + bank * .58 + drift * .09 + (motion.current.yaw ?? 0),
      -.10 + open * .08 - bank * .20 + drift * .035 + (motion.current.roll ?? 0),
    );
    hinge.current.rotation.y = -open * Math.PI * 1.02;
    hinge.current.position.z = .32 - open * .17;
  });
  return <group ref={book}>
    <mesh position={[0, 0, -.23]}><boxGeometry args={[3.06, 4.15, .13]} /><meshStandardMaterial color={CHARCOAL} metalness={.45} roughness={.38} /></mesh>
    <mesh position={[0, 0, 0]}><boxGeometry args={[2.83, 3.9, .35]} /><meshStandardMaterial color={SILVER} roughness={.85} /></mesh>
    {/* The page block has real thickness and fine individual fore-edge leaves. */}
    <PageEdges />
    <mesh position={[-1.565, 0, .24]}><boxGeometry args={[.025, 3.76, .045]} /><meshBasicMaterial ref={spine} color={RED} transparent opacity={0} depthWrite={false} /></mesh>
    <mesh position={[-1.49, 0, -.02]}><boxGeometry args={[.16, 4.15, .55]} /><meshStandardMaterial color={CHARCOAL} metalness={.5} roughness={.35} /></mesh>
    {[-1.7, 1.7].map(y => <mesh key={y} position={[-1.58, y, -.02]}><boxGeometry args={[.015, .04, .53]} /><meshStandardMaterial color={SILVER} metalness={.7} roughness={.25} /></mesh>)}
    <mesh position={[0, 0, .185]}><planeGeometry args={[2.78, 3.82]} /><meshStandardMaterial map={page} roughness={.8} /></mesh>
    {readingPage && <group ref={note} position={[-1.39, 0, .195]}><mesh position={[1.39, 0, 0]}><planeGeometry args={[2.78, 3.82]} /><meshStandardMaterial map={readingPage} side={THREE.DoubleSide} roughness={.82} /></mesh></group>}
    {[0, 1, 2, 3].map(i => <TurningPage key={i} index={i} plate={i === 3 ? plate : undefined} texture={i % 2 ? indexPage : page} motion={motion} />)}
    <group ref={hinge} position={[-1.48, 0, .32]}>
      <mesh position={[1.48, 0, 0]}><boxGeometry args={[3.02, 4.15, .12]} /><meshStandardMaterial color={CHARCOAL} metalness={.45} roughness={.38} /></mesh>
      <mesh position={[1.48, 0, .061]}><planeGeometry args={[2.98, 4.11]} /><meshStandardMaterial map={cover} metalness={.22} roughness={.48} /></mesh>
      <mesh position={[1.48, 0, -.061]} rotation={[0, Math.PI, 0]}><planeGeometry args={[2.9, 4.03]} /><meshStandardMaterial color={SILVER} roughness={.75} /></mesh>
    </group>
  </group>;
}

function BookPlatform({ motion }: { motion: RefObject<CinemaMotion> }) {
  const platform = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!platform.current) return;
    const t = motion.current.time;
    fadeGroup(platform.current, bookPresence(t) * .45 * (1 - motion.current.scroll));
    platform.current.position.z = worldOffset(t);
    platform.current.scale.setScalar(.8 + ramp(t, 1, 5) * .2);
  });
  return <group ref={platform} position={[0, -2.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    {[-2, -1, 0, 1, 2].map(i => <group key={i}>
      <mesh position={[i * 1.4, 0, 0]}><planeGeometry args={[.008, 5]} /><meshBasicMaterial color={SILVER} transparent opacity={.18} depthWrite={false} /></mesh>
      <mesh position={[0, i, 0]}><planeGeometry args={[7, .008]} /><meshBasicMaterial color={SILVER} transparent opacity={.18} depthWrite={false} /></mesh>
    </group>)}
    <mesh position={[0, -2.5, .01]}><planeGeometry args={[7, .014]} /><meshBasicMaterial color={RED} transparent opacity={.45} depthWrite={false} /></mesh>
  </group>;
}

function Particles({ motion, compact }: { motion: RefObject<CinemaMotion>; compact: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const count = compact ? 420 : 1600;
    const start = new Float32Array(count * 3), end = new Float32Array(count * 3);
    let seed = 91;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < count; i++) {
      start[i * 3] = (random() - .5) * 24; start[i * 3 + 1] = (random() - .5) * 16; start[i * 3 + 2] = (random() - .5) * 22;
      end[i * 3] = (random() - .5) * 3.1; end[i * 3 + 1] = (random() - .5) * 4.2; end[i * 3 + 2] = (random() - .5) * .6;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(start, 3));
    geometry.morphAttributes.position = [new THREE.BufferAttribute(end, 3)];
    return geometry;
  }, [compact]);
  useLayoutEffect(() => { ref.current?.updateMorphTargets(); }, [geometry]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (!ref.current) return;
    const t = motion.current.time, form = ramp(t, .2, 3.4), release = ramp(t, 4, 8);
    ref.current.visible = t < 16;
    if (!ref.current.visible) return;
    // Both particle poses stay on the GPU. Only the blend factor changes.
    if (ref.current.morphTargetInfluences) ref.current.morphTargetInfluences[0] = form * (1 - release * .92);
    ref.current.position.z = worldOffset(t);
    (ref.current.material as THREE.PointsMaterial).opacity = (.35 - ramp(t, 3.3, 6) * .23) * (1 - ramp(t, 10, 13) * .75);
  });
  return <points ref={ref} geometry={geometry} frustumCulled={false}><pointsMaterial color={SILVER} size={.021} transparent opacity={.5} depthWrite={false} /></points>;
}

function Knowledge({ motion, page, indexPage }: { motion: RefObject<CinemaMotion>; page: THREE.Texture; indexPage: THREE.Texture }) {
  const group = useRef<THREE.Group>(null), diagrams = useRef<THREE.Group>(null);
  const geometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = 1.9 - i * 1.3;
        points.push(new THREE.Vector3(side * .6, y * .5, .1), new THREE.Vector3(side * 3.1, y, -.3), new THREE.Vector3(side * 3.1, y, -.3), new THREE.Vector3(side * 4.2, y, -.3));
      }
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (!group.current || !diagrams.current) return;
    const t = motion.current.time, lift = ramp(t, 6.6, 9.6);
    const presence = lift * (1 - ramp(t, 10.6, 12));
    fadeGroup(group.current, presence * (1 - motion.current.scroll));
    group.current.position.z = worldOffset(t);
    geometry.setDrawRange(0, Math.floor(lift * geometry.attributes.position.count / 2) * 2);
    diagrams.current.children.forEach((panel, i) => {
      const rise = ramp(t, 6.6 + i * .32, 9.2 + i * .32);
      const side = i % 2 ? 1 : -1;
      panel.position.set(side * (1.2 + rise * 2.3), .4 + (i < 2 ? .9 : -.65) * rise, -.5 + rise * .9);
      panel.rotation.set(.06, side * -.22, side * (.04 + rise * .08));
      panel.scale.setScalar(.5 + rise * .5);
    });
  });
  return <group ref={group}>
    <lineSegments geometry={geometry}><lineBasicMaterial color={SILVER} transparent opacity={.3} /></lineSegments>
    {[-1, 1].flatMap(side => [0, 1, 2].map(i => <mesh key={`${side}-${i}`} position={[side * 4.2, 1.9 - i * 1.3, -.3]}><boxGeometry args={[.055, .055, .018]} /><meshBasicMaterial color={i === 1 ? RED : SILVER} /></mesh>))}
    <group ref={diagrams}>
      {[0, 1, 2, 3].map(i => <mesh key={i}><planeGeometry args={[1.1, 1.5]} /><meshBasicMaterial map={i % 2 ? page : indexPage} transparent opacity={i < 2 ? .55 : .25} side={THREE.DoubleSide} depthWrite={false} /></mesh>)}
    </group>
  </group>;
}

function Tunnel({ motion, page, indexPage }: { motion: RefObject<CinemaMotion>; page: THREE.Texture; indexPage: THREE.Texture }) {
  const group = useRef<THREE.Group>(null);
  const geometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    for (let layer = 0; layer < 13; layer++) {
      const z = -3 - layer * 3, w = 3.2, h = 2.15;
      const corners = [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]];
      for (let i = 0; i < 4; i++) points.push(new THREE.Vector3(...corners[i] as [number, number], z), new THREE.Vector3(...corners[i + 1] as [number, number], z));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (!group.current) return;
    const t = motion.current.time;
    fadeGroup(group.current, ramp(t, 9.7, 11.6) * (1 - ramp(t, 15.4, 17.1)));
    group.current.rotation.z = Math.sin(ramp(t, 10.5, 16) * Math.PI) * .075;
  });
  return <group ref={group}>
    <lineSegments geometry={geometry}><lineBasicMaterial color={SILVER} transparent opacity={.25} /></lineSegments>
    {[-1, 1].map(side => <mesh key={side} position={[side * 3.2, -2.15, -20]}><boxGeometry args={[.012, .012, 36]} /><meshBasicMaterial color={RED} transparent opacity={.65} /></mesh>)}
    {Array.from({ length: 10 }, (_, i) => <group key={i} position={[(i % 2 ? -1 : 1) * 2.5, .35 + Math.sin(i) * .35, -4 - i * 3.5]} rotation={[0, i % 2 ? .25 : -.25, 0]}>
      <mesh><planeGeometry args={[1.4, 1.95]} /><meshBasicMaterial map={i % 2 ? indexPage : page} transparent opacity={.4} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <mesh position={[0, -1.1, 0]}><planeGeometry args={[1.4, .012]} /><meshBasicMaterial color={i % 3 ? SILVER : RED} transparent opacity={.65} /></mesh>
    </group>)}
  </group>;
}

function World({ settled, step, still, leaf, motion, images, onReady, onError, compact }: Props) {
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  const ready = useRef(false);
  const rim = useRef<THREE.DirectionalLight>(null);
  const [cover, indexPage, page] = useMemo(() => images.map(image => { const texture = new THREE.Texture(image); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = compact ? 2 : 4; texture.needsUpdate = true; return texture; }), [images, compact]);
  const plate = useMemo(() => {
    const texture = new THREE.CanvasTexture(drawAtlasPlate(leaf, step));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.repeat.x = -1; texture.offset.x = 1;
    return texture;
  }, [leaf, step]);
  useEffect(() => () => plate.dispose(), [plate]);
  const readingPage = useMemo(() => {
    const paper = document.createElement('canvas');
    paper.width = 640; paper.height = 880;
    const ink = paper.getContext('2d');
    if (!ink) return null;
    ink.fillStyle = '#ddd9d3'; ink.fillRect(0, 0, 640, 880);
    ink.fillStyle = '#2a2a2a'; ink.font = '20px monospace';
    ink.fillText('DOCUMIND   /   FIELD NOTES', 48, 72);
    ink.fillRect(48, 99, 544, 2);
    ink.fillStyle = '#e10600'; ink.fillRect(48, 153, 48, 8);
    ink.fillStyle = '#2a2a2a';
    const write = (text: string, top: number, leading: number) => {
      let line = '';
      for (const word of text.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (line && ink.measureText(next).width > 532) {
          ink.fillText(line, 48, top); top += leading; line = word;
        } else line = next;
      }
      ink.fillText(line, 48, top);
      return top;
    };
    ink.font = 'bold 58px Georgia';
    const end = write(leaf.title, 247, 66);
    ink.font = '32px Georgia';
    const firstSentence = leaf.note.split(/(?<=[.!?])\s/)[0];
    write(firstSentence.length > 122 ? firstSentence.slice(0, 119).replace(/\s+\S*$/, '') + '…' : firstSentence, end + 72, 38);
    ink.fillRect(48, 789, 544, 2); ink.font = '17px monospace';
    ink.fillText(leaf.chapter.toUpperCase(), 48, 830);
    const texture = new THREE.CanvasTexture(paper);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [leaf.title, leaf.chapter, leaf.note]);
  useEffect(() => () => readingPage?.dispose(), [readingPage]);
  useEffect(() => () => { cover.dispose(); indexPage.dispose(); page.dispose(); }, [cover, indexPage, page]);
  useEffect(() => {
    const state = motion.current;
    // Mutable bridge between the GSAP clock and R3F demand rendering.
    // oxlint-disable-next-line react/immutability
    state.invalidate = invalidate;
    const lose = (event: Event) => { event.preventDefault(); onError(); };
    gl.domElement.addEventListener('webglcontextlost', lose);
    return () => { delete state.invalidate; gl.domElement.removeEventListener('webglcontextlost', lose); };
  }, [motion, invalidate, gl, onError]);
  useFrame(({ camera, size }) => {
    const t = motion.current.time, approach = ramp(t, 0, 5), dive = ramp(t, 10.5, 16);
    // Let the canvas ResizeObserver own sizing; avoid layout reads during rendering.
    const { width, height } = size;
    const aspect = motion.current.dockAspect ?? width / Math.max(1, height);
    // Correct the perspective for the displayed rectangle during the CSS handoff.
    if (camera instanceof THREE.PerspectiveCamera && camera.aspect !== aspect && aspect > 0) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const fit = Math.max(13.5, 4.8 / (Math.tan(THREE.MathUtils.degToRad(19)) * aspect));
    if (rim.current) {
      const sweep = Math.sin(ramp(t, 17.4, 19.9) * Math.PI);
      rim.current.intensity = 2.5 + sweep * 2 + motion.current.insight * .65;
      rim.current.position.x = 4 - 7 * sweep;
    }
    camera.position.set(Math.sin(dive * Math.PI) * .25 + motion.current.bank * .4 + (motion.current.yaw ?? 0) * .18, .5 + motion.current.insight * 1.35, fit + (1 - approach) * 2 - dive * 36);
    // Lift the opening shot above its captions, then return to the dock camera.
    const captionLift = (1 - ramp(t, 16, 18)) * (aspect < 1 ? 1.65 : 1.05);
    camera.lookAt(0, .5 - captionLift, camera.position.z - 15);
    if (!ready.current) { ready.current = true; onReady(); }
  });
  return <>
    <ambientLight intensity={1.35} />
    <directionalLight position={[3, 6, 8]} intensity={3.5} color="#ffffff" />
    <directionalLight position={[-5, 2, 2]} intensity={1.4} color={SILVER} />
    <pointLight position={[2, -1, 3]} intensity={6} color={RED} distance={10} />
    <directionalLight ref={rim} position={[4, 6, -33]} intensity={3} color={SILVER} />
    <RagBook step={step} plate={plate} still={still} readingPage={readingPage} motion={motion} cover={cover} indexPage={indexPage} page={page} />
    <BookPlatform motion={motion} />
    {!settled && <>
      <Particles motion={motion} compact={compact} />
      <Knowledge motion={motion} page={page} indexPage={indexPage} />
      <Tunnel motion={motion} page={page} indexPage={indexPage} />
    </>}
  </>;
}

export default function BookScene(props: Props) {
  // Reserve high pixel density for the smaller reading surface.
  const maxDpr = props.compact ? 1 : props.settled ? 1.5 : 1;
  return <Canvas resize={{ scroll: false, debounce: 0 }} frameloop="demand" dpr={[1, maxDpr]} camera={{ position: [0, .4, 12], fov: 38, near: .05, far: 90 }} gl={{ antialias: !props.compact, alpha: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.setClearColor(0x000000, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; }}><World {...props} /></Canvas>;
}
