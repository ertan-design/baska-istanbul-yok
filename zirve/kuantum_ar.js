(() => {
  "use strict";
  const cv = document.getElementById("holodeck-canvas");
  const xrBtn = document.getElementById("xr-baslat-btn");
  const xrBadge = document.getElementById("xr-durum");
  const audioBtn = document.getElementById("ses-btn");
  if (!cv) return;

  let headX = 0, headY = 0, targetX = 0, targetY = 0;
  let depthGain = 1.35, fringeGain = 0.65;
  let audioCtx = null, oscL = null, oscR = null, panNode = null;

  // 1) WebXR immersive-ar Yoklama ve Baslatma
  let xrSupported = false;
  (async () => {
    if (navigator.xr && navigator.xr.isSessionSupported) {
      try {
        xrSupported = await navigator.xr.isSessionSupported("immersive-ar");
      } catch (_e) { xrSupported = false; }
    }
    if (xrBadge) {
      xrBadge.textContent = xrSupported
        ? "WebXR immersive-ar Hazır + Off-Axis Holodeck Aktif"
        : "Holodeck Off-Axis Derinlik Portalı Aktif (Kamerasız 3B Paralaks)";
    }
    if (xrBtn && !xrSupported) {
      xrBtn.textContent = "Holodeck Tam-Derinlik Kalibrasyonu (Sıfırla)";
    }
  })();

  if (xrBtn) {
    xrBtn.addEventListener("click", async () => {
      if (xrSupported && navigator.xr) {
        try {
          const session = await navigator.xr.requestSession("immersive-ar", { optionalFeatures: ["local-floor", "hit-test"] });
          if (xrBadge) xrBadge.textContent = "WebXR Uzamsal Oturum Açık";
          session.addEventListener("end", () => { if (xrBadge) xrBadge.textContent = "WebXR Oturumu Kapandı · Holodeck Aktif"; });
        } catch (err) {
          if (xrBadge) xrBadge.textContent = "Holodeck Pencere Paralaks Modu Aktif";
        }
      } else {
        targetX = 0; targetY = 0;
      }
    });
  }

  // 2) Bas/Imlec ve Jiroskop (DeviceOrientation) Paralaks Girisi
  window.addEventListener("pointermove", (e) => {
    targetX = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 2.0;
    targetY = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * 2.0;
    if (panNode && audioCtx) {
      panNode.pan.setTargetAtTime(Math.max(-1, Math.min(1, targetX)), audioCtx.currentTime, 0.05);
    }
  });
  window.addEventListener("deviceorientation", (e) => {
    if (e.gamma !== null && e.beta !== null) {
      targetX = Math.max(-1.2, Math.min(1.2, e.gamma / 30.0));
      targetY = Math.max(-1.2, Math.min(1.2, (e.beta - 45.0) / 30.0));
    }
  });

  const dSlider = document.getElementById("derinlik-slider");
  if (dSlider) dSlider.addEventListener("input", () => { depthGain = parseFloat(dSlider.value); });
  const fSlider = document.getElementById("girisim-slider");
  if (fSlider) fSlider.addEventListener("input", () => { fringeGain = parseFloat(fSlider.value); });

  // 3) Binaural Uzamsal Akustik Rezonans (Web Audio API — %100 Cihaz-Ici)
  if (audioBtn) {
    audioBtn.addEventListener("click", () => {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
        const gain = audioCtx.createGain();
        gain.gain.value = 0.06;
        panNode = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
        oscL = audioCtx.createOscillator();
        oscR = audioCtx.createOscillator();
        oscL.type = "sine"; oscL.frequency.value = 174.0;
        oscR.type = "triangle"; oscR.frequency.value = 178.5; // 4.5Hz teta binaural vuru
        oscL.connect(gain); oscR.connect(gain);
        if (panNode) { gain.connect(panNode); panNode.connect(audioCtx.destination); }
        else { gain.connect(audioCtx.destination); }
        oscL.start(); oscR.start();
        audioBtn.textContent = "Uzamsal Sesi Kapat (Binaural Aktif)";
        audioBtn.classList.add("aktif");
      } else {
        audioCtx.close();
        audioCtx = null;
        audioBtn.textContent = "Uzamsal Akustik Rezonansı Aç";
        audioBtn.classList.remove("aktif");
      }
    });
  }

  // 4) Off-Axis Anamorphic Holodeck Tunnel + Floating Volumetric Portals Shader (WebGL2/WebGL)
  const gl = cv.getContext("webgl2") || cv.getContext("webgl");
  if (!gl) return;
  const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}";
  const fs = `
    precision highp float;
    uniform vec2 uR;
    uniform float uT;
    uniform vec2 uHead;
    uniform vec2 uOpt; // depthGain, fringeGain
    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5 * uR) / min(uR.x, uR.y);
      // Off-Axis Anamorfik Pencere Kaydirmasi: bakis acisina gore derinlik katmanlari gercek cam arkasi gibi kayar!
      vec3 col = vec3(0.02, 0.01, 0.05);
      for (int layer = 1; layer <= 9; layer++) {
        float fl = float(layer);
        float zDepth = fl * 0.55;
        vec2 p = uv * (1.0 + zDepth * 0.65) - uHead * (zDepth * 0.22 * uOpt.x);

        // Holodeck Odası Çerçeve Kirişleri
        vec2 box = abs(p);
        float frame = abs(max(box.x * 0.78, box.y) - 0.68);
        float glowFrame = 0.0045 / (0.002 + frame * frame * 6.0);

        // Yüzen Kuantum Halka ve Hologram Düğümleri
        float ang = atan(p.y, p.x);
        float rad = length(p);
        float ring = abs(rad - (0.28 + 0.06 * sin(uT * 1.4 + fl)) + 0.02 * cos(ang * 6.0 - uT * 2.0));
        float glowRing = (layer == 3 || layer == 6) ? (0.005 / (0.003 + ring * ring * 9.0)) : 0.0;

        // Holografik Girişim Saçakları (Interference Fringes)
        float fringe = 0.5 + 0.5 * sin((p.x * 28.0 + p.y * 22.0) + uT * 3.0 + fl);
        vec3 layerCol = mix(vec3(0.576, 0.204, 0.918), vec3(0.0, 0.961, 0.831), fl / 9.0);
        layerCol = mix(layerCol, vec3(0.945, 0.357, 0.710), fringe * uOpt.y * 0.45);

        float atten = exp(-fl * 0.16);
        col += layerCol * (glowFrame + glowRing) * atten;
      }
      // Merkezdeki Yuzen 4B Isik Cekirdegi
      vec2 coreP = uv - uHead * 0.06 * uOpt.x;
      float coreD = length(coreP);
      col += vec3(0.95, 0.88, 1.0) * (0.018 / (0.012 + coreD * coreD * 12.0));
      col = pow(clamp(col, 0.0, 1.0), vec3(0.82));
      gl_FragColor = vec4(col, 1.0);
    }
  `;
  function mk(t, s) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
  const pr = gl.createProgram();
  gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, "uR"), uT = gl.getUniformLocation(pr, "uT"), uHead = gl.getUniformLocation(pr, "uHead"), uOpt = gl.getUniformLocation(pr, "uOpt");

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.7);
    cv.width = Math.max(320, Math.floor(cv.clientWidth * dpr));
    cv.height = Math.max(240, Math.floor(cv.clientHeight * dpr));
    gl.viewport(0, 0, cv.width, cv.height);
  }
  resize(); window.addEventListener("resize", resize);

  function frame(ms) {
    headX += (targetX - headX) * 0.09;
    headY += (targetY - headY) * 0.09;
    gl.uniform2f(uR, cv.width, cv.height);
    gl.uniform1f(uT, ms * 0.001);
    gl.uniform2f(uHead, headX, -headY);
    gl.uniform2f(uOpt, depthGain, fringeGain);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
})();
