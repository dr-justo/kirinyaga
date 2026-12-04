import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

import { PLACES, place, ROUTES, TERRAIN } from "../lib/data.ts";
import { metres } from "../lib/format.ts";
import { PALETTE } from "../lib/palette.ts";
import type { Route } from "../lib/route.ts";
import { decodeTerrain } from "../lib/terrain.ts";
import { damp, eye, mixPose, offset, type Pose, smoothstep } from "./pose.ts";
import { blocked, createSurface, createTrail, STEP_KM } from "./surface.ts";
import { createTerrain } from "./terrain.ts";

/** Where the page has scrolled to, in the scene's terms. */
export interface SceneView {
  /** 0 on the opening view, 1 once the walk begins. */
  intro: number;
  /** Kilometres walked along the route. */
  km: number;
  /** 0 on arriving at the summit, 1 at the end of the stage. */
  outro: number;
}

export interface SceneHandle {
  setView(view: SceneView): void;
  setRoute(route: Route): void;
  /** Draws the first frame and starts the loop. `poster` is where the still map sits on screen. */
  begin(poster: DOMRect): void;
  dispose(): void;
}

interface Options {
  canvas: HTMLCanvasElement;
  /** An element over the canvas to hold the place names. */
  labels: HTMLElement;
  /** Parts of the readout that place names must keep clear of. */
  avoid: HTMLElement[];
  /** The packed elevation grid, unzipped. */
  packed: Uint8Array;
  route: Route;
  view: SceneView;
}

interface Label {
  node: HTMLElement;
  position: [number, number, number];
  /** Lower ranks are placed first and so win any overlap. */
  rank: number;
  kind: "peak" | "stop" | "minor";
  /** The summit every route ends on. */
  destination: boolean;
  width: number;
  on: boolean;
}

const DESTINATION = "Point Lenana";
const SUMMITS = ["Batian", "Nelion", DESTINATION];
const rad = THREE.MathUtils.degToRad;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Builds the 3D view. Returns null where the browser has no WebGL 2, or would
 * have to draw it without a graphics card: the still map serves better there.
 */
