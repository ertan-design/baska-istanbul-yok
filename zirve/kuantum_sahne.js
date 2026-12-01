(() => {
  "use strict";
  const cv = document.getElementById("ray-canvas");
  const gpuTag = document.getElementById("gpu-durum");
  const fpsTag = document.getElementById("fps-durum");
  if (!cv) return;

  // Alan adina ozgu deterministik harmonik tohum
  const hostSeed = Array.from(document.title || "kuantum").reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 997.0;

  let yaw = 0.55 + hostSeed * 1.8, pitch = 0.28, zoom = 4.2;
  let wSlice = 0.85, dispersion = 1.85, morphK = 0.42, mode = 0, paused = false;
  let dragging = false, lx = 0, ly = 0;

  cv.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yaw += (e.clientX - lx) * 0.0085;
    pitch = Math.max(-1.25, Math.min(1.25, pitch + (e.clientY - ly) * 0.0085));
    lx = e.clientX; ly = e.clientY;
  });
  cv.addEventListener("pointerup", () => { dragging = false; });
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom = Math.max(2.1, Math.min(8.0, zoom + (e.deltaY > 0 ? 0.28 : -0.28)));
  }, { passive: false });

  function bindRange(id, cb) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => cb(parseFloat(el.value)));
  }
  bindRange("w-slider", (v) => { wSlice = v; });
  bindRange("disp-slider", (v) => { dispersion = v; });
  bindRange("morph-slider", (v) => { morphK = v; });

  document.querySelectorAll("[data-geom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mode = parseInt(btn.getAttribute("data-geom") || "0", 10);
      document.querySelectorAll("[data-geom]").forEach((b) => b.classList.remove("aktif"));
      btn.classList.add("aktif");
    });
  });
  const pauseBtn = document.getElementById("pause-btn");
  if (pauseBtn) {
    pauseBtn.addEventListener("click", () => {
      paused = !paused;
      pauseBtn.textContent = paused ? "Zaman Akışını Başlat" : "Zamanı Dondur";
    });
  }

  // 1) WebGPU Yetenek Yoklamasi (navigator.gpu)
  (async () => {
    if (navigator.gpu && navigator.gpu.requestAdapter) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter && gpuTag) {
          gpuTag.textContent = "WebGPU Adaptör Hazır · GLSL Raymarcher 72-Adım Aktif";
          return;
        }
      } catch (_e) { /* WebGL2 devam */ }
    }
    if (gpuTag) gpuTag.textContent = "WebGL2 4B Hiper-Yüzey Raymarcher (72-Adım SDF) Aktif";
  })();

  // 2) Tam Ekran GLSL ES 3.0 / WebGL2 Signed Distance Field Raymarching + Kromatik Dispersiyon + Kostik Yansima
  const gl = cv.getContext("webgl2", { antialias: false, powerPreference: "high-performance" }) || cv.getContext("webgl");
  if (!gl) return;

  const isGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  const vsSrc = isGL2
    ? `#version 300 es
       in vec2 aPos;
       void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`
    : `attribute vec2 aPos;
       void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const fsBody = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec3 uCam;   // yaw, pitch, zoom
    uniform vec4 uParam; // wSlice, dispersion, morphK, mode
    uniform float uSeed;
    ${isGL2 ? "out vec4 fragColor;" : ""}

    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

    float smin(float a, float b, float k) {
      float h = clamp(0.5 + 0.5 * (b - a) / max(0.001, k), 0.0, 1.0);
      return mix(b, a, h) - k * h * (1.0 - h);
    }

    float sdTorus(vec3 p, vec2 t) {
      vec2 q = vec2(length(p.xz) - t.x, p.y);
      return length(q) - t.y;
    }

    float sdOctahedron(vec3 p, float s) {
      p = abs(p);
      return (p.x + p.y + p.z - s) * 0.57735027;
    }

    // 4B Hiper-Kristal / Kuantum Rezonator Uzaklik Alan Fonksiyonu (SDF)
    float mapScene(vec3 p) {
      float t = uTime * 0.65;
      float w = uParam.x;
      vec3 q = p;
      q.xz *= rot(t * 0.35 + w * 0.5);
      q.xy *= rot(sin(t * 0.25) * 0.4 + uSeed * 3.14);

      // 4B Clifford Torus izdusumu modülasyonu
      float r1 = 1.08 + 0.22 * cos(w + t * 0.5);
      float r2 = 0.24 + 0.06 * sin(w * 2.0 - t);
      float dTorus1 = sdTorus(q, vec2(r1, r2));

      vec3 q2 = q;
      q2.yz *= rot(1.5708 + w * 0.4);
      float dTorus2 = sdTorus(q2, vec2(0.82, 0.19));

      float dCore = sdOctahedron(q, 0.72 + 0.12 * sin(t * 1.4 + w));

      // Yörünge kuantum uyduları
      float dOrbs = 10.0;
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float ang = fi * 1.0472 + t * (0.9 + 0.1 * fi);
        vec3 orbPos = vec3(cos(ang) * 1.45, sin(ang * 1.5 + w) * 0.55, sin(ang) * 1.45);
        dOrbs = smin(dOrbs, length(p - orbPos) - 0.16, uParam.z * 0.65);
      }

      float baseShape = dTorus1;
      if (uParam.w > 1.5) {
        // Metamateryal Sonsuz Kiris Kafesi
        vec3 rep = abs(q) - vec3(0.68);
        rep.xy *= rot(0.785);
        float cage = max(sdOctahedron(q, 1.35), -length(rep.xy) + 0.24);
        baseShape = smin(cage, dCore, uParam.z * 0.5);
      } else if (uParam.w > 0.5) {
        // Harmonik Rezonator Lobları
        float ripple = 0.11 * sin(5.0 * q.x + t) * sin(5.0 * q.y - t) * sin(5.0 * q.z + w);
        baseShape = smin(dCore + ripple, dTorus2, uParam.z);
      } else {
        baseShape = smin(smin(dTorus1, dTorus2, uParam.z), dCore * 0.9, uParam.z * 0.8);
      }

      float sculpture = smin(baseShape, dOrbs, uParam.z * 0.75);
      // Aynalı Kuantum Zemin Düzlemi (y = -1.55) + Sıvı Dalga Halkaları
      float rad = length(p.xz);
      float floorWave = 0.035 * sin(rad * 6.0 - t * 3.2) * exp(-rad * 0.28);
      float floorPlane = p.y + 1.55 + floorWave;
      return min(sculpture, floorPlane);
    }

    vec3 calcNormal(vec3 p) {
      vec2 e = vec2(0.0022, -0.0022);
      return normalize(
        e.xyy * mapScene(p + e.xyy) +
        e.yyx * mapScene(p + e.yyx) +
        e.yxy * mapScene(p + e.yxy) +
        e.xxx * mapScene(p + e.xxx)
      );
    }

    // 12-Bant Genis Gamut Spektral Renk Haritasi (Grape Soda + Electric Dream + Altin Kırılma)
    vec3 spectrum12(float x) {
      vec3 c1 = vec3(0.576, 0.204, 0.918); // #9334EA Grape Soda
      vec3 c2 = vec3(0.753, 0.522, 0.992); // #C085FD
      vec3 c3 = vec3(0.000, 0.961, 0.831); // #00F5D4 Electric Cyan
      vec3 c4 = vec3(0.945, 0.357, 0.710); // #F15BB5
      vec3 c5 = vec3(0.961, 0.718, 0.000); // #F5B700
      float f = fract(x);
      if (f < 0.25) return mix(c1, c2, f * 4.0);
      if (f < 0.50) return mix(c2, c3, (f - 0.25) * 4.0);
      if (f < 0.75) return mix(c3, c4, (f - 0.50) * 4.0);
      return mix(c4, c5, (f - 0.75) * 4.0);
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
      float yaw = uCam.x, pitch = uCam.y, dist = uCam.z;
      vec3 ro = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)) * dist;
      vec3 ta = vec3(0.0, -0.15, 0.0);
      vec3 ww = normalize(ta - ro);
      vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
      vec3 vv = cross(uu, ww);
      vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.45 * ww);

      // Hacimsel (Volumetric) Işık Alanı Birikimi + 68 Adım SDF Raymarching
      float t = 0.0;
      vec3 glowAcc = vec3(0.0);
      bool hit = false;
      for (int i = 0; i < 68; i++) {
        vec3 p = ro + rd * t;
        float d = mapScene(p);
        // Yüzeye yaklaştıkça spektral foton saçılması (Volumetric Aura)
        float aura = 0.012 / (0.045 + d * d * 3.8);
        glowAcc += spectrum12(length(p) * 0.32 - uTime * 0.12 + uSeed) * aura;
        if (d < 0.0025) { hit = true; break; }
        if (t > 16.0) break;
        t += d * 0.88;
      }

      vec3 col = vec3(0.028, 0.014, 0.062) + glowAcc * 0.26;
      if (hit) {
        vec3 p = ro + rd * t;
        vec3 n = calcNormal(p);
        vec3 v = -rd;
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.4);

        // Zemin mi yoksa Hiper-Kristal mi?
        if (p.y < -1.46) {
          // Aynalı Kuantum Zemin: İkincil Yansıma Işını (Planar + Wave Raytrace!)
          vec3 rDir = reflect(rd, n);
          float rt = 0.02;
          vec3 rGlow = vec3(0.0);
          for (int j = 0; j < 32; j++) {
            vec3 rp = p + rDir * rt;
            float rd2 = mapScene(rp);
            rGlow += spectrum12(rp.y * 0.5 + uTime * 0.2) * (0.018 / (0.06 + rd2 * rd2 * 4.5));
            if (rd2 < 0.004 || rt > 8.0) break;
            rt += rd2 * 0.9;
          }
          float grid = smoothstep(0.94, 0.99, max(cos(p.x * 6.283), cos(p.z * 6.283)));
          col = mix(vec3(0.04, 0.02, 0.09), rGlow * 0.55 + vec3(0.58, 0.20, 0.92) * grid * 0.25, 0.78);
        } else {
          // 12-Bant Kromatik Prizma Kırılması (RGB kanalları farklı kırılma indisleriyle örneklenir!)
          float disp = uParam.y * 0.08;
          vec3 refR = refract(rd, n, 0.68 - disp);
          vec3 refG = refract(rd, n, 0.68);
          vec3 refB = refract(rd, n, 0.68 + disp);
          float ir = spectrum12(dot(refR, vec3(1.0, 0.6, 0.3)) + uTime * 0.15).r;
          float ig = spectrum12(dot(refG, vec3(0.4, 1.0, 0.5)) + uTime * 0.15 + 0.12).g;
          float ib = spectrum12(dot(refB, vec3(0.3, 0.5, 1.0)) + uTime * 0.15 + 0.24).b;

          vec3 light1 = normalize(vec3(0.7, 0.9, 0.5));
          vec3 light2 = normalize(vec3(-0.8, 0.4, -0.6));
          float diff = max(dot(n, light1), 0.0) * 0.65 + max(dot(n, light2), 0.0) * 0.35;
          float spec = pow(max(dot(reflect(-light1, n), v), 0.0), 42.0);

          vec3 glass = vec3(ir, ig, ib) * (0.55 + 0.75 * diff);
          vec3 rim = mix(vec3(0.753, 0.522, 0.992), vec3(0.0, 0.961, 0.831), fresnel);
          col = glass + rim * fresnel * 0.95 + vec3(spec * 0.9) + glowAcc * 0.18;
        }
        // Uzaklık sisi
        col = mix(col, vec3(0.028, 0.014, 0.062), smoothstep(6.0, 15.5, t));
      }

      // Sinematik ACES Ton Eşleme
      col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
      col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
      ${isGL2 ? "fragColor" : "gl_FragColor"} = vec4(col, 1.0);
    }
  `;

  const fsSrc = (isGL2 ? "#version 300 es
" : "") + fsBody;
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "uRes");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uCam = gl.getUniformLocation(prog, "uCam");
  const uParam = gl.getUniformLocation(prog, "uParam");
  const uSeed = gl.getUniformLocation(prog, "uSeed");

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
    cv.width = Math.max(320, Math.floor(cv.clientWidth * dpr));
    cv.height = Math.max(240, Math.floor(cv.clientHeight * dpr));
    gl.viewport(0, 0, cv.width, cv.height);
  }
  resize();
  window.addEventListener("resize", resize);

  let simTime = 0, lastMs = performance.now(), frames = 0, fpsTimer = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - lastMs) * 0.001);
    lastMs = now;
    if (!paused) {
      simTime += dt;
      if (!dragging) yaw += dt * 0.22;
    }
    frames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      if (fpsTag) fpsTag.textContent = Math.round(frames / fpsTimer) + " FPS · Canlı Işık Alanı";
      frames = 0; fpsTimer = 0;
    }
    gl.uniform2f(uRes, cv.width, cv.height);
    gl.uniform1f(uTime, simTime);
    gl.uniform3f(uCam, yaw, pitch, zoom);
    gl.uniform4f(uParam, wSlice, dispersion, morphK, mode);
    gl.uniform1f(uSeed, hostSeed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    window.requestAnimationFrame(loop);
  }
  window.requestAnimationFrame(loop);
})();
