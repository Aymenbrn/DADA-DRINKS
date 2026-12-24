// Accueil : les canettes Dada disposées en arc de cercle autour d'une canette centrale,
// posée sur un podium métallique, plus grande, inclinée, qui suit la souris ; l'univers de sa saveur
// flotte derrière elle. Flèches, clavier, clic sur une canette ou glisser pour changer de saveur.
import * as THREE from "three";
import { createGovernor, createRenderer, prepare } from "./perf";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Flavor } from "@/lib/flavors";
import { getLabelImage, type LabelImage } from "./labels";
import { canGeometry } from "./canModel";
import { canMaterials } from "./canMaterial";
import { buildUniverse, buildBubbleField } from "./universe";
import { backdropColor } from "./showcase";

export type CarouselOptions = {
  flavors: Flavor[];
  start: number;
  /** Appelé quand la saveur au centre change (index dans flavors) */
  onSelect?: (index: number) => void;
  onReady?: () => void;
};

const HALF = 2.31;
const mod = (a: number, n: number) => ((a % n) + n) % n;

function toTexture(img: LabelImage, maxAniso: number) {
  const tex = new THREE.Texture(img); // l'image est partagée avec les autres scènes (pas de copie)
  tex.needsUpdate = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.offset.x = 0.25; // face avant vers la caméra
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCarousel(canvas: HTMLCanvasElement, opts: CarouselOptions) {
  const { flavors } = opts;
  const n = flavors.length;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = createRenderer(canvas);
  const govern = createGovernor(renderer);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.fog = new THREE.Fog(backdropColor(flavors[opts.start]), 24, 44);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const LOOK_Y = -1.15;
  camera.position.set(0, 0.9, 20);
  camera.lookAt(0, LOOK_Y, 0);

  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(-4, 5, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(flavors[opts.start].hi), 1.6);
  rim.position.set(5, 2, -5);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.75));
  // éclairage de face, doux, pour faire ressortir les couleurs de toutes les canettes
  const fill = new THREE.DirectionalLight(0xffffff, 0.45);
  fill.position.set(2, 1, 10);
  scene.add(fill);

  // ---------- Les 13 canettes ----------
  const geo = canGeometry(); // modèle Blender, partagé par toutes les canettes
  const mats = canMaterials(renderer);
  const metal = mats.metal();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const cans = flavors.map((f, i) => {
    const group = new THREE.Group();
    const spin = new THREE.Group(); // rotation propre de la canette
    group.add(spin);
    const bodyMat = mats.body(f.c);
    spin.add(new THREE.Mesh(geo.body, bodyMat));
    const lid = new THREE.Mesh(geo.metalMid, metal);
    spin.add(lid);
    group.userData.index = i;
    scene.add(group);
    // shown : 0 cachée hors champ, 1 en place ; ok : étiquette posée (ou abandonnée)
    return { group, spin, bodyMat, lid, shown: i === opts.start ? 1 : 0, ok: false };
  });

  // Ordre d'arrivée : 1) la canette du centre, seule, en pleine définition ; dès qu'elle est prête, l'accueil s'ouvre ;
  // 2) les fruits et les bulles ; 3) les autres canettes, des plus proches aux plus lointaines.
  let disposed = false;
  let core = false; // la canette du centre est prête à être dessinée
  const nextFrame = () => new Promise<void>((r) => window.setTimeout(r, 30));
  const dress = (i: number, img: LabelImage) => {
    const m = cans[i].bodyMat, old = m.map;
    m.map = toTexture(img, maxAniso);
    m.color.set(0xffffff);
    m.needsUpdate = true;
    old?.dispose();
    cans[i].ok = true;
  };
  const sharpened = new Set<number>();
  /** Étiquette en pleine définition, pour la canette au centre */
  const sharpen = async (i: number) => {
    if (sharpened.has(i)) return;
    sharpened.add(i);
    try {
      const img = await getLabelImage(flavors[i], true);
      if (!disposed) dress(i, img);
    } catch {
      sharpened.delete(i); // un nouvel essai reste possible ; la canette garde sa couleur unie
    }
  };
  (async () => {
    await Promise.all([geo.ready.catch(() => undefined), sharpen(opts.start)]);
    if (disposed) return;
    await prepare(renderer, cans[opts.start].group, camera, scene);
    if (disposed) return;
    core = true;
    await nextFrame();
    if (disposed) return;
    opts.onReady?.();
    await nextFrame();
    if (disposed) return;
    startDecor();
    const order = [...Array(n).keys()].filter((i) => i !== opts.start).sort((a, b) => {
      const da = Math.abs(((a - opts.start + n + n / 2) % n) - n / 2);
      const db = Math.abs(((b - opts.start + n + n / 2) % n) - n / 2);
      return da - db;
    });
    const images = order.map((i) => getLabelImage(flavors[i]).catch(() => null)); // téléchargées ensemble
    for (let k = 0; k < order.length; k++) {
      const img = await images[k];
      if (disposed) return;
      const c = cans[order[k]];
      if (img && !c.bodyMat.map) dress(order[k], img);
      if (img) renderer.initTexture(c.bodyMat.map!); // envoyée d'avance à la carte graphique, une par une
      c.ok = true;
      await nextFrame();
      if (disposed) return;
    }
  })();

  // ---------- Podium métallique sous la canette du centre ----------
  const CENTER_S = 1.4, CAN_Y = 0.45; // la canette du centre, nettement plus grande
  const PODIUM_TOP = CAN_Y - (HALF + 0.3) * CENTER_S - 1.75; // la canette flotte au-dessus, le nom passe devant
  const podium = new THREE.Group();
  const podMat = new THREE.MeshStandardMaterial({ color: 0x9a9da3, metalness: 1, roughness: 0.28, envMapIntensity: 0.9 });
  const podTop = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.9, roughness: 0.35, envMapIntensity: 0.6 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.55, 96), [podMat, podTop, podMat]);
  drum.position.y = -0.275;
  podium.add(drum);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.95, 0.3, 96), podMat);
  step.position.y = -0.7;
  podium.add(step);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(flavors[opts.start].hi), toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.035, 12, 128), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.52;
  podium.add(ring);
  podium.position.set(0, PODIUM_TOP, 1.2);
  podium.rotation.x = 0.06;
  // socle retiré à la demande : la canette flotte au-dessus du sable
  podium.visible = false;

  // Ombre douce sous la canette du centre
  const sc = document.createElement("canvas");
  sc.width = sc.height = 128;
  const sg = sc.getContext("2d")!;
  const grad = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.3),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, PODIUM_TOP + 0.01, 1.2);
  shadow.visible = false;
  scene.add(shadow);

  // ---------- Univers de la saveur au centre ----------
  const UNI_S = 0.92;
  type Uni = { u: ReturnType<typeof buildUniverse>; p: number; target: number; ok: boolean }; // ok : matières prêtes
  const universes: Uni[] = [];
  const showUniverse = (i: number) => {
    universes.forEach((x) => (x.target = 0));
    // demi-largeur / demi-hauteur visibles au plan de l'univers, pour le semer sur tout l'écran
    const dist = camera.position.z + 1.6;
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    const u = buildUniverse(flavors[i].slug, { w: (hh * camera.aspect) / UNI_S, h: hh / UNI_S, d: dist / UNI_S });
    u.group.position.set(0, CAN_Y, -1.6);
    u.group.scale.setScalar(UNI_S);
    u.setEnter(0);
    u.group.visible = false;
    const x: Uni = { u, p: 0, target: 1, ok: false };
    universes.push(x);
    prepare(renderer, u.group, camera, scene).then(() => {
      x.ok = true;
      if (disposed) return;
      u.group.visible = true;
      scene.add(u.group);
    });
  };

  // ---------- Sélection ----------
  let sel = opts.start; // entier continu (peut dépasser n), affiché modulo n
  let pos = sel; // position animée du ruban
  let vel = 0;
  let decor = false; // fruits et bulles lancés
  const fogTarget = backdropColor(flavors[opts.start]);
  const rimTarget = new THREE.Color(flavors[opts.start].hi);
  const ringTarget = new THREE.Color(flavors[opts.start].hi);
  const select = (next: number, notify = true) => {
    if (next === sel) return;
    sel = next;
    const i = mod(sel, n);
    fogTarget.copy(backdropColor(flavors[i]));
    rimTarget.set(flavors[i].hi);
    ringTarget.set(flavors[i].hi);
    if (decor) showUniverse(i);
    void sharpen(i);
    if (notify) opts.onSelect?.(i);
  };

  // ---------- Souris, clic, glisser, clavier ----------
  const mouse = new THREE.Vector2(), cur = new THREE.Vector2();
  const section = canvas.closest("section") ?? canvas.parentElement ?? canvas;
  let downX = 0, downY = 0, dragging = false;
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    mouse.y = THREE.MathUtils.clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
  };
  const onLeave = () => mouse.set(0, 0);
  const onDown = (e: PointerEvent) => {
    downX = e.clientX;
    downY = e.clientY;
    dragging = true;
  };
  const raycaster = new THREE.Raycaster();
  const onUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    const dx = e.clientX - downX, dy = e.clientY - downY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      select(sel + (dx < 0 ? 1 : -1)); // glisser
      return;
    }
    if (Math.hypot(dx, dy) > 6) return;
    // clic sur une canette du ruban
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = raycaster.intersectObjects(cans.map((c) => c.group), true)[0];
    if (!hit) return;
    let o: THREE.Object3D | null = hit.object;
    while (o && o.userData.index === undefined) o = o.parent;
    if (!o) return;
    const i = o.userData.index as number;
    let d = i - mod(sel, n);
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    if (d !== 0) select(sel + d);
  };
  section.addEventListener("pointermove", onMove);
  section.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  // ---------- Taille et visibilité ----------
  let narrow = false;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = w < 760;
    camera.fov = narrow ? 40 : 30;
    camera.updateProjectionMatrix();
  };
  // l'univers est semé à la taille de l'écran : on le resème si le format change nettement
  let uniAspect = 0;
  const ro = new ResizeObserver(() => {
    resize();
    if (uniAspect && Math.abs(camera.aspect - uniAspect) / uniAspect > 0.2) {
      uniAspect = camera.aspect;
      showUniverse(mod(sel, n));
    }
  });
  ro.observe(canvas);
  resize();

  // Bulles permanentes en fond, derrière les fruits : elles continuent de monter pendant les changements de saveur
  let bubbleField: ReturnType<typeof buildBubbleField> | null = null;
  function startDecor() {
    decor = true;
    uniAspect = camera.aspect;
    showUniverse(mod(sel, n));
    const dist = camera.position.z + 13.5; // plan du fond des bulles
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    const b = buildBubbleField(hh * Math.max(camera.aspect, 1.9) * 1.05, hh + 0.5, window.innerWidth < 900 ? 160 : 340, { z0: 0, zSpan: 5, size: 5.4, perLane: 3, boost: 1.7 }); // bulles accentuées
    b.mesh.position.set(0, CAN_Y - 1.2, -11);
    bubbleField = b;
    prepare(renderer, b.mesh, camera, scene).then(() => { if (!disposed) scene.add(b.mesh); });
  }
  let visible = true;
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  io.observe(canvas);

  // ---------- Boucle ----------
  const clock = new THREE.Clock();
  // Entrée en scène. Tant que l'écran de chargement est là, la canette du centre garde la pose exacte de son image
  // (public/loader) ; une fois le fondu terminé, elle se met à flotter et les autres arrivent par les côtés.
  const root = document.documentElement;
  const HOLD = root.classList.contains("is-loading") ? 1.15 : 0; // durée du fondu, en secondes
  let open = 0; // temps écoulé depuis l'ouverture
  let calm = HOLD ? 0 : 1; // amplitude des mouvements libres
  renderer.setAnimationLoop(() => {
    if (!visible || !core) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const k = (rate: number) => 1 - Math.exp(-dt * rate);
    // Ressort amorti (sans dépassement) : le carrousel glisse et se pose en douceur, sans rebond
    if (reduceMotion) pos = sel;
    else {
      const STIFF = 30, DAMP = 2 * Math.sqrt(STIFF) * 1.15; // amortissement critique +15 %
      vel += ((sel - pos) * STIFF - vel * DAMP) * dt;
      pos += vel * dt;
    }
    if (open > 0 || !root.classList.contains("is-loading")) open += dt;
    if (open > HOLD) calm += (1 - calm) * k(1.6);
    cur.lerp(mouse, k(4)).multiplyScalar(calm > 0.999 ? 1 : calm);

    // Couronne de canettes d'un bord à l'autre de l'écran, en vague, chacune avec son inclinaison ;
    // celle du centre est éclairée, les autres restent dans la pénombre
    const G = narrow ? 0.8 : 0.84; // taille des canettes à l'écran
    const S0 = (narrow ? 3.1 : 4.3) * G; // écart autour de la canette du centre (place pour les flèches)
    // écart entre les autres canettes : assez grand pour que la couronne déborde des deux bords
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect;
    const S = Math.max((narrow ? 2.25 : 2.45) * G, (halfW * 1.32 - S0) / (n / 2 - 1.3));
    cans.forEach((c, i) => {
      let d = i - pos;
      d = mod(d + n / 2, n) - n / 2; // la voisine la plus proche, d'un côté ou de l'autre
      const a = Math.abs(d), sg = Math.sign(d);
      const focus = Math.max(0, 1 - a); // 1 au centre, 0 dès la voisine
      const out = Math.min(1, a);
      const far = Math.max(0, a - 1);
      const bob = reduceMotion ? 0 : Math.sin(t * 0.8 + i * 1.9) * 0.08 * calm;
      // les canettes de côté entrent l'une après l'autre dès que leur étiquette est prête
      if ((c.ok && open > HOLD * 0.45 + a * 0.09) || focus > 0) c.shown = reduceMotion || focus > 0.5 ? 1 : c.shown + (1 - c.shown) * k(3.2);
      const away = 1 - c.shown;
      c.group.position.set(
        sg * (out * S0 + far * S + away * 7),
        CAN_Y + 0.85 * Math.sin(d * 0.45) - far * far * 0.05 + bob - focus * 0.25,
        -a * 0.25 - d * d * 0.04 + focus * 0.9
      );
      c.group.scale.setScalar(G * (1 + focus * (CENTER_S - 1)));
      c.group.visible = c.shown > 0.01 && a < n / 2 - 0.3;
      // inclinaison propre à chaque canette ; la canette du centre penche vers la gauche,
      // le mouvement du carrousel les fait balancer
      const lean = -0.06 - 0.22 * (0.5 + 0.5 * Math.sin(i * 2.7 + 0.6));
      const sway = THREE.MathUtils.clamp(-vel * 0.035, -0.14, 0.14);
      c.group.rotation.set(
        -0.42 * out + focus * cur.y * 0.12,
        -d * 0.24,
        out * lean + focus * (0.2 - cur.x * 0.06) + sway * (0.6 + 0.4 * out)
      );
      // la canette du centre tourne doucement vers le curseur
      const idle = reduceMotion ? 0 : Math.sin(t * 0.45) * 0.18 * calm;
      const targetSpin = focus * (idle + cur.x * 0.55);
      c.spin.rotation.y += (targetSpin - c.spin.rotation.y) * k(6);
      // pénombre des canettes de côté
      if (c.bodyMat.map) c.bodyMat.color.setScalar(0.82 + 0.18 * focus);
      c.lid.geometry = focus > 0.02 ? geo.metal : geo.metalMid; // tous les détails sur la canette du centre
      c.bodyMat.envMapIntensity = 0.7 + 0.25 * focus;
      c.bodyMat.clearcoat = 0.7 + 0.3 * focus;
    });
    key.position.set(-4 + cur.x * 4, 5 - cur.y * 2, 7);

    // Couleurs de la saveur (fond lointain, contre-jour)
    (scene.fog as THREE.Fog).color.lerp(fogTarget, k(4));
    rim.color.lerp(rimTarget, k(4));
    ringMat.color.lerp(ringTarget, k(4));
    podium.rotation.y = cur.x * 0.15;

    bubbleField?.update(dt, t, cur, reduceMotion);

    // Univers : l'ancien s'efface, le nouveau apparaît
    for (let j = universes.length - 1; j >= 0; j--) {
      const x = universes[j];
      // les fruits arrivent par le haut ; les précédents continuent leur chute par le bas
      if (x.ok && open > HOLD * 0.6) x.p += (x.target - x.p) * k(x.target ? 2.4 : 3);
      x.u.setEnter(x.p);
      x.u.update(dt, t, cur, reduceMotion);
      if (x.ok && x.target === 0 && x.p < 0.01) {
        scene.remove(x.u.group);
        x.u.dispose();
        universes.splice(j, 1);
      }
    }

    renderer.render(scene, camera);
    govern();
  });

  return {
    next: () => select(sel + 1),
    prev: () => select(sel - 1),
    /** Aller à une saveur (index dans flavors) par le chemin le plus court */
    goTo: (i: number) => {
      let d = i - mod(sel, n);
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      select(sel + d);
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      universes.forEach((x) => x.u.dispose());
      bubbleField?.dispose();
      cans.forEach((c) => {
        c.bodyMat.map?.dispose();
        c.bodyMat.dispose();
      });
      geo.dispose();
      mats.dispose();
      podium.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      podMat.dispose();
      podTop.dispose();
      ringMat.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
