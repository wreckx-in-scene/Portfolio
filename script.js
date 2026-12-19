(() => {
  const hero = document.querySelector(".hero");
  const scene = document.querySelector(".hero .scene");
  const mascot = scene?.querySelector(".mascot-fallback");
  if (hero && scene && mascot) {
    hero.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      const bounds = hero.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      mascot.style.setProperty("--mascot-tilt-x", `${-y * 7}deg`);
      mascot.style.setProperty("--mascot-tilt-y", `${x * 9}deg`);
    });
    hero.addEventListener("pointerleave", () => {
      mascot.style.setProperty("--mascot-tilt-x", "0deg");
      mascot.style.setProperty("--mascot-tilt-y", "0deg");
    });
  }

  const canvas = document.querySelector(".mascot");
  if (!canvas || canvas.hidden) return;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return;

  const vertexSource = `
    attribute vec3 position, normal, color;
    uniform vec2 tilt, scale, camera;
    uniform float verticalOffset, orbit, blink;
    uniform vec3 pivot;
    uniform vec3 shift;
    varying vec3 surface, tint, location;
    vec3 turn(vec3 v) {
      float c = cos(tilt.x), s = sin(tilt.x);
      v = vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z);
      c = cos(tilt.y); s = sin(tilt.y);
      return vec3(v.x, c*v.y - s*v.z, s*v.y + c*v.z);
    }
    void main() {
      vec3 posedPosition = position;
      posedPosition.y = mix(position.y, 0.46, blink);
      location = turn(posedPosition - pivot) + pivot + shift;
      location.y += verticalOffset;
      float c = cos(orbit), s = sin(orbit);
      location = vec3(c*location.x + s*location.z, location.y, -s*location.x + c*location.z);
      vec3 posedNormal = turn(normal);
      surface = vec3(c*posedNormal.x + s*posedNormal.z, posedNormal.y, -s*posedNormal.x + c*posedNormal.z);
      tint = color;
      float distance = 1.0 - location.z * 0.11;
      gl_Position = vec4(location.xy * scale + camera * distance,
                         -location.z * 0.32, distance);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec3 surface, tint, location;
    uniform float screenGlow;
    void main() {
      vec3 n = normalize(surface);
      vec3 key = normalize(vec3(-0.55, 0.85, 0.95));
      vec3 rim = normalize(vec3(0.85, 0.35, -0.55));
      vec3 view = normalize(vec3(0.0, 0.0, 7.0) - location);
      float diffuse = max(dot(n,key), 0.0);
      float edge = pow(max(dot(n,rim), 0.0), 2.0);
      float shine = pow(max(dot(n, normalize(key + view)), 0.0), 32.0);
      vec3 rgb = tint * (0.38 + 0.77 * diffuse)
               + vec3(0.34, 0.17, 0.64) * edge * 0.89
               + vec3(0.14, 0.12, 0.10) * shine;
      vec3 monitor = vec3(0.85, -0.40, 0.92) - location;
      float glow = max(0.0, dot(n, normalize(monitor))) / (1.0 + dot(monitor, monitor));
      rgb += vec3(0.24, 0.13, 0.40) * glow * screenGlow;
      gl_FragColor = vec4(rgb, 1.0);
    }
  `;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  const skin = [0.82, 0.56, 0.40];
  const hair = [0.043, 0.034, 0.039];
  const cloth = [0.085, 0.082, 0.099];
  const frames = [0.045, 0.044, 0.06];
  let vertices = [];

  // Sample a surface and store its position, normal, and color per vertex.
  function mesh(sample, color, rows = 16, columns = 24) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const u = col / columns;
        const v = row / rows;
        const nextU = (col + 1) / columns;
        const nextV = (row + 1) / rows;
        for (const [a, b] of [[u,v], [nextU,v], [u,nextV], [u,nextV], [nextU,v], [nextU,nextV]]) {
          vertices.push(...sample(a, b), ...color);
        }
      }
    }
  }

  function ellipsoid(x, y, z, rx, ry, rz, color, jaw = 0) {
    mesh((u, v) => {
      const longitude = u * 2 * Math.PI;
      const latitude = (v - 0.5) * Math.PI;
      const ny = Math.sin(latitude);
      const nx = Math.cos(latitude) * Math.cos(longitude);
      const nz = Math.cos(latitude) * Math.sin(longitude);
      const width = rx * (1 + Math.min(0, ny) * jaw);
      return [x + nx * width, y + ny * ry, z + nz * rz, nx / width, ny / ry, nz / rz];
    }, color);
  }

  // Each path lies in the face plane. Its tube is circular in cross-section.
  function tube(path, radius, color, segments = 32) {
    mesh((u, v) => {
      const [x, y, z] = path(u);
      const [ax, ay] = path(u - 0.001);
      const [bx, by] = path(u + 0.001);
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const angle = v * 2 * Math.PI;
      const nx = (ay - by) / length * Math.cos(angle);
      const ny = (bx - ax) / length * Math.cos(angle);
      const nz = Math.sin(angle);
      return [x + radius * nx, y + radius * ny, z + radius * nz, nx, ny, nz];
    }, color, 8, segments);
  }

  function makeBuffer() {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    const count = vertices.length / 9;
    vertices = [];
    return { buffer, count };
  }

  // Model the hoodie from neckline to hem so the chest has a continuous silhouette.
  mesh((u, v) => {
    const angle = u * Math.PI * 2;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    const shoulder = Math.sin(Math.PI * Math.pow(v, 0.67));
    const width = 0.58 + 0.38 * shoulder - 0.19 * v ** 7;
    const depth = (0.29 + 0.16 * shoulder) * (1 - 0.19 * v ** 6);
    return [nx * width, -1.68 + 1.19 * v, -0.10 + nz * depth, nx, 0.12 - 0.25 * v, nz];
  }, cloth, 24, 40);
  ellipsoid(0, -0.57, -0.20, 0.61, 0.30, 0.42, [0.10, 0.096, 0.114]);
  ellipsoid(0, -0.42, 0.04, 0.246, 0.38, 0.24, skin);
  for (const side of [-1, 1]) {
    tube(u => [side * 0.59 * u, -0.69 + 0.41 * Math.abs(u) ** 1.4, 0.38 - 0.25 * u * u],
      0.073, [0.111, 0.105, 0.122]);
    tube(u => [side * (0.24 + 0.20 * u), -1.26 - 0.33 * u, 0.333 - 0.07 * u],
      0.021, [0.13, 0.123, 0.14], 18);
    ellipsoid(side * 0.82, -0.99, -0.105, 0.31, 0.43, 0.31, cloth);
    ellipsoid(side * 0.92, -1.37, -0.02, 0.23, 0.42, 0.25, cloth);
  }
  tube(u => [0.48 * (2*u - 1), -0.69 + 0.26 * Math.abs(2*u - 1), 0.406 - 0.14 * Math.abs(2*u - 1)],
    0.028, [0.055, 0.051, 0.068]);
  ellipsoid(0.39, -0.98, 0.282, 0.108, 0.108, 0.028, [0.12, 0.113, 0.133]);
  tube(u => [0.39 + 0.094 * Math.cos(2*Math.PI*u), -0.98 + 0.094 * Math.sin(2*Math.PI*u), 0.309],
    0.009, [0.20, 0.185, 0.21], 32);
  const torso = makeBuffer();

  ellipsoid(0, 0.43, 0, 0.61, 0.77, 0.51, skin, 0.25);
  for (const side of [-1, 1]) {
    ellipsoid(side*0.593, 0.34, -0.009, 0.126, 0.21, 0.115, skin);
    ellipsoid(side*0.666, 0.34, 0.056, 0.05, 0.121, 0.061, [0.59, 0.33, 0.26]);

    const eyeX = side * 0.245;
    tube(u => [eyeX + 0.159*(2*u - 1), 0.611 + 0.046*Math.sin(Math.PI*u), 0.476 - 0.042*side*(2*u - 1)], 0.027, hair);

    tube(u => {
      const angle = 2*Math.PI*u;
      const dx = 0.207 * Math.sign(Math.cos(angle)) * Math.pow(Math.abs(Math.cos(angle)), 0.88);
      const dy = 0.163 * Math.sign(Math.sin(angle)) * Math.pow(Math.abs(Math.sin(angle)), 0.88);
      return [eyeX + dx, 0.456 + dy + side*0.15*dx, 0.566 - side*0.15*dx];
    }, 0.026, frames);
    tube(u => [side*(0.443 + 0.19*u), 0.50 - 0.083*u, 0.55 - 0.52*u], 0.019, frames);
  }
  tube(u => [0.072*(2*u - 1), 0.489 + 0.021*Math.sin(Math.PI*u), 0.584], 0.021, frames);
  ellipsoid(0, 0.306, 0.473, 0.084, 0.162, 0.110, skin);
  ellipsoid(0, 0.242, 0.549, 0.116, 0.082, 0.092, [0.76, 0.48, 0.35]);
  tube(u => [0.205*(2*u - 1), 0.096 - 0.040*Math.sin(Math.PI*u) + 0.014*(u - 0.5), 0.487 - 0.035*Math.abs(2*u - 1)], 0.012, [0.38, 0.20, 0.17]);

  ellipsoid(0, 0.93, -0.06, 0.626, 0.366, 0.483, hair);
  const curls = [
    [-0.51, 0.93, 0.26, 0.145], [-0.38, 1.02, 0.36, 0.16],
    [-0.20, 0.99, 0.43, 0.164], [-0.02, 1.08, 0.44, 0.157],
    [0.15, 1.00, 0.43, 0.165], [0.31, 1.09, 0.36, 0.173],
    [0.49, 0.97, 0.22, 0.154], [0.48, 1.13, 0.02, 0.17],
    [0.31, 1.24, 0.13, 0.165], [0.10, 1.26, 0.22, 0.166],
    [-0.10, 1.24, 0.22, 0.164], [-0.32, 1.20, 0.19, 0.166],
    [-0.50, 1.09, 0.06, 0.156], [-0.32, 1.19, -0.11, 0.182],
    [-0.11, 1.25, -0.10, 0.169], [0.11, 1.25, -0.11, 0.174],
    [0.32, 1.19, -0.12, 0.169]
  ];
  curls.forEach(([x, y, z, radius], index) => {
    ellipsoid(x, y, z, radius, radius * (0.79 + index % 3 * 0.12), radius,
      hair);
  });
  const head = makeBuffer();
  for (const side of [-1, 1]) {
    const eyeX = side * 0.245;
    ellipsoid(eyeX, 0.46, 0.408, 0.164, 0.096, 0.088, [0.92, 0.86, 0.79]);
    ellipsoid(eyeX, 0.462, 0.488, 0.059, 0.063, 0.027, [0.27, 0.14, 0.10]);
    ellipsoid(eyeX, 0.462, 0.510, 0.031, 0.042, 0.013, hair);
    ellipsoid(eyeX - 0.013, 0.482, 0.520, 0.012, 0.014, 0.008, [1, 0.95, 0.94]);
  }
  const eyes = makeBuffer();

  function box(center, size, color) {
    for (let axis = 0; axis < 3; axis++) {
      const across = (axis + 1) % 3;
      const along = (axis + 2) % 3;
      for (const direction of [-1, 1]) {
        mesh((u, v) => {
          const position = [...center];
          const normal = [0, 0, 0];
          position[axis] += direction * size[axis] / 2;
          position[across] += (u - 0.5) * size[across];
          position[along] += (v - 0.5) * size[along];
          normal[axis] = direction;
          return [...position, ...normal];
        }, color, 1, 1);
      }
    }
  }

  // Keep the chair, desk and peripherals in one scene so they share the camera.
  const deskTop = [0.51, 0.47, 0.58];
  const frameColor = [0.26, 0.23, 0.33];
  box([0, -1.06, 0.96], [2.62, 0.09, 1.03], deskTop);
  box([0, -1.055, 1.48], [2.62, 0.024, 0.013], [0.65, 0.40, 0.81]);
  for (const side of [-1, 1]) {
    box([side*1.15, -1.79, 0.97], [0.075, 1.41, 0.075], frameColor);
    box([side*1.15, -2.49, 0.97], [0.15, 0.054, 0.82], frameColor);
    box([side*0.46, -2.07, -0.13], [0.055, 0.83, 0.63], frameColor);
  }
  ellipsoid(0, -1.65, -0.05, 0.61, 0.12, 0.52, frameColor);
  ellipsoid(0, -1.16, -0.48, 0.62, 0.57, 0.096, frameColor);

  box([0.46, -0.48, 1.16], [1.17, 0.71, 0.065], [0.19, 0.15, 0.23]);
  box([0.46, -0.48, 1.201], [1.07, 0.61, 0.017], [0.34, 0.21, 0.44]);
  box([0.46, -0.88, 1.27], [0.09, 0.26, 0.08], frameColor);
  box([0.46, -0.99, 1.25], [0.39, 0.04, 0.24], frameColor);
  box([-0.25, -0.99, 0.71], [0.78, 0.047, 0.25], [0.13, 0.11, 0.18]);
  for (let row = 0; row < 3; row++) {
    for (let key = 0; key < 11; key++) {
      box([-0.57 + key * 0.064, -0.961, 0.625 + row * 0.067],
          [0.048, 0.012, 0.049], [0.49, 0.43, 0.56]);
    }
  }
  const workstation = makeBuffer();

  const trousers = [0.21, 0.20, 0.26];
  for (const side of [-1, 1]) {
    ellipsoid(side*0.31, -1.55, 0.35, 0.279, 0.22, 0.57, trousers);
    ellipsoid(side*0.31, -1.96, 0.74, 0.2, 0.46, 0.235, trousers);
    ellipsoid(side*0.31, -2.38, 0.88, 0.23, 0.145, 0.40, cloth);
  }
  const seatedLimbs = makeBuffer();
  const arms = [-1, 1].map(side => {
    ellipsoid(side * 0.71, -1.05, 0.34, 0.185, 0.17, 0.38, cloth);
    ellipsoid(side * 0.56, -0.98, 0.65, 0.14, 0.091, 0.16, cloth);
    ellipsoid(side * 0.48, -0.94, 0.69, 0.125, 0.068, 0.124, skin);
    for (let finger = 0; finger < 4; finger++) {
      ellipsoid(side * (0.39 + finger * 0.043), -0.945, 0.78 - finger * 0.011,
        0.025, 0.024, 0.092, skin);
    }
    return { ...makeBuffer(), pivot: [side * 0.76, -0.88, 0.04] };
  });

  const attributes = ["position", "normal", "color"].map(name => gl.getAttribLocation(program, name));
  const tilt = gl.getUniformLocation(program, "tilt");
  const scale = gl.getUniformLocation(program, "scale");
  const orbit = gl.getUniformLocation(program, "orbit");
  const camera = gl.getUniformLocation(program, "camera");
  const verticalOffset = gl.getUniformLocation(program, "verticalOffset");
  const pivotUniform = gl.getUniformLocation(program, "pivot");
  const blinkUniform = gl.getUniformLocation(program, "blink");
  const shiftUniform = gl.getUniformLocation(program, "shift");
  const screenGlow = gl.getUniformLocation(program, "screenGlow");
  const headPivot = [0, 0.52, 0];
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let targetX = 0;
  let targetY = 0;
  let yaw = 0;
  let pitch = 0;
  let tracking = false;
  let visible = false;
  let frame = 0;

  function draw(part, x, y, offset, pivot = headPivot, blink = 0, shiftY = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
    attributes.forEach((location, index) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 36, index * 12);
    });
    gl.uniform2f(tilt, x, y);
    gl.uniform1f(verticalOffset, offset);
    gl.uniform1f(blinkUniform, blink);
    gl.uniform3f(pivotUniform, ...pivot);
    gl.uniform3f(shiftUniform, 0, shiftY, 0);
    gl.drawArrays(gl.TRIANGLES, 0, part.count);
  }

  function render(time) {
    frame = 0;
    const still = motion.matches;
    const idle = !still && !tracking;
    yaw += ((still ? 0 : idle ? Math.sin(time / 1900) * 0.16 : targetX) - yaw) * (still ? 1 : 0.12);
    pitch += ((still || idle ? 0 : targetY) - pitch) * (still ? 1 : 0.12);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    const progress = still ? 0 : scrollProgress();
    const desktopSequence = canPin.matches && !still;
    const lean = desktopSequence ? ease(progress / 0.32) : 0;
    const reveal = desktopSequence ? ease((progress - 0.39) / 0.40) : 0;
    const departure = desktopSequence ? ease((progress - 0.84) / 0.16) : 0;
    const turn = -0.52 * lean + 1.03 * reveal;
    const fit = Math.min(1.05 - 0.57 * reveal, width / height * (0.94 - 0.21 * reveal));
    const cameraX = -0.45 * lean + 0.30 * reveal;
    const cameraY = -0.36 + 0.56 * reveal + departure * 1.85;
    gl.uniform2f(scale, fit * height / width, fit);
    gl.uniform2f(camera, cameraX, cameraY);
    gl.uniform1f(orbit, turn);
    gl.uniform1f(screenGlow, reveal * (0.76 + 0.06 * Math.sin(time / 520)));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const bodyDrop = -reveal * 0.15;
    draw(torso, yaw * 0.23 * (1 - reveal), 0, bodyDrop);
    const headYaw = yaw * (1 - lean);
    const headPitch = pitch * (1 - lean) + 0.23 * lean - 0.12 * reveal;
    const blinkPhase = time % 4930;
    const blink = still ? 0 : Math.max(0, 1 - Math.abs(blinkPhase - 4650) / 95) * 0.98;
    draw(head, headYaw, headPitch, bodyDrop);
    draw(eyes, headYaw, headPitch, bodyDrop, headPivot, blink);
    if (reveal > 0) {
      const entrance = (reveal - 1) * 2.8;
      draw(workstation, 0, 0, entrance);
      draw(seatedLimbs, 0, 0, entrance);
      const typing = ease((reveal - 0.76) / 0.24);
      arms.forEach((arm, index) => {
        const tap = Math.sin(time / (112 + index * 23) + index * 2.4) * typing;
        draw(arm, 0, (1 - reveal) * 0.28 - tap * 0.055, entrance, arm.pivot, 0, tap * 0.012);
      });
    }
    if (desktopSequence) {
      hero.style.setProperty("--intro-opacity", String(1 - ease(progress / 0.25)));
      hero.style.setProperty("--intro-offset", (lean * 70) + "px");
      const about = ease((progress - 0.12) / 0.19) * (1 - ease((progress - 0.42) / 0.23));
      hero.style.setProperty("--about-opacity", String(about));
      hero.style.setProperty("--about-offset", ((1 - about) * 34) + "px");
    }
    canvas.classList.add("is-ready");
    sequence.classList.add("mascot-ready");
    if (!still && visible && !document.hidden) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  const hero = canvas.closest(".hero");
  const sequence = hero.parentElement;
  const canPin = window.matchMedia("(min-width: 1025px) and (min-height: 640px)");
  sequence.classList.add("has-mascot");
  const aboutLink = document.querySelector('nav a[href="#about"]');

  function updateAboutLink() {
    aboutLink.hash = canPin.matches && !motion.matches ? "#about-scene" : "#about";
  }

  updateAboutLink();
  canPin.addEventListener("change", updateAboutLink);
  motion.addEventListener("change", updateAboutLink);

  function ease(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function scrollProgress() {
    const bounds = sequence.getBoundingClientRect();
    const distance = sequence.offsetHeight - hero.offsetHeight;
    const scrolled = document.querySelector(".site-header").offsetHeight - bounds.top;
    return Math.max(0, Math.min(1, scrolled / Math.max(1, distance)));
  }
  hero.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    const bounds = hero.getBoundingClientRect();
    targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.74;
    targetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.43;
    tracking = true;
  });
  hero.addEventListener("pointerleave", () => { tracking = false; });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  }).observe(canvas);
  new ResizeObserver(schedule).observe(canvas);
  motion.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && visible) schedule();
  });
  canvas.addEventListener("webglcontextlost", () => {
    canvas.classList.remove("is-ready");
    sequence.classList.remove("has-mascot", "mascot-ready");
    aboutLink.hash = "#about";
    visible = false;
  });
  schedule();
})();