export function createScene(options: Options): SceneHandle | null {
  const { canvas, labels: layer } = options;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
  const touch = window.matchMedia("(pointer: coarse)").matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);

  const heights = decodeTerrain(options.packed, TERRAIN.size);
  const surface = createSurface(heights, touch ? 320 : 512);
  const terrain = createTerrain(heights, surface);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 400);
  const scene = new THREE.Scene();
  const trails = new THREE.Group();
  scene.add(terrain.mesh, trails);

  /* Routes: the other two dashed in ink, the chosen one in red, bold where walked. */

  const paths = ROUTES.map((route) => createTrail(route, surface));
  const otherMaterial = new LineMaterial({
    color: PALETTE.ink,
    linewidth: 1.25,
    transparent: true,
    opacity: 0.5,
    dashed: true,
    dashSize: 0.2,
    gapSize: 0.18,
  });
  const aheadMaterial = new LineMaterial({
    color: PALETTE.route,
    linewidth: 1.75,
    transparent: true,
    opacity: 0.7,
  });
  const walkedMaterial = new LineMaterial({ color: PALETTE.route, linewidth: 4.25 });
  const lines = paths.map((path) => {
    const geometry = new LineGeometry();
    geometry.setPositions(path.positions);
    const line = new Line2(geometry, otherMaterial);
    line.computeLineDistances();
    line.renderOrder = 1;
    trails.add(line);
    return line;
  });
  const walkedGeometry = new LineGeometry();
  const walked = new Line2(walkedGeometry, walkedMaterial);
  walked.renderOrder = 2;
  walked.frustumCulled = false;
  trails.add(walked);

  /* Place names, drawn as HTML over the canvas so the type stays crisp. */

  const labels: Label[] = [];
  const addLabel = (
    name: string,
    detail: string,
    kind: Label["kind"],
    x: number,
    z: number,
    rank: number,
  ) => {
    const node = document.createElement("span");
    node.className = `map-label map-label--${kind}`;
    const text = document.createElement("span");
    text.textContent = name;
    if (detail) {
      const figure = document.createElement("b");
      figure.textContent = ` ${detail}`;
      text.append(figure);
    }
    node.append(text);
    layer.append(node);
    labels.push({
      node,
      position: [x, surface.heightAt(x, z) + 0.04, z],
      rank,
      kind,
      destination: name === DESTINATION,
      width: (name.length + detail.length + 1) * 7.2 + 12,
      on: false,
    });
  };
  const walker = document.createElement("span");
  walker.className = "walker";
  layer.append(walker);

  const lenana = surface.toWorld([place(DESTINATION).lon, place(DESTINATION).lat]);
  const batian = surface.toWorld([place("Batian").lon, place("Batian").lat]);

  let route = options.route;
  let path = paths[ROUTES.indexOf(route)];
  let view = options.view;

  const setRoute = (next: Route) => {
    route = next;
    path = paths[ROUTES.indexOf(next)];
    lines.forEach((line, i) => {
      line.material = ROUTES[i] === next ? aheadMaterial : otherMaterial;
    });
    walkedGeometry.setPositions(path.positions);

    for (const label of labels.splice(0)) label.node.remove();
    SUMMITS.forEach((name, i) => {
      const summit = place(name);
      const [x, z] = surface.toWorld([summit.lon, summit.lat]);
      addLabel(name, metres(summit.ele), "peak", x, z, i);
    });
    const taken = new Set(SUMMITS);
    next.stops.forEach((stop, i) => {
      if (taken.has(stop.name)) return;
      taken.add(stop.name);
      const point: [number, number, number] = [0, 0, 0];
      path.at(stop.km, point);
      addLabel(stop.name, "", "stop", point[0], point[2], 10 + i);
    });
    PLACES.forEach((candidate, i) => {
      // Campsites crowd the map, and a few names are not written as names.
      if (candidate.kind === "camp" || taken.has(candidate.name) || / [a-z]/.test(candidate.name)) return;
      const [x, z] = surface.toWorld([candidate.lon, candidate.lat]);
      addLabel(candidate.name, "", "minor", x, z, 100 + i);
    });
  };
  setRoute(route);

  /* Camera */

  let width = 1;
  let height = 1;
  let reserved: number[][] = [];
  const halfHeight = () => Math.tan(rad(camera.fov) / 2);
  const halfWidth = () => halfHeight() * camera.aspect;
  const wide = () => width >= 900;

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 48 : 40;
    camera.updateProjectionMatrix();
    reserved = options.avoid.map((element) => {
      const box = element.getBoundingClientRect();
      return [box.left - 8, box.top - 8, box.right + 8, box.bottom + 8];
    });
    for (const material of [otherMaterial, aheadMaterial, walkedMaterial]) material.resolution.set(w, h);
  };

  // The whole massif from the south-west, swaying slowly.
  const openingPose = (seconds: number): Pose =>
    offset(
      {
        x: 0,
        y: surface.y(3500),
        z: 0,
        azimuth: -0.62 + Math.sin(seconds * 0.09) * 0.2,
        polar: rad(62),
        radius: 34 * Math.max(1, 1.2 / camera.aspect),
      },
      wide() ? 0.3 : 0,
      wide() ? 0 : 0.42,
      halfWidth(),
      halfHeight(),
    );

  const here = [0, 0, 0];
  // Behind and above the walker, looking the way the route is going.
  const walkingPose = (km: number, framed = true): Pose => {
    path.at(km, here);
    const [hx, hz] = path.headingAt(km);
    const progress = km / route.lengthKm;
    // Aim a little ahead of the walker and not far off level, so the summit stays in frame.
    const ahead = 1.1 * (1 - progress);
    const pose: Pose = {
      x: here[0] + hx * ahead,
      y: here[1] + 0.3,
      z: here[2] + hz * ahead,
      azimuth: Math.atan2(-hx, -hz),
      polar: rad(73),
      radius: (4 - 1.3 * progress * progress) * (wide() ? 1 : 1.2),
    };
    // Climb until no ridge stands between the camera and the walker.
    for (let i = 0; i < 7; i++) {
      const from = eye(pose);
      if (from[1] > surface.heightAt(from[0], from[2]) + 0.3 && !blocked(surface, from, here, 0.06)) break;
      pose.polar -= rad(6);
    }
    return framed ? offset(pose, wide() ? 0.28 : 0, wide() ? -0.12 : 0.1, halfWidth(), halfHeight()) : pose;
  };

  // A slow turn around the three summits to finish.
  const summitPose = (outro: number): Pose =>
    offset(
      {
        x: lenana[0] + (batian[0] - lenana[0]) * 0.5 * outro,
        y: surface.y(4750),
        z: lenana[1] + (batian[1] - lenana[1]) * 0.5 * outro,
        azimuth: walkingPose(route.lengthKm, false).azimuth + outro * 1.9,
        polar: rad(64),
        radius: (4.2 + outro * 1.6) * (wide() ? 1 : 1.2),
      },
      wide() ? 0.24 : 0,
      wide() ? 0 : 0.14,
      halfWidth(),
      halfHeight(),
    );

  let seconds = 0;
  const targetPose = (): Pose => {
    if (view.intro < 1) return mixPose(openingPose(seconds), walkingPose(0), smoothstep(view.intro));
    if (view.outro > 0) {
      return mixPose(walkingPose(route.lengthKm), summitPose(view.outro), smoothstep(view.outro * 3));
    }
    return walkingPose(view.km);
  };

  /* Frame loop */

  const pose: Pose = { x: 0, y: 0, z: 0, azimuth: 0, polar: 0, radius: 60 };
  let opening: { from: Pose; started: number } | null = null;
  let previous = 0;
  let frame = 0;
  let visible = true;
  const projected = new THREE.Vector3();

  /** Screen position of a world point, or null when it is behind the camera or off screen. */
  const project = (point: ArrayLike<number>, margin: number): [number, number] | null => {
    projected.set(point[0], point[1], point[2]).project(camera);
    if (projected.z > 1) return null;
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    return x < margin || x > width - margin || y < margin || y > height - margin ? null : [x, y];
  };

  const placeLabels = (relief: number) => {
    const from = camera.position.toArray();
    const walking = view.intro >= 1;
    path.at(view.km, here);
    const boxes: number[][] = view.intro > 0.2 ? [...reserved] : [];
    // Names already showing keep their place, so they do not flicker as the camera moves,
    // and the summit's own name comes first once the walk is nearly there.
    const arriving = view.km > route.lengthKm - 1;
    const order = (label: Label) => (arriving && label.destination ? -1 : label.rank) - (label.on ? 0.5 : 0);
    labels.sort((a, b) => order(a) - order(b));
    for (const label of labels) {
      const [x, y, z] = label.position;
      let on = relief > 0.9;
      if (on && label.kind === "stop") on = view.intro > 0.4;
      if (on && label.kind === "minor") {
        const near =
          view.outro > 0.15
            ? Math.hypot(x - lenana[0], z - lenana[1]) < 2.4
            : Math.hypot(x - here[0], z - here[2]) < 2.6;
        on = walking && near;
      }
      const at = on ? project(label.position, 40) : null;
      on = at !== null && !blocked(surface, from, [x, y + 0.03, z], 0.02);
      if (on && at) {
        const box = [at[0] - label.width / 2, at[1] - 30, at[0] + label.width / 2, at[1]];
        on = !boxes.some(
          (other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1],
        );
        if (on) {
          boxes.push(box);
          label.node.style.transform = `translate3d(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px,0) translate(-50%,-100%)`;
        }
      }
      if (on !== label.on) {
        label.on = on;
        label.node.classList.toggle("is-on", on);
      }
    }

    const dot = view.intro > 0.55 && relief > 0.9 ? project(here, 0) : null;
    const showing = dot !== null && !blocked(surface, from, here, 0.02);
    walker.classList.toggle("is-on", showing);
    if (showing && dot)
      walker.style.transform = `translate3d(${dot[0].toFixed(1)}px,${dot[1].toFixed(1)}px,0)`;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const elapsed = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (!visible || document.hidden) return;
    seconds += elapsed;

    const target = targetPose();
    let relief = 1;
    if (opening) {
      // The flat map tilts back and the ground rises out of it.
      const t = (now - opening.started - 550) / 2800;
      relief = easeOut(clamp01((now - opening.started - 450) / 2400));
      Object.assign(pose, mixPose(opening.from, target, easeInOut(clamp01(t))));
      if (t >= 1) opening = null;
    } else {
      damp(pose, target, 3.2, elapsed);
    }

    terrain.setRelief(relief);
    trails.scale.y = Math.max(relief, 1e-4);
    const [x, y, z] = eye(pose);
    camera.position.set(x, Math.max(y, surface.heightAt(x, z) * relief + 0.12), z);
    camera.lookAt(pose.x, pose.y, pose.z);
    walkedGeometry.instanceCount = Math.min(path.count - 1, Math.floor(view.km / STEP_KM));
    walked.visible = walkedGeometry.instanceCount > 0;
    renderer.render(scene, camera);
    placeLabels(relief);
  };

  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  viewObserver.observe(canvas);

  return {
    setView(next) {
      view = next;
    },
    setRoute,
    begin(poster) {
      resize();
      if (window.scrollY > 24) {
        Object.assign(pose, targetPose());
      } else {
        // Straight down on the map, at the size and place of the still one.
        const box = canvas.getBoundingClientRect();
        const scale = poster.width / surface.size;
        const top: Pose = {
          x: -(poster.left + poster.width / 2 - box.left - width / 2) / scale,
          y: 0,
          z: -(poster.top + poster.height / 2 - box.top - height / 2) / scale,
          azimuth: 0,
          polar: 0.0004,
          radius: height / (2 * halfHeight() * scale),
        };
        Object.assign(pose, top);
        opening = { from: top, started: performance.now() };
      }
      previous = performance.now();
      draw(previous);
    },
    dispose() {
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      for (const label of labels) label.node.remove();
      walker.remove();
      for (const line of lines) line.geometry.dispose();
      walkedGeometry.dispose();
      for (const material of [otherMaterial, aheadMaterial, walkedMaterial]) material.dispose();
      terrain.dispose();
      renderer.dispose();
    },
  };
}
