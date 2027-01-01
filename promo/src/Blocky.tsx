import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace, type PerspectiveCamera } from "three";

type V3 = [number, number, number];

export const Camera = ({ at, look, fov = 45 }: { at: V3; look: V3; fov?: number }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useLayoutEffect(() => {
    camera.fov = fov;
    camera.position.set(...at);
    camera.lookAt(...look);
    camera.updateProjectionMatrix();
  });
  return null;
};

export const Box = ({ at = [0, 0, 0], size, color, glow = 0, opacity = 1, turn = [0, 0, 0] }: { at?: V3; size: V3; color: string; glow?: number; opacity?: number; turn?: V3 }) => (
  <mesh position={at} rotation={turn} castShadow={opacity === 1} receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} transparent={opacity < 1} opacity={opacity} roughness={0.85} />
  </mesh>
);

/** Words on a flat surface, such as a hoodie or a scoreboard. */
export const Label = ({ lines, at, width, height, color = "#fff", turn = [0, 0, 0], glow = 0 }: { lines: string[]; at: V3; width: number; height: number; color?: string; turn?: V3; glow?: number }) => {
  const key = lines.join("\n");
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = Math.round((512 * height) / width);
    const c = canvas.getContext("2d")!;
    const rows = key.split("\n");
    const size = Math.min((canvas.height / rows.length) * 0.85, (512 / Math.max(...rows.map((r) => r.length))) * 1.45);
    c.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#fff";
    rows.forEach((row, i) => c.fillText(row, 256, (canvas.height * (i + 0.5)) / rows.length, 500));
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [key, width, height]);
  return (
    <mesh position={at} rotation={turn}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={map} color={color} emissive={color} emissiveMap={map} emissiveIntensity={glow} transparent />
    </mesh>
  );
};

/** Angles in radians. x swings forward and back, z sideways; `elbow` and `knee` bend the lower half. */
export type Limb = { x?: number; z?: number; bendX?: number; bendZ?: number };
export type Pose = { left?: Limb; right?: Limb; squat?: number; legL?: Limb; legR?: Limb; lift?: number; nod?: number; turn?: number; lean?: number };
export type Look = { shirt: string; trousers: string; skin: string; band?: string; words?: string[]; hat?: string };

const LimbMesh = ({ at, limb = {}, top, bottom, end, width }: { at: V3; limb?: Limb; top: string; bottom: string; end: string; width: number }) => (
  <group position={at} rotation={[limb.x ?? 0, 0, limb.z ?? 0]}>
    <Box at={[0, -0.5, 0]} size={[width, 1.02, width]} color={top} />
    <group position={[0, -1, 0]} rotation={[limb.bendX ?? 0, 0, limb.bendZ ?? 0]}>
      <Box at={[0, -0.35, 0]} size={[width * 0.98, 0.72, width * 0.98]} color={bottom} />
      <Box at={[0, -0.86, 0]} size={[width * 0.98, 0.3, width * 0.98]} color={end} />
    </group>
  </group>
);

export const Person = ({ at, look, pose = {}, mouth = 0, sad = false, happy = false, opacity = 1 }: { at: V3; look: Look; pose?: Pose; mouth?: number; sad?: boolean; happy?: boolean; opacity?: number }) => {
  const { shirt, trousers, skin, band, words, hat } = look;
  // Knees go forward and the hips drop, so the feet stay where they are.
  const bend = (pose.squat ?? 0) * 1.25;
  const hips = 2 * Math.cos(bend);
  const leg: Limb = { x: -bend, bendX: 2 * bend };
  if (opacity < 1) {
    return (
      <group position={at}>
        <Box at={[-0.52, 1, 0]} size={[0.96, 2, 0.96]} color={shirt} opacity={opacity} glow={0.6} />
        <Box at={[0.52, 1, 0]} size={[0.96, 2, 0.96]} color={shirt} opacity={opacity} glow={0.6} />
        <Box at={[0, 3, 0]} size={[4, 2, 1]} color={shirt} opacity={opacity} glow={0.6} />
        <Box at={[0, 4.75, 0]} size={[1.45, 1.4, 1.35]} color={shirt} opacity={opacity} glow={0.6} />
      </group>
    );
  }
  return (
    <group position={[at[0], at[1] + (pose.lift ?? 0), at[2]]} rotation={[0, pose.turn ?? 0, 0]}>
      <LimbMesh at={[-0.52, hips, 0]} limb={pose.legL ?? leg} top={trousers} bottom={trousers} end="#f3f5f4" width={0.98} />
      <LimbMesh at={[0.52, hips, 0]} limb={pose.legR ?? leg} top={trousers} bottom={trousers} end="#f3f5f4" width={0.98} />
      <group position={[0, hips, 0]} rotation={[pose.lean ?? 0, 0, 0]}>
        <Box at={[0, 1, 0]} size={[2.05, 2.05, 1.05]} color={shirt} />
        {words && <Label lines={words} at={[0, 1.15, 0.535]} width={1.8} height={1.1} />}
        <LimbMesh at={[-1.52, 1.95, 0]} limb={pose.left} top={shirt} bottom={shirt} end={skin} width={0.92} />
        <LimbMesh at={[1.52, 1.95, 0]} limb={pose.right} top={shirt} bottom={shirt} end={skin} width={0.92} />
        <group position={[0, 2.05, 0]} rotation={[pose.nod ?? 0, 0, 0]}>
          <Box at={[0, 0.72, 0]} size={[1.45, 1.4, 1.35]} color={skin} />
          {[-0.32, 0.32].map((x) => (
            <group key={x} position={[x, 0.85, 0.68]}>
              <Box size={[0.17, 0.32, 0.04]} color="#101614" />
              <Box at={[0, 0.3, 0]} size={[0.36, 0.08, 0.04]} turn={[0, 0, (x < 0 ? 1 : -1) * (sad ? 0.35 : 0.06)]} color="#3a2a1e" />
            </group>
          ))}
          {happy
            ? <mesh position={[0, 0.48, 0.69]}><circleGeometry args={[0.36, 24, Math.PI, Math.PI]} /><meshStandardMaterial color="#5b1620" /></mesh>
            : <Box at={[0, 0.36, 0.68]} size={[0.56 - mouth * 0.12, 0.08 + mouth * 0.42, 0.05]} color="#5b1620" />}
          {band && <Box at={[0, 1.2, 0]} size={[1.52, 0.26, 1.42]} color={band} />}
          <Box at={[0, 1.44, -0.03]} size={[1.5, 0.24, 1.44]} color="#2a1c14" />
          {hat && <mesh position={[0, 2, 0]}><coneGeometry args={[0.55, 1.1, 16]} /><meshStandardMaterial color={hat} emissive={hat} emissiveIntensity={0.3} /></mesh>}
        </group>
      </group>
    </group>
  );
};

