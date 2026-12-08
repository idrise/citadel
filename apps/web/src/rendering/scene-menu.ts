import type { SceneSettingsState } from "./scene-settings";
import type { Demotion } from "../session/progression";
export const RESULT_ACTION_SECONDS = 0.9;
import {
  BoxGeometry,
  Box3,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { createTexturedLettering } from "./textured-lettering";
import { createFeatureEdges } from "./feature-edges";
import { disposeScene } from "./dispose-scene";
import { mobileMenuLayout } from "./mobile-menu-layout";

export type SceneAction = "start" | "options" | "rematch" | "retry" | "back";
export interface SceneMenuState {
  debug?: boolean;
  settings?: SceneSettingsState;
  touch?: boolean;
  mode: "title" | "victory" | "defeat" | "spectating" | "hidden" | "level";
  level?: number;
  bestLevel?: number;
  replayTokens?: number | undefined;
  lossLevel?: number;
  introDuration?: number;
  previousLevel?: number | undefined;
  demotion?: Demotion | null;
  count: number;
  elapsed: number;
  reduced: boolean;
}
export interface SceneControl {
  action: SceneAction;
  label: string;
  disabled: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Pixel labels and solid buttons. HTML provides invisible accessible hit targets only. */
export function createSceneMenu(
  camera: PerspectiveCamera,
  createLabel = createTexturedLettering(),
) {
  const group = new Group();
  group.name = "scene-menu";
  camera.add(group);
  const controls = (
    [
      ["start", "Start", "START", 5.2, 1.05],
      ["rematch", "Play again", "AGAIN", 5.2, 1.05],
      ["retry", "Retry", "RETRY", 5.2, 1.05],
      ["back", "Back", "BACK", 3.1, 0.6],
      ["options", "Settings", "SETTINGS", 3.1, 0.6],
    ] as const
  ).map(([action, label, text, width, height]) => {
    const item = new Group();
    item.name = `scene-control:${action}`;
    const material = new MeshStandardMaterial({
      color: 0x071524,
      metalness: 0.7,
      roughness: 0.28,
      emissive: 0x166578,
      emissiveIntensity: 0.12,
    });
    const body = new Mesh(new BoxGeometry(width, height, 0.2), material);
    const glow = createFeatureEdges(body.geometry, 0x7ce5ff, { width: 2.5, power: 1.25 });
    body.add(glow);
    const lettering = createLabel(
      text,
      action === "options" || action === "back" ? 0.22 : 0.45,
      action === "start" ? 0xffa078 : 0x96eaff,
    );
    lettering.position.z = 1.5;
    const labelSize = new Box3().setFromObject(lettering).getSize(new Vector3());
    item.add(body, lettering);
    group.add(item);
    return {
      action,
      label: String(label),
      lettering,
      labelSize,
      secondary: action === "options" || action === "back",
      text: String(text),
      item,
      body,
      material,
      glow,
      width,
      height,
      disabled: false,
    };
  });
  let hover: SceneAction | null = null;
  return {
    hover(action: SceneAction | null) {
      hover = action;
    },
    update(state: SceneMenuState, width: number, height: number): SceneControl[] {
      group.visible = state.mode !== "hidden" && state.mode !== "level";
      if (!group.visible) return [];
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      const depth = 18,
        halfHeight = Math.tan((camera.fov * Math.PI) / 360) * depth;
      const result = state.mode !== "title";
      const loss = state.mode === "defeat" || state.mode === "spectating";
      const won = state.mode === "victory";
      const showWinActions = won && state.elapsed >= RESULT_ACTION_SECONDS;
      for (const button of controls) {
        if (button.action === "rematch" && won) {
          const next = (state.level ?? 1) < 100;
          const text = next ? "NEXT" : "AGAIN";
          button.label = next ? "Next level" : "Play again";
          if (text !== button.text) {
            button.item.remove(button.lettering);
            disposeScene(button.lettering);
            button.lettering = createLabel(text, 0.45, 0x96eaff);
            button.lettering.position.z = 1.5;
            new Box3().setFromObject(button.lettering).getSize(button.labelSize);
            button.item.add(button.lettering);
            button.text = text;
          }
        }
        button.item.visible =
          (button.action === "start" && !result) ||
          (button.action === "rematch" && showWinActions) ||
          ((button.action === "retry" || button.action === "back") && loss) ||
          (button.action === "options" && (!result || loss || showWinActions));
        button.material.emissiveIntensity =
          hover === button.action && !button.disabled ? 0.6 : 0.12;
        button.glow.material.uniforms.opacity!.value = button.disabled
          ? 0.2
          : hover === button.action
            ? 1
            : 0.7;
      }
      const layout = mobileMenuLayout(width, height, result, loss);
      group.position.set(0, 0, -depth);
      group.rotation.set(0, 0, 0);
      group.scale.setScalar((2 * halfHeight) / height);
      for (const button of controls) {
        const placement = layout.controls[button.action];
        button.item.position.set(placement.x, height / 2 - placement.y, 0);
        button.body.scale.set(placement.width / button.width, placement.height / button.height, 10);
        const fontScale = Math.min(
          (placement.width * 0.82) / button.labelSize.x,
          (placement.height * (button.secondary ? 0.4 : 0.47)) / button.labelSize.y,
        );
        button.lettering.scale.set(fontScale, fontScale, 10);
      }
      if (loss) {
        const secondary = controls.filter((button) => button.secondary);
        const height = Math.min(
          ...secondary.map((button) => button.lettering.scale.y * button.labelSize.y),
        );
        for (const { lettering, labelSize } of secondary) {
          const size = height / labelSize.y;
          lettering.scale.set(size, size, 10);
        }
      }
      camera.updateMatrixWorld(true);
      return controls
        .filter((b) => b.item.visible)
        .map((button) => {
          const points = [-1, 1].flatMap((x) =>
            [-1, 1].map((y) =>
              button.body
                .localToWorld(new Vector3((x * button.width) / 2, (y * button.height) / 2, 0.12))
                .project(camera),
            ),
          );
          const xs = points.map((p) => ((p.x + 1) * width) / 2),
            ys = points.map((p) => ((1 - p.y) * height) / 2);
          return {
            action: button.action,
            label: button.label,
            disabled: button.disabled,
            left: Math.min(...xs),
            top: Math.min(...ys),
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
          };
        });
    },
  };
}
