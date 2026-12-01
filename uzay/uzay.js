(function () {
  "use strict";

  var body = document.body;
  var worldId = parseInt(body.getAttribute("data-world") || "0", 10) || 0;
  var canvas = document.getElementById("uzay-canvas");
  var videoEl = document.getElementById("cam-video");
  var engineEl = document.getElementById("engine-badge");
  var fpsEl = document.getElementById("fps-badge");
  var camBadgeEl = document.getElementById("cam-badge");
  var modeButtons = Array.prototype.slice.call(document.querySelectorAll("[data-view-mode]"));
  var camBtn = document.getElementById("btn-camera");
  var audioBtn = document.getElementById("btn-audio");
  var resetBtn = document.getElementById("btn-reset");
  var wSlider = document.getElementById("slider-w");
  var warpSlider = document.getElementById("slider-warp");

  var state = {
    viewMode: 0,
    yaw: 0.45,
    pitch: 0.25,
    dist: 4.3,
    wRot: 0.55,
    warp: 0.38,
    gyroX: 0.0,
    gyroY: 0.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
    pulseX: 0.0,
    pulseY: 0.0,
    pulseTime: -10.0,
    hasCam: false,
    audioOn: false,
    audioCtx: null,
    oscA: null,
    oscB: null,
    gainNode: null
  };

  function setStatus(el, txt) {
    if (el) {
      el.textContent = txt;
    }
  }

  function updateModeUI() {
    for (var i = 0; i < modeButtons.length; i++) {
      var btn = modeButtons[i];
      var m = parseInt(btn.getAttribute("data-view-mode") || "0", 10);
      btn.setAttribute("aria-pressed", m === state.viewMode ? "true" : "false");
    }
  }

  for (var i = 0; i < modeButtons.length; i++) {
    modeButtons[i].addEventListener("click", function (ev) {
      var m = parseInt(ev.currentTarget.getAttribute("data-view-mode") || "0", 10);
      state.viewMode = isNaN(m) ? 0 : m;
      updateModeUI();
    });
  }

  wSlider.addEventListener("input", function () {
    state.wRot = parseFloat(wSlider.value) || 0.0;
  });

  warpSlider.addEventListener("input", function () {
    state.warp = parseFloat(warpSlider.value) || 0.0;
  });

  resetBtn.addEventListener("click", function () {
    state.yaw = 0.45;
    state.pitch = 0.25;
    state.dist = 4.3;
    state.wRot = 0.55;
    state.warp = 0.38;
    state.viewMode = 0;
    wSlider.value = "0.55";
    warpSlider.value = "0.38";
    updateModeUI();
  });

  canvas.addEventListener("pointerdown", function (ev) {
    state.dragging = true;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    state.downX = ev.clientX;
    state.downY = ev.clientY;
    canvas.setPointerCapture(ev.pointerId);
  });

  canvas.addEventListener("pointermove", function (ev) {
    if (!state.dragging) {
      state.gyroX = ((ev.clientX / Math.max(1, window.innerWidth)) - 0.5) * 0.22;
      state.gyroY = ((ev.clientY / Math.max(1, window.innerHeight)) - 0.5) * 0.22;
      return;
    }
    var dx = ev.clientX - state.lastX;
    var dy = ev.clientY - state.lastY;
    state.yaw += dx * 0.0075;
    state.pitch = Math.max(-1.25, Math.min(1.25, state.pitch + dy * 0.0075));
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
  });

  canvas.addEventListener("pointerup", function (ev) {
    state.dragging = false;
    var moved = Math.hypot(ev.clientX - state.downX, ev.clientY - state.downY);
    if (moved < 6) {
      state.pulseX = (ev.clientX / Math.max(1, window.innerWidth)) * 2.0 - 1.0;
      state.pulseY = 1.0 - (ev.clientY / Math.max(1, window.innerHeight)) * 2.0;
      state.pulseTime = performance.now() * 0.001;
      if (state.audioOn && state.oscB) {
        state.oscB.frequency.setTargetAtTime(220.0 + worldId * 37.0 + Math.abs(state.pulseX) * 140.0, state.audioCtx.currentTime, 0.04);
      }
    }
  });

  canvas.addEventListener("wheel", function (ev) {
    ev.preventDefault();
    state.dist = Math.max(2.3, Math.min(7.5, state.dist + ev.deltaY * 0.0025));
  }, { passive: false });

  window.addEventListener("deviceorientation", function (ev) {
    if (typeof ev.gamma === "number" && typeof ev.beta === "number") {
      state.gyroX = Math.max(-0.4, Math.min(0.4, ev.gamma * 0.008));
      state.gyroY = Math.max(-0.4, Math.min(0.4, (ev.beta - 40.0) * 0.008));
    }
  });

  camBtn.addEventListener("click", function () {
    if (state.hasCam) {
      if (videoEl && videoEl.srcObject) {
        var tracks = videoEl.srcObject.getTracks();
        for (var k = 0; k < tracks.length; k++) {
          tracks[k].stop();
        }
        videoEl.srcObject = null;
      }
      state.hasCam = false;
      camBtn.setAttribute("aria-pressed", "false");
      setStatus(camBadgeEl, "Sentetik Derinlik");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus(camBadgeEl, "Kamera API Yok (Sentetik)");
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(function (stream) {
        videoEl.srcObject = stream;
        return videoEl.play();
      })
      .then(function () {
        state.hasCam = true;
        camBtn.setAttribute("aria-pressed", "true");
        setStatus(camBadgeEl, "Kamera GPU Fuzyon");
      })
      .catch(function () {
        state.hasCam = false;
        camBtn.setAttribute("aria-pressed", "false");
        setStatus(camBadgeEl, "Sentetik Alan (Kamera Kapali)");
      });
  });

  audioBtn.addEventListener("click", function () {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      return;
    }
    if (!state.audioCtx) {
      state.audioCtx = new AC();
      state.gainNode = state.audioCtx.createGain();
      state.gainNode.gain.value = 0.0;
      var pan = state.audioCtx.createStereoPanner ? state.audioCtx.createStereoPanner() : null;
      state.oscA = state.audioCtx.createOscillator();
      state.oscB = state.audioCtx.createOscillator();
      state.oscA.type = "sine";
      state.oscB.type = "triangle";
      state.oscA.frequency.value = 108.0 + worldId * 13.0;
      state.oscB.frequency.value = 162.0 + worldId * 19.0;
      state.oscA.connect(state.gainNode);
      if (pan) {
        state.oscB.connect(pan);
        pan.pan.value = 0.35;
        pan.connect(state.gainNode);
      } else {
        state.oscB.connect(state.gainNode);
      }
      state.gainNode.connect(state.audioCtx.destination);
      state.oscA.start();
      state.oscB.start();
    }
    state.audioOn = !state.audioOn;
    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume();
    }
    state.gainNode.gain.setTargetAtTime(state.audioOn ? 0.045 : 0.0, state.audioCtx.currentTime, 0.08);
    audioBtn.setAttribute("aria-pressed", state.audioOn ? "true" : "false");
  });

  var VERT_SRC = [
    "#version 300 es",
    "precision highp float;",
    "out vec2 vUv;",
    "void main() {",
    "  vec2 pos[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));",
    "  vec2 p = pos[gl_VertexID];",
    "  vUv = p * 0.5 + 0.5;",
    "  gl_Position = vec4(p, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 fragColor;",
    "uniform vec2 uRes;",
    "uniform float uTime;",
    "uniform vec2 uRot;",
    "uniform float uDist;",
    "uniform float uWRot;",
    "uniform float uWarp;",
    "uniform int uWorld;",
    "uniform int uViewMode;",
    "uniform vec3 uPulse;",
    "uniform float uHasCam;",
    "uniform sampler2D uCamTex;",
    "",
    "mat2 rot2(float a) {",
    "  float c = cos(a);",
    "  float s = sin(a);",
    "  return mat2(c, -s, s, c);",
    "}",
    "",
    "float smin(float a, float b, float k) {",
    "  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);",
    "  return mix(b, a, h) - k * h * (1.0 - h);",
    "}",
    "",
    "vec3 spectral12(float x) {",
    "  float t = fract(x) * 12.0;",
    "  vec3 c0 = vec3(0.94, 0.27, 0.27);",
    "  vec3 c1 = vec3(0.98, 0.45, 0.09);",
    "  vec3 c2 = vec3(0.96, 0.62, 0.04);",
    "  vec3 c3 = vec3(0.92, 0.70, 0.03);",
    "  vec3 c4 = vec3(0.52, 0.80, 0.09);",
    "  vec3 c5 = vec3(0.13, 0.77, 0.37);",
    "  vec3 c6 = vec3(0.08, 0.72, 0.65);",
    "  vec3 c7 = vec3(0.02, 0.71, 0.83);",
    "  vec3 c8 = vec3(0.23, 0.51, 0.96);",
    "  vec3 c9 = vec3(0.39, 0.40, 0.95);",
    "  vec3 c10 = vec3(0.58, 0.20, 0.92);",
    "  vec3 c11 = vec3(0.93, 0.28, 0.60);",
    "  int idx = int(floor(t));",
    "  float f = fract(t);",
    "  if (idx == 0) return mix(c0, c1, f);",
    "  if (idx == 1) return mix(c1, c2, f);",
    "  if (idx == 2) return mix(c2, c3, f);",
    "  if (idx == 3) return mix(c3, c4, f);",
    "  if (idx == 4) return mix(c4, c5, f);",
    "  if (idx == 5) return mix(c5, c6, f);",
    "  if (idx == 6) return mix(c6, c7, f);",
    "  if (idx == 7) return mix(c7, c8, f);",
    "  if (idx == 8) return mix(c8, c9, f);",
    "  if (idx == 9) return mix(c9, c10, f);",
    "  if (idx == 10) return mix(c10, c11, f);",
    "  return mix(c11, c0, f);",
    "}",
    "",
    "float sdBox(vec3 p, vec3 b) {",
    "  vec3 q = abs(p) - b;",
    "  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);",
    "}",
    "",
    "float sdOcta(vec3 p, float s) {",
    "  p = abs(p);",
    "  return (p.x + p.y + p.z - s) * 0.57735;",
    "}",
    "",
    "float sdTorus(vec3 p, vec2 t) {",
    "  vec2 q = vec2(length(p.xz) - t.x, p.y);",
    "  return length(q) - t.y;",
    "}",
    "",
    "float sdWorld(vec3 p, float t) {",
    "  vec4 p4 = vec4(p, sin(length(p) * 1.4 - t * 1.1) * uWRot);",
    "  p4.xw *= rot2(t * 0.32 + uWRot * 1.6);",
    "  p4.yw *= rot2(t * 0.21 - uWRot * 1.1);",
    "  vec3 q = p4.xyz / (1.0 + 0.14 * abs(p4.w));",
    "  q += uWarp * 0.12 * sin(q.yzx * 4.5 + t * 1.8);",
    "  float d = 10.0;",
    "  if (uWorld == 0) {",
    "    float dome = abs(length(q) - 1.15) - 0.08;",
    "    float cage = abs(sin(q.x * 6.0) * sin(q.y * 6.0) * sin(q.z * 6.0)) - 0.12;",
    "    d = smin(max(dome, cage), sdOcta(q, 0.72), 0.22);",
    "  } else if (uWorld == 1) {",
    "    vec3 z = q;",
    "    float b1 = sdBox(z, vec3(1.15, 0.22, 1.15));",
    "    float b2 = sdBox(z - vec3(0.0, 0.34, 0.0), vec3(0.82, 0.22, 0.82));",
    "    float b3 = sdBox(z - vec3(0.0, 0.68, 0.0), vec3(0.48, 0.22, 0.48));",
    "    d = smin(smin(b1, b2, 0.08), smin(b3, length(z - vec3(0.0, 1.05, 0.0)) - 0.24, 0.14), 0.08);",
    "  } else if (uWorld == 2) {",
    "    vec3 m = q;",
    "    float bridge = sdTorus(m.xzy, vec2(1.15, 0.11));",
    "    float twinA = sdBox(m - vec3(-0.65, 0.0, 0.0), vec3(0.14, 0.88, 0.14));",
    "    float twinB = sdBox(m - vec3(0.65, 0.0, 0.0), vec3(0.14, 0.88, 0.14));",
    "    d = smin(bridge, min(twinA, twinB), 0.26);",
    "  } else if (uWorld == 3) {",
    "    float obelisk = sdBox(q, vec3(0.28, 1.12, 0.28)) - 0.04;",
    "    float r1 = sdTorus(q, vec2(1.05, 0.07));",
    "    float r2 = sdTorus(vec3(q.x, q.z, q.y), vec2(0.82, 0.06));",
    "    d = smin(obelisk, min(r1, r2), 0.18);",
    "  } else if (uWorld == 4) {",
    "    vec3 rep = q;",
    "    rep.xz = mod(rep.xz + 0.75, 1.5) - 0.75;",
    "    float towers = sdBox(rep, vec3(0.22, 0.95, 0.22));",
    "    float prism = sdOcta(q, 0.92);",
    "    d = smin(prism, max(length(q) - 1.45, towers), 0.18);",
    "  } else if (uWorld == 5) {",
    "    float s1 = length(q - vec3(0.55 * sin(t), 0.35 * cos(t * 1.2), 0.0)) - 0.56;",
    "    float s2 = length(q + vec3(0.55 * cos(t * 0.9), 0.35 * sin(t), 0.2)) - 0.52;",
    "    float tri = sdOcta(q, 0.95);",
    "    d = smin(tri, smin(s1, s2, 0.35), 0.25);",
    "  } else if (uWorld == 6) {",
    "    float t1 = sdTorus(q, vec2(0.95, 0.26));",
    "    float t2 = sdTorus(q.xzy, vec2(0.95, 0.18));",
    "    d = smin(t1, t2, 0.28);",
    "  } else if (uWorld == 7) {",
    "    float core = sdBox(q, vec3(0.68, 0.88, 0.42)) - 0.12;",
    "    float rib = abs(sin(q.y * 12.0)) * 0.06;",
    "    d = smin(core + rib, sdTorus(q.xzy, vec2(1.05, 0.10)), 0.16);",
    "  } else if (uWorld == 8) {",
    "    vec3 v = abs(q);",
    "    float visor = sdBox(v - vec3(0.32, 0.0, 0.0), vec3(0.45, 0.28, 0.24)) - 0.08;",
    "    float lockRing = sdTorus(q.xzy, vec2(1.12, 0.05));",
    "    d = min(visor, lockRing);",
    "  } else {",
    "    float coreS = length(q) - 0.88;",
    "    float shell = abs(coreS) - 0.07;",
    "    float bands = sin(q.x * 7.0) * sin(q.y * 7.0) * 0.06;",
    "    d = smin(shell + bands, sdOcta(q, 0.65), 0.22);",
    "  }",
    "  return d * 0.82;",
    "}",
    "",
    "vec3 calcNormal(vec3 p, float t) {",
    "  vec2 e = vec2(0.0025, -0.0025);",
    "  return normalize(",
    "    e.xyy * sdWorld(p + e.xyy, t) +",
    "    e.yyx * sdWorld(p + e.yyx, t) +",
    "    e.yxy * sdWorld(p + e.yxy, t) +",
    "    e.xxx * sdWorld(p + e.xxx, t)",
    "  );",
    "}",
    "",
    "vec3 renderRay(vec2 uvScreen, float eyeShift) {",
    "  vec2 uv = (uvScreen - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);",
    "  vec3 ro = vec3(eyeShift, 0.0, -uDist);",
    "  ro.yz *= rot2(uRot.y + 0.0);",
    "  ro.xz *= rot2(uRot.x);",
    "  vec3 ta = vec3(0.0, 0.0, 0.0);",
    "  vec3 fw = normalize(ta - ro);",
    "  vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw));",
    "  vec3 up = cross(fw, rt);",
    "  vec3 rd = normalize(fw + uv.x * rt + uv.y * up);",
    "",
    "  vec3 bg = vec3(0.02, 0.03, 0.06) + 0.08 * spectral12(uv.y * 0.35 + uTime * 0.04 + float(uWorld) * 0.08);",
    "  if (uHasCam > 0.5) {",
    "    vec2 cuv = vec2(uvScreen.x, 1.0 - uvScreen.y);",
    "    vec2 px = vec2(1.5) / max(uRes, vec2(1.0));",
    "    vec3 camC = texture(uCamTex, cuv).rgb;",
    "    vec3 camR = texture(uCamTex, cuv + vec2(px.x, 0.0)).rgb;",
    "    vec3 camU = texture(uCamTex, cuv + vec2(0.0, px.y)).rgb;",
    "    float edge = length(camC - camR) + length(camC - camU);",
    "    bg = mix(camC * 0.72, spectral12(cuv.x + uTime * 0.12), clamp(edge * 2.6, 0.0, 0.85));",
    "  }",
    "",
    "  float td = 0.0;",
    "  float glow = 0.0;",
    "  bool hit = false;",
    "  for (int i = 0; i < 64; i++) {",
    "    vec3 p = ro + rd * td;",
    "    float d = sdWorld(p, uTime);",
    "    glow += 0.018 / (0.04 + abs(d));",
    "    if (d < 0.0025) {",
    "      hit = true;",
    "      break;",
    "    }",
    "    if (td > 10.5) {",
    "      break;",
    "    }",
    "    td += d;",
    "  }",
    "",
    "  vec3 col = bg + spectral12(glow * 0.05 + float(uWorld) * 0.09) * glow * 0.035;",
    "  if (hit) {",
    "    vec3 p = ro + rd * td;",
    "    vec3 n = calcNormal(p, uTime);",
    "    vec3 ld = normalize(vec3(0.7, 0.9, -0.6));",
    "    float diff = max(dot(n, ld), 0.0);",
    "    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);",
    "    vec3 baseSpec = spectral12(dot(n, vec3(0.3, 0.6, 0.4)) + length(p) * 0.3 + float(uWorld) * 0.09);",
    "    col = baseSpec * (0.22 + diff * 0.85) + fres * spectral12(uTime * 0.15 + fres) * 1.15;",
    "    if (uViewMode == 3) {",
    "      float tomo = abs(fract(p.y * 5.0 - uTime * 0.6) - 0.5);",
    "      float line = smoothstep(0.08, 0.01, tomo);",
    "      col = mix(col * 0.35, spectral12(p.y * 0.35 + uTime * 0.1) * 1.6, line);",
    "    }",
    "  }",
    "",
    "  float age = uTime - uPulse.z;",
    "  if (age >= 0.0 && age < 2.0) {",
    "    vec2 pDiff = (uvScreen * 2.0 - 1.0) - uPulse.xy;",
    "    pDiff.x *= uRes.x / max(1.0, uRes.y);",
    "    float ring = exp(-abs(length(pDiff) - age * 0.95) * 28.0) * (1.0 - age * 0.5);",
    "    col += spectral12(age * 0.6 + float(uWorld) * 0.1) * ring * 1.25;",
    "  }",
    "  return col;",
    "}",
    "",
    "void main() {",
    "  vec3 col = vec3(0.0);",
    "  if (uViewMode == 1) {",
    "    float halfX = fract(vUv.x * 2.0);",
    "    float eye = vUv.x < 0.5 ? -0.14 : 0.14;",
    "    col = renderRay(vec2(halfX, vUv.y), eye);",
    "    float divider = smoothstep(0.004, 0.001, abs(vUv.x - 0.5));",
    "    col = mix(col, vec3(0.85, 0.92, 1.0), divider);",
    "  } else if (uViewMode == 2) {",
    "    vec3 leftEye = renderRay(vUv, -0.11);",
    "    vec3 rightEye = renderRay(vUv, 0.11);",
    "    col = vec3(leftEye.r, rightEye.g, rightEye.b);",
    "  } else {",
    "    col = renderRay(vUv, 0.0);",
    "  }",
    "  col = pow(clamp(col, 0.0, 1.5), vec3(0.88));",
    "  fragColor = vec4(col, 1.0);",
    "}"
  ].join("\n");

  function startCanvas2DFallback(reasonText) {
    setStatus(engineEl, "Canvas2D Yedek (" + reasonText + ")");
    var ctx = canvas.getContext("2d");
    var palette = [
      "#ef4444", "#f97316", "#f59e0b", "#eab308",
      "#84cc16", "#22c55e", "#14b8a6", "#06b6d4",
      "#3b82f6", "#6366f1", "#9334ea", "#ec4899"
    ];
    var frames = 0;
    var lastFpsTime = performance.now();

    function draw2D(nowMs) {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.floor(window.innerWidth * dpr);
      var h = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      var t = nowMs * 0.001;
      ctx.fillStyle = "#05070e";
      ctx.fillRect(0, 0, w, h);
      var cx = w * 0.5;
      var cy = h * 0.5;
      var rad = Math.min(w, h) * (0.28 / Math.max(0.5, state.dist * 0.25));

      for (var b = 0; b < 12; b++) {
        ctx.strokeStyle = palette[(b + worldId) % 12];
        ctx.lineWidth = 2.0 * dpr;
        ctx.beginPath();
        for (var a = 0; a <= 48; a++) {
          var th = (a / 48.0) * Math.PI * 2.0;
          var x4 = Math.cos(th + b * 0.26 + t * 0.4 + state.yaw);
          var y4 = Math.sin(th * (2 + (worldId % 3)) + state.wRot * 2.0 + t * 0.3);
          var z4 = Math.sin(th + b * 0.52 + state.pitch);
          var scale = 1.0 / (2.1 - z4 * 0.45);
          var px = cx + x4 * rad * scale;
          var py = cy + y4 * rad * scale * 0.65;
          if (a === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }

      frames++;
      if (nowMs - lastFpsTime >= 500) {
        setStatus(fpsEl, Math.round((frames * 1000) / (nowMs - lastFpsTime)) + " FPS");
        frames = 0;
        lastFpsTime = nowMs;
      }
      requestAnimationFrame(draw2D);
    }
    requestAnimationFrame(draw2D);
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var msg = gl.getShaderInfoLog(sh) || "shader_error";
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  function startWebGL2() {
    var gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
    if (!gl) {
      startCanvas2DFallback("WebGL2 Yok");
      return;
    }
    var prog;
    try {
      var vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      var fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "link_error");
      }
    } catch (err) {
      console.error("GLSL error:", err);
      startCanvas2DFallback("Shader");
      return;
    }

    setStatus(engineEl, "WebGL2 4B GPU");
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    var camTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, camTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 14, 28, 255]));

    var locs = {
      res: gl.getUniformLocation(prog, "uRes"),
      time: gl.getUniformLocation(prog, "uTime"),
      rot: gl.getUniformLocation(prog, "uRot"),
      dist: gl.getUniformLocation(prog, "uDist"),
      wRot: gl.getUniformLocation(prog, "uWRot"),
      warp: gl.getUniformLocation(prog, "uWarp"),
      world: gl.getUniformLocation(prog, "uWorld"),
      viewMode: gl.getUniformLocation(prog, "uViewMode"),
      pulse: gl.getUniformLocation(prog, "uPulse"),
      hasCam: gl.getUniformLocation(prog, "uHasCam"),
      camTex: gl.getUniformLocation(prog, "uCamTex")
    };

    var frames = 0;
    var lastFpsTime = performance.now();

    function frame(nowMs) {
      var dpr = Math.min(1.5, window.devicePixelRatio || 1);
      var w = Math.max(2, Math.floor(window.innerWidth * dpr));
      var h = Math.max(2, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      gl.viewport(0, 0, w, h);
      gl.useProgram(prog);
      gl.uniform2f(locs.res, w, h);
      gl.uniform1f(locs.time, nowMs * 0.001);
      gl.uniform2f(locs.rot, state.yaw + state.gyroX, state.pitch + state.gyroY);
      gl.uniform1f(locs.dist, state.dist);
      gl.uniform1f(locs.wRot, state.wRot);
      gl.uniform1f(locs.warp, state.warp);
      gl.uniform1i(locs.world, worldId);
      gl.uniform1i(locs.viewMode, state.viewMode);
      gl.uniform3f(locs.pulse, state.pulseX, state.pulseY, state.pulseTime);

      if (state.hasCam && videoEl.readyState >= 2) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, camTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
        gl.uniform1f(locs.hasCam, 1.0);
        gl.uniform1i(locs.camTex, 0);
      } else {
        gl.uniform1f(locs.hasCam, 0.0);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      frames++;
      if (nowMs - lastFpsTime >= 500) {
        setStatus(fpsEl, Math.round((frames * 1000) / (nowMs - lastFpsTime)) + " FPS");
        frames = 0;
        lastFpsTime = nowMs;
      }
      requestAnimationFrame(frame);
    }

    updateModeUI();
    requestAnimationFrame(frame);
  }

  startWebGL2();
})();