export const Barbell = ({ at }: { at: V3 }) => (
  <group position={at}>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.08, 0.08, 7, 12]} /><meshStandardMaterial color="#c4ccc9" metalness={0.6} roughness={0.3} /></mesh>
    {[-3.1, -2.8, 2.8, 3.1].map((x) => (
      <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[1, 1, 0.24, 24]} /><meshStandardMaterial color={Math.abs(x) > 3 ? "#0b6b4f" : "#4fc79b"} /></mesh>
    ))}
  </group>
);

export const Ball = ({ at }: { at: V3 }) => (
  <group position={at}>
    <mesh castShadow><sphereGeometry args={[0.62, 24, 18]} /><meshStandardMaterial color="#d9702a" roughness={0.7} /></mesh>
    {[[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]].map((r, i) => (
      <mesh key={i} rotation={r as V3}><torusGeometry args={[0.625, 0.02, 6, 32]} /><meshStandardMaterial color="#2a1408" /></mesh>
    ))}
  </group>
);

export const House = ({ at, color, lit = true, turn = 0 }: { at: V3; color: string; lit?: boolean; turn?: number }) => (
  <group position={at} rotation={[0, turn, 0]}>
    <Box at={[0, 2.5, 0]} size={[7, 5, 6]} color={color} />
    <mesh position={[0, 6.3, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[5.6, 2.8, 4]} /><meshStandardMaterial color="#3a3230" /></mesh>
    <Box at={[0, 1.4, 3.02]} size={[1.3, 2.7, 0.1]} color="#4a2f22" />
    {[-2.2, 2.2].map((x) => <Box key={x} at={[x, 2.9, 3.02]} size={[1.5, 1.5, 0.1]} color={lit ? "#ffd98a" : "#26323a"} glow={lit ? 0.9 : 0} />)}
  </group>
);

/** The street court: ground, lines, hoop, fence of houses, moon and stars. */
export const Court = ({ day = 0, sun = true }: { day?: number; sun?: boolean }) => (
  <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[160, 160]} /><meshStandardMaterial color="#35503f" /></mesh>
    <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[30, 30]} /><meshStandardMaterial color="#6d7a80" /></mesh>
    <mesh position={[0, 0.04, -5]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[4.4, 4.65, 48]} /><meshStandardMaterial color="#f3f5f4" /></mesh>
    {[-14.5, 14.5].map((x) => <Box key={x} at={[x, 0.04, 0]} size={[0.25, 0.04, 29]} color="#f3f5f4" />)}
    <Box at={[0, 4.5, -12]} size={[0.5, 9, 0.5]} color="#59656b" />
    <Box at={[0, 9, -11.4]} size={[5, 3.4, 0.25]} color="#eef1f0" />
    <Box at={[0, 8.6, -11.24]} size={[1.7, 1.3, 0.05]} color="#d9702a" />
    <mesh position={[0, 7.9, -10.3]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.95, 0.09, 8, 28]} /><meshStandardMaterial color="#d9702a" /></mesh>
    {["#4d6a8a", "#8a5a4d", "#7d7350", "#5a7d6a", "#6a5a86"].map((color, i) => <House key={color} at={[(i - 2) * 11, 0, -24]} color={color} lit={i % 2 === 0} />)}
    {day < 0.5 && Array.from({ length: 90 }, (_, i) => {
      const a = (i * 137.5 * Math.PI) / 180;
      return <mesh key={i} position={[Math.sin(a) * 70, 14 + ((i * 7919) % 50), -45 - ((i * 31) % 20)]}><sphereGeometry args={[0.1 + (i % 3) * 0.05, 6, 6]} /><meshBasicMaterial color="#fff" /></mesh>;
    })}
    {sun && <mesh position={[-11, 24, -42]}><sphereGeometry args={[3, 24, 24]} /><meshBasicMaterial color={day > 0.5 ? "#ffe9a0" : "#fdfbf0"} /></mesh>}
  </>
);

/** Night at 0, daylight at 1. */
export const Light = ({ day = 0 }: { day?: number }) => (
  <>
    <ambientLight intensity={0.9 + day * 0.9} color={day > 0.5 ? "#ffffff" : "#8ea6e0"} />
    <directionalLight position={[-9, 18, 14]} intensity={1.5 + day * 1.3} color={day > 0.5 ? "#fff3d6" : "#cdd8ff"} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} />
  </>
);
