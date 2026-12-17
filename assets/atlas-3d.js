(function () {
  "use strict";

  var TAU = Math.PI * 2;
  var reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function shortestAngle(from, to) {
    var delta = (to - from + Math.PI) % TAU;
    if (delta < 0) delta += TAU;
    return delta - Math.PI;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function hexToRgb(hex) {
    var value = String(hex || "#67d5bf").replace("#", "");
    if (value.length === 3) value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    var number = parseInt(value, 16);
    if (!Number.isFinite(number)) return [0.4, 0.84, 0.75];
    return [((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255];
  }

  function latLonToVector(lat, lon, radius) {
    var phi = (lat * Math.PI) / 180;
    var lambda = (lon * Math.PI) / 180;
    return [
      radius * Math.cos(phi) * Math.cos(lambda),
      radius * Math.sin(phi),
      radius * Math.cos(phi) * Math.sin(lambda)
    ];
  }

  function normalize3(v) {
    var length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
  }

  function add3(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }

  function scale3(v, s) {
    return [v[0] * s, v[1] * s, v[2] * s];
  }

  function mat4Perspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) / (near - far); out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) / (near - far); out[15] = 0;
    return out;
  }

  function mat4LookAt(out, eye, center, up) {
    var z = normalize3([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
    var x = normalize3([
      up[1] * z[2] - up[2] * z[1],
      up[2] * z[0] - up[0] * z[2],
      up[0] * z[1] - up[1] * z[0]
    ]);
    var y = [
      z[1] * x[2] - z[2] * x[1],
      z[2] * x[0] - z[0] * x[2],
      z[0] * x[1] - z[1] * x[0]
    ];
    out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
    out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
    out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
    out[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
    out[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
    out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
    out[15] = 1;
    return out;
  }

  function mat4Multiply(out, a, b) {
    for (var column = 0; column < 4; column++) {
      for (var row = 0; row < 4; row++) {
        out[column * 4 + row] =
          a[row] * b[column * 4] +
          a[4 + row] * b[column * 4 + 1] +
          a[8 + row] * b[column * 4 + 2] +
          a[12 + row] * b[column * 4 + 3];
      }
    }
    return out;
  }

  function transform4(m, v) {
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
      m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]
    ];
  }

  function compileShader(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error("3D shader error: " + message);
    }
    return shader;
  }

  function createProgram(gl, vertexSource, fragmentSource) {
    var vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    var fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    var program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error("3D program error: " + gl.getProgramInfoLog(program));
    }
    return program;
  }

  var globeVertexShader = [
    "attribute vec3 aPosition;",
    "attribute vec3 aNormal;",
    "attribute vec2 aUv;",
    "uniform mat4 uViewProj;",
    "varying vec3 vNormal;",
    "varying vec3 vWorld;",
    "varying vec2 vUv;",
    "void main() {",
    "  vNormal = aNormal;",
    "  vWorld = aPosition;",
    "  vUv = aUv;",
    "  gl_Position = uViewProj * vec4(aPosition, 1.0);",
    "}"
  ].join("\n");

  var globeFragmentShader = [
    "precision mediump float;",
    "varying vec3 vNormal;",
    "varying vec3 vWorld;",
    "varying vec2 vUv;",
    "uniform vec3 uCamera;",
    "uniform vec3 uAccent;",
    "uniform vec3 uAccent2;",
    "uniform float uTime;",
    "void main() {",
    "  vec3 normal = normalize(vNormal);",
    "  vec3 viewDir = normalize(uCamera - vWorld);",
    "  float rim = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 2.7);",
    "  float light = clamp(dot(normal, normalize(vec3(-0.35, 0.75, 0.55))), 0.0, 1.0);",
    "  float latLine = smoothstep(0.47, 0.5, abs(fract(vUv.y * 36.0) - 0.5));",
    "  float lonLine = smoothstep(0.47, 0.5, abs(fract(vUv.x * 72.0) - 0.5));",
    "  float grid = max(latLine, lonLine);",
    "  vec2 cell = fract(vUv * vec2(48.0, 24.0)) - 0.5;",
    "  float dotGrid = smoothstep(0.13, 0.0, length(cell));",
    "  vec3 deep = vec3(0.012, 0.042, 0.039);",
    "  vec3 mid = vec3(0.018, 0.115, 0.1);",
    "  vec3 color = mix(deep, mid, pow(light, 1.25) * 0.72 + 0.08);",
    "  color += uAccent * grid * 0.12;",
    "  color += uAccent * dotGrid * (0.09 + light * 0.1);",
    "  color += uAccent2 * rim * 0.55;",
    "  float band = smoothstep(0.0, 0.055, abs(fract(vUv.y * 3.0 + uTime * 0.012) - 0.5));",
    "  color += uAccent * 0.008 * band;",
    "  gl_FragColor = vec4(color, 1.0);",
    "}"
  ].join("\n");

  var atmosphereVertexShader = [
    "attribute vec3 aPosition;",
    "attribute vec3 aNormal;",
    "uniform mat4 uViewProj;",
    "uniform float uScale;",
    "varying vec3 vNormal;",
    "varying vec3 vWorld;",
    "void main() {",
    "  vec3 position = aPosition * uScale;",
    "  vNormal = aNormal;",
    "  vWorld = position;",
    "  gl_Position = uViewProj * vec4(position, 1.0);",
    "}"
  ].join("\n");

  var atmosphereFragmentShader = [
    "precision mediump float;",
    "varying vec3 vNormal;",
    "varying vec3 vWorld;",
    "uniform vec3 uCamera;",
    "uniform vec3 uColor;",
    "void main() {",
    "  vec3 normal = normalize(vNormal);",
    "  vec3 viewDir = normalize(uCamera - vWorld);",
    "  float facing = dot(normal, viewDir);",
    "  if (facing < 0.0) discard;",
    "  float rim = pow(1.0 - clamp(facing, 0.0, 1.0), 3.1);",
    "  gl_FragColor = vec4(uColor, rim * 0.5);",
    "}"
  ].join("\n");

  var pointVertexShader = [
    "attribute vec3 aPosition;",
    "attribute vec4 aColor;",
    "attribute float aSize;",
    "uniform mat4 uViewProj;",
    "uniform float uDpr;",
    "varying vec4 vColor;",
    "void main() {",
    "  vec4 clip = uViewProj * vec4(aPosition, 1.0);",
    "  gl_Position = clip;",
    "  float perspective = clamp(5.0 / max(clip.w, 0.001), 0.48, 2.0);",
    "  gl_PointSize = aSize * uDpr * perspective;",
    "  vColor = aColor;",
    "}"
  ].join("\n");

  var pointFragmentShader = [
    "precision mediump float;",
    "varying vec4 vColor;",
    "void main() {",
    "  float distanceToCenter = length(gl_PointCoord - 0.5);",
    "  float core = smoothstep(0.5, 0.12, distanceToCenter);",
    "  float glow = pow(smoothstep(0.5, 0.0, distanceToCenter), 2.2);",
    "  float alpha = vColor.a * (core * 0.9 + glow * 0.5);",
    "  if (alpha < 0.004) discard;",
    "  gl_FragColor = vec4(vColor.rgb, alpha);",
    "}"
  ].join("\n");

  var lineVertexShader = [
    "attribute vec3 aPosition;",
    "attribute vec4 aColor;",
    "uniform mat4 uViewProj;",
    "varying vec4 vColor;",
    "void main() {",
    "  vColor = aColor;",
    "  gl_Position = uViewProj * vec4(aPosition, 1.0);",
    "}"
  ].join("\n");

  var lineFragmentShader = [
    "precision mediump float;",
    "varying vec4 vColor;",
    "void main() {",
    "  gl_FragColor = vColor;",
    "}"
  ].join("\n");

  function createSphere(latSegments, lonSegments) {
    var positions = [];
    var normals = [];
    var uvs = [];
    var indices = [];
    for (var lat = 0; lat <= latSegments; lat++) {
      var theta = (lat / latSegments) * Math.PI;
      var sinTheta = Math.sin(theta);
      var cosTheta = Math.cos(theta);
      for (var lon = 0; lon <= lonSegments; lon++) {
        var phi = (lon / lonSegments) * TAU;
        var x = sinTheta * Math.cos(phi);
        var y = cosTheta;
        var z = sinTheta * Math.sin(phi);
        positions.push(x, y, z);
        normals.push(x, y, z);
        uvs.push(lon / lonSegments, lat / latSegments);
      }
    }
    for (var row = 0; row < latSegments; row++) {
      for (var col = 0; col < lonSegments; col++) {
        var a = row * (lonSegments + 1) + col;
        var b = a + lonSegments + 1;
        var c = b + 1;
        var d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices)
    };
  }

  function createRing(radius, tiltX, tiltZ, segments, color) {
    var positions = [];
    var colors = [];
    var rgb = hexToRgb(color);
    for (var i = 0; i <= segments; i++) {
      var angle = (i / segments) * TAU;
      var x = Math.cos(angle) * radius;
      var y = 0;
      var z = Math.sin(angle) * radius;
      var cosX = Math.cos(tiltX);
      var sinX = Math.sin(tiltX);
      var y1 = y * cosX - z * sinX;
      var z1 = y * sinX + z * cosX;
      var cosZ = Math.cos(tiltZ);
      var sinZ = Math.sin(tiltZ);
      var x2 = x * cosZ - y1 * sinZ;
      var y2 = x * sinZ + y1 * cosZ;
      positions.push(x2, y2, z1);
      var fade = i === segments ? 0 : 0.2 + 0.13 * Math.sin((i / segments) * TAU);
      colors.push(rgb[0], rgb[1], rgb[2], fade);
    }
    return {
      positions: new Float32Array(positions),
      colors: new Float32Array(colors),
      count: segments + 1
    };
  }

  function createStars(count) {
    var positions = [];
    var colors = [];
    var sizes = [];
    var palette = [
      [0.86, 0.96, 0.92],
      [0.44, 0.91, 0.8],
      [0.95, 0.82, 0.55],
      [0.62, 0.76, 0.9]
    ];
    for (var i = 0; i < count; i++) {
      var u = Math.random() * 2 - 1;
      var theta = Math.random() * TAU;
      var radius = 18 + Math.random() * 22;
      var r = Math.sqrt(1 - u * u);
      positions.push(Math.cos(theta) * r * radius, u * radius, Math.sin(theta) * r * radius);
      var color = palette[i % palette.length];
      var brightness = 0.35 + Math.random() * 0.65;
      colors.push(color[0], color[1], color[2], brightness);
      sizes.push(6 + Math.random() * 13);
    }
    return {
      positions: new Float32Array(positions),
      colors: new Float32Array(colors),
      sizes: new Float32Array(sizes)
    };
  }

  function createGlobe(canvas, options) {
    options = options || {};
    if (!canvas) throw new Error("Atlas3D requires a canvas element.");

    var shell = canvas.closest("[data-globe-shell]") || canvas.parentElement;
    var labels = options.labelContainer || (shell && shell.querySelector("[data-globe-labels]"));
    var status = shell && shell.querySelector("[data-globe-status]");
    var nodes = [];
    var nodeMap = new Map();
    var links = [];
    var linkProgress = new Map();
    var selectedId = null;
    var hoverId = null;
    var labelElements = new Map();
    var paused = Boolean(options.startPaused || (reducedMotionQuery.matches && options.respectReducedMotion !== false));
    var destroyed = false;
    var fallback = false;
    var running = false;
    var visible = true;
    var raf = null;
    var lastFrame = 0;
    var time = 0;
    var width = 1;
    var height = 1;
    var dpr = 1;
    var camera = {
      yaw: typeof options.yaw === "number" ? options.yaw : 0.65,
      pitch: typeof options.pitch === "number" ? options.pitch : 0.2,
      distance: typeof options.distance === "number" ? options.distance : 4.15,
      targetYaw: null,
      targetPitch: null,
      targetDistance: null
    };
    var pointer = {
      down: false,
      id: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: 0
    };
    var projected = [];

    var gl = null;
    try {
      gl = canvas.getContext("webgl", {
        alpha: true,
        antialias: true,
        depth: true,
        premultipliedAlpha: false,
        powerPreference: "high-performance"
      }) || canvas.getContext("experimental-webgl");
    } catch (error) {
      gl = null;
    }

    function announce(message) {
      if (status) status.textContent = message;
    }

    function showFallback(reason) {
      fallback = true;
      if (shell) shell.classList.add("is-fallback");
      var fallbackElement = shell && shell.querySelector("[data-globe-fallback]");
      if (fallbackElement) fallbackElement.hidden = false;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.display = "none";
      if (labels) labels.style.display = "none";
      announce(reason || "The interactive 3D view is unavailable. Use the indicator list below.");
      if (typeof options.onFallback === "function") options.onFallback(reason || "unavailable");
      stop();
    }

    if (!gl) {
      showFallback("This browser could not start WebGL. The accessible indicator list below still works.");
      return createFallbackApi();
    }

    canvas.addEventListener("webglcontextlost", function (event) {
      event.preventDefault();
      showFallback("The 3D graphics context was lost. Use the indicator list below to keep exploring.");
    });

    var programs;
    try {
      programs = {
        globe: createProgram(gl, globeVertexShader, globeFragmentShader),
        atmosphere: createProgram(gl, atmosphereVertexShader, atmosphereFragmentShader),
        point: createProgram(gl, pointVertexShader, pointFragmentShader),
        line: createProgram(gl, lineVertexShader, lineFragmentShader)
      };
    } catch (error) {
      showFallback("The 3D scene could not be initialized. Use the indicator list below.");
      return createFallbackApi();
    }

    var uniforms = {
      globe: {
        viewProj: gl.getUniformLocation(programs.globe, "uViewProj"),
        camera: gl.getUniformLocation(programs.globe, "uCamera"),
        accent: gl.getUniformLocation(programs.globe, "uAccent"),
        accent2: gl.getUniformLocation(programs.globe, "uAccent2"),
        time: gl.getUniformLocation(programs.globe, "uTime")
      },
      atmosphere: {
        viewProj: gl.getUniformLocation(programs.atmosphere, "uViewProj"),
        camera: gl.getUniformLocation(programs.atmosphere, "uCamera"),
        color: gl.getUniformLocation(programs.atmosphere, "uColor"),
        scale: gl.getUniformLocation(programs.atmosphere, "uScale")
      },
      point: {
        viewProj: gl.getUniformLocation(programs.point, "uViewProj"),
        dpr: gl.getUniformLocation(programs.point, "uDpr")
      },
      line: {
        viewProj: gl.getUniformLocation(programs.line, "uViewProj")
      }
    };

    var sphere = createSphere(40, 80);
    var sphereBuffers = {
      position: gl.createBuffer(),
      normal: gl.createBuffer(),
      uv: gl.createBuffer(),
      index: gl.createBuffer()
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.position);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.normal);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.normals, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.uv);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.uvs, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereBuffers.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sphere.indices, gl.STATIC_DRAW);

    var rings = [
      createRing(1.46, 0.42, 0.24, 160, "#67d5bf"),
      createRing(1.7, 1.05, -0.55, 160, "#d8b968"),
      createRing(2.02, 0.18, 0.94, 180, "#6d9c8f")
    ];
    var ringBuffers = rings.map(function (ring) {
      var positionBuffer = gl.createBuffer();
      var colorBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, ring.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, ring.colors, gl.STATIC_DRAW);
      return { position: positionBuffer, color: colorBuffer, count: ring.count };
    });

    var starfield = createStars(typeof options.starCount === "number" ? options.starCount : 620);
    var starPositionBuffer = gl.createBuffer();
    var starColorBuffer = gl.createBuffer();
    var starSizeBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starPositionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, starfield.positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, starColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, starfield.colors, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, starSizeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, starfield.sizes, gl.STATIC_DRAW);

    var dynamicPositionBuffer = gl.createBuffer();
    var dynamicColorBuffer = gl.createBuffer();
    var dynamicSizeBuffer = gl.createBuffer();
    var linePositionBuffer = gl.createBuffer();
    var lineColorBuffer = gl.createBuffer();

    var proj = new Float32Array(16);
    var view = new Float32Array(16);
    var viewProj = new Float32Array(16);

    function nodeVector(node) {
      if (Array.isArray(node.vector)) return node.vector;
      return latLonToVector(
        typeof node.lat === "number" ? node.lat : 0,
        typeof node.lon === "number" ? node.lon : 0,
        typeof node.radius === "number" ? node.radius : 1.32
      );
    }

    function normalizeNode(node, index) {
      var vector = nodeVector(node);
      var color = node.color || (index % 2 ? "#67d5bf" : "#d8b968");
      return {
        id: node.id || "node-" + index,
        label: node.label || "Signal",
        value: node.value || "",
        description: node.description || "",
        href: node.href || "",
        color: color,
        rgb: hexToRgb(color),
        vector: vector,
        lat: node.lat,
        lon: node.lon,
        radius: node.radius,
        size: typeof node.size === "number" ? node.size : 17,
        showLabel: node.showLabel !== false,
        interactive: node.interactive !== false,
        active: node.active !== false,
        locked: Boolean(node.locked),
        data: node.data || null
      };
    }

    function setNodes(nextNodes) {
      nodes = (nextNodes || []).map(normalizeNode);
      nodeMap = new Map(nodes.map(function (node) { return [node.id, node]; }));
      if (labels) {
        labelElements.forEach(function (element) { element.remove(); });
        labelElements.clear();
        nodes.forEach(function (node) {
          var element = document.createElement("span");
          element.className = "atl3d-label";
          element.style.setProperty("--atl3d-node-color", node.color);
          var title = document.createElement("strong");
          title.textContent = node.label;
          element.append(title);
          if (node.value) {
            var value = document.createElement("small");
            value.textContent = node.value;
            element.append(value);
          }
          labels.append(element);
          labelElements.set(node.id, element);
        });
      }
      if (selectedId && !nodeMap.has(selectedId)) selectedId = null;
      render();
    }

    function setLinks(nextLinks) {
      var now = performance.now();
      var next = [];
      (nextLinks || []).forEach(function (link) {
        var from = Array.isArray(link) ? link[0] : link.from;
        var to = Array.isArray(link) ? link[1] : link.to;
        if (!nodeMap.has(from) || !nodeMap.has(to)) return;
        var key = from + "::" + to;
        next.push({ from: from, to: to, key: key });
        if (!linkProgress.has(key)) linkProgress.set(key, now);
      });
      var keep = new Set(next.map(function (link) { return link.key; }));
      linkProgress.forEach(function (_value, key) {
        if (!keep.has(key)) linkProgress.delete(key);
      });
      links = next;
      if (!paused) start();
      else render();
    }

    function getNode(id) {
      return nodeMap.get(id) || null;
    }

    function setSelected(id) {
      selectedId = id && nodeMap.has(id) ? id : null;
      if (!paused) start();
      else render();
    }

    function focusNode(id) {
      var node = getNode(id);
      if (!node) return false;
      var direction = normalize3(node.vector);
      camera.targetYaw = Math.atan2(direction[0], direction[2]);
      camera.targetPitch = clamp(Math.asin(clamp(direction[1], -1, 1)), -1.05, 1.05);
      camera.targetDistance = Math.min(camera.distance, 3.7);
      selectedId = id;
      if (reducedMotionQuery.matches) {
        camera.yaw = camera.targetYaw;
        camera.pitch = camera.targetPitch;
        camera.distance = camera.targetDistance;
        camera.targetYaw = null;
        camera.targetPitch = null;
        camera.targetDistance = null;
        render();
      } else if (!paused) {
        start();
      }
      return true;
    }

    function resetView() {
      camera.targetYaw = typeof options.yaw === "number" ? options.yaw : 0.65;
      camera.targetPitch = typeof options.pitch === "number" ? options.pitch : 0.2;
      camera.targetDistance = typeof options.distance === "number" ? options.distance : 4.15;
      if (reducedMotionQuery.matches) {
        camera.yaw = camera.targetYaw;
        camera.pitch = camera.targetPitch;
        camera.distance = camera.targetDistance;
        camera.targetYaw = null;
        camera.targetPitch = null;
        camera.targetDistance = null;
      }
      if (!paused) start();
      else render();
    }

    function zoom(factor) {
      camera.distance = clamp(camera.distance * factor, 2.55, 6.4);
      camera.targetDistance = null;
      if (paused) render();
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      var pixelWidth = Math.round(width * dpr);
      var pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      gl.viewport(0, 0, pixelWidth, pixelHeight);
    }

    function cameraEye() {
      var cosPitch = Math.cos(camera.pitch);
      return [
        camera.distance * cosPitch * Math.sin(camera.yaw),
        camera.distance * Math.sin(camera.pitch),
        camera.distance * cosPitch * Math.cos(camera.yaw)
      ];
    }

    function bindPointAttributes(positionBuffer, colorBuffer, sizeBuffer) {
      var position = gl.getAttribLocation(programs.point, "aPosition");
      var color = gl.getAttribLocation(programs.point, "aColor");
      var size = gl.getAttribLocation(programs.point, "aSize");
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.enableVertexAttribArray(color);
      gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
      gl.enableVertexAttribArray(size);
      gl.vertexAttribPointer(size, 1, gl.FLOAT, false, 0, 0);
    }

    function bindLineAttributes(positionBuffer, colorBuffer) {
      var position = gl.getAttribLocation(programs.line, "aPosition");
      var color = gl.getAttribLocation(programs.line, "aColor");
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.enableVertexAttribArray(color);
      gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 0, 0);
    }

    function uploadDynamicPoints(positions, colors, sizes) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicPositionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicColorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicSizeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sizes), gl.DYNAMIC_DRAW);
      return positions.length / 3;
    }

    function drawStars() {
      gl.useProgram(programs.point);
      gl.uniformMatrix4fv(uniforms.point.viewProj, false, viewProj);
      gl.uniform1f(uniforms.point.dpr, dpr);
      bindPointAttributes(starPositionBuffer, starColorBuffer, starSizeBuffer);
      gl.drawArrays(gl.POINTS, 0, starfield.positions.length / 3);
    }

    function drawRings() {
      gl.useProgram(programs.line);
      gl.uniformMatrix4fv(uniforms.line.viewProj, false, viewProj);
      ringBuffers.forEach(function (ring) {
        bindLineAttributes(ring.position, ring.color);
        gl.drawArrays(gl.LINE_STRIP, 0, ring.count);
      });
    }

    function drawGlobe() {
      gl.useProgram(programs.globe);
      gl.uniformMatrix4fv(uniforms.globe.viewProj, false, viewProj);
      gl.uniform3fv(uniforms.globe.camera, new Float32Array(cameraEye()));
      gl.uniform3fv(uniforms.globe.accent, new Float32Array([0.404, 0.835, 0.749]));
      gl.uniform3fv(uniforms.globe.accent2, new Float32Array([0.25, 0.72, 0.72]));
      gl.uniform1f(uniforms.globe.time, time);
      var position = gl.getAttribLocation(programs.globe, "aPosition");
      var normal = gl.getAttribLocation(programs.globe, "aNormal");
      var uv = gl.getAttribLocation(programs.globe, "aUv");
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.position);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.normal);
      gl.enableVertexAttribArray(normal);
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.uv);
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereBuffers.index);
      gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);
    }

    function drawAtmosphere() {
      gl.useProgram(programs.atmosphere);
      gl.uniformMatrix4fv(uniforms.atmosphere.viewProj, false, viewProj);
      gl.uniform3fv(uniforms.atmosphere.camera, new Float32Array(cameraEye()));
      gl.uniform3fv(uniforms.atmosphere.color, new Float32Array([0.32, 0.85, 0.8]));
      gl.uniform1f(uniforms.atmosphere.scale, 1.065);
      var position = gl.getAttribLocation(programs.atmosphere, "aPosition");
      var normal = gl.getAttribLocation(programs.atmosphere, "aNormal");
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.position);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffers.normal);
      gl.enableVertexAttribArray(normal);
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereBuffers.index);
      gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);
    }

    function buildLinks(now, eye) {
      if (!links.length) return { lineCount: 0, pointCount: 0 };
      var linePositions = [];
      var lineColors = [];
      var pointPositions = [];
      var pointColors = [];
      var pointSizes = [];
      for (var i = 0; i < links.length; i++) {
        var link = links[i];
        var from = nodeMap.get(link.from);
        var to = nodeMap.get(link.to);
        if (!from || !to) continue;
        var progress = clamp((now - (linkProgress.get(link.key) || now)) / 700, 0, 1);
        if (progress <= 0) continue;
        var eased = easeOutCubic(progress);
        var a = from.vector;
        var b = to.vector;
        var sum = add3(a, b);
        var midpoint = normalize3(sum);
        var radius = Math.max(Math.hypot(a[0], a[1], a[2]), Math.hypot(b[0], b[1], b[2]));
        midpoint = scale3(midpoint, radius * 1.16 + 0.18);
        var samples = 38;
        var previous = null;
        for (var sample = 0; sample <= samples; sample++) {
          var t = sample / samples;
          var inverse = 1 - t;
          var point = [
            inverse * inverse * a[0] + 2 * inverse * t * midpoint[0] + t * t * b[0],
            inverse * inverse * a[1] + 2 * inverse * t * midpoint[1] + t * t * b[1],
            inverse * inverse * a[2] + 2 * inverse * t * midpoint[2] + t * t * b[2]
          ];
          var color = [
            lerp(from.rgb[0], to.rgb[0], t),
            lerp(from.rgb[1], to.rgb[1], t),
            lerp(from.rgb[2], to.rgb[2], t)
          ];
          var pulse = Math.max(0, Math.sin(t * Math.PI * 4 - time * 1.8 + i));
          var alpha = (0.12 + pulse * 0.2) * eased;
          if (previous) {
            linePositions.push(previous[0], previous[1], previous[2], point[0], point[1], point[2]);
            lineColors.push(
              color[0], color[1], color[2], alpha * 0.5,
              color[0], color[1], color[2], alpha * 0.5
            );
          }
          if (sample % 3 === 0) {
            pointPositions.push(point[0], point[1], point[2]);
            pointColors.push(color[0], color[1], color[2], alpha * 0.75);
            pointSizes.push(1.8 + pulse * 2.4);
          }
          previous = point;
        }
        var travel = (time * 0.19 + i * 0.17) % 1;
        var travelT = Math.min(1, travel / Math.max(eased, 0.001));
        if (travelT <= 1) {
          var inv = 1 - travelT;
          var pulsePoint = [
            inv * inv * a[0] + 2 * inv * travelT * midpoint[0] + travelT * travelT * b[0],
            inv * inv * a[1] + 2 * inv * travelT * midpoint[1] + travelT * travelT * b[1],
            inv * inv * a[2] + 2 * inv * travelT * midpoint[2] + travelT * travelT * b[2]
          ];
          pointPositions.push(pulsePoint[0], pulsePoint[1], pulsePoint[2]);
          pointColors.push(1, 0.92, 0.62, 0.7 * eased);
          pointSizes.push(9);
        }
      }
      if (linePositions.length) {
        gl.bindBuffer(gl.ARRAY_BUFFER, linePositionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(linePositions), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, lineColorBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineColors), gl.DYNAMIC_DRAW);
      }
      return {
        lineCount: linePositions.length / 3,
        pointPositions: pointPositions,
        pointColors: pointColors,
        pointSizes: pointSizes
      };
    }

    function drawNetwork(now, eye) {
      var network = buildLinks(now, eye);
      if (network.lineCount) {
        gl.useProgram(programs.line);
        gl.uniformMatrix4fv(uniforms.line.viewProj, false, viewProj);
        bindLineAttributes(linePositionBuffer, lineColorBuffer);
        gl.drawArrays(gl.LINES, 0, network.lineCount);
      }
      var positions = [];
      var colors = [];
      var sizes = [];
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        if (node.interactive === false && !node.active) continue;
        var direction = normalize3(node.vector);
        var facing = direction[0] * eye[0] + direction[1] * eye[1] + direction[2] * eye[2];
        var nearSide = facing > 0;
        var depthFade = nearSide ? 1 : 0.2;
        var selected = node.id === selectedId;
        var hovered = node.id === hoverId;
        var alpha = node.locked ? 0.2 : node.active ? 0.88 : 0.4;
        alpha *= depthFade;
        if (selected) alpha = 0.98;
        if (hovered) alpha = Math.min(1, alpha + 0.18);
        var size = node.size * (selected ? 1.35 : hovered ? 1.18 : 1);
        if (node.locked) size *= 0.65;
        var rgb = node.locked ? [0.38, 0.5, 0.48] : node.rgb;
        positions.push(node.vector[0], node.vector[1], node.vector[2]);
        colors.push(rgb[0], rgb[1], rgb[2], alpha);
        sizes.push(size);
        if (selected || hovered) {
          positions.push(node.vector[0], node.vector[1], node.vector[2]);
          colors.push(1, 0.92, 0.63, selected ? 0.36 : 0.22);
          sizes.push(size * 2.8);
        }
      }
      if (network.pointPositions && network.pointPositions.length) {
        positions.push.apply(positions, network.pointPositions);
        colors.push.apply(colors, network.pointColors);
        sizes.push.apply(sizes, network.pointSizes);
      }
      if (!positions.length) return;
      gl.useProgram(programs.point);
      gl.uniformMatrix4fv(uniforms.point.viewProj, false, viewProj);
      gl.uniform1f(uniforms.point.dpr, dpr);
      uploadDynamicPoints(positions, colors, sizes);
      bindPointAttributes(dynamicPositionBuffer, dynamicColorBuffer, dynamicSizeBuffer);
      gl.drawArrays(gl.POINTS, 0, positions.length / 3);
    }

    function updateLabels(eye) {
      if (!labels) return;
      projected = [];
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var clip = transform4(viewProj, node.vector);
        if (clip[3] <= 0) {
          var hidden = labelElements.get(node.id);
          if (hidden) hidden.style.opacity = "0";
          continue;
        }
        var ndcX = clip[0] / clip[3];
        var ndcY = clip[1] / clip[3];
        var x = (ndcX * 0.5 + 0.5) * width;
        var y = (1 - (ndcY * 0.5 + 0.5)) * height;
        var direction = normalize3(node.vector);
        var facing = direction[0] * eye[0] + direction[1] * eye[1] + direction[2] * eye[2];
        var nearSide = facing > 0;
        projected.push({
          id: node.id,
          x: x,
          y: y,
          nearSide: nearSide,
          node: node
        });
        var element = labelElements.get(node.id);
        if (!element) continue;
        var show = node.showLabel && node.active && !node.locked;
        if (node.id === selectedId || node.id === hoverId) show = true;
        if (show) {
          var labelWidth = element.offsetWidth || 112;
          var labelHeight = element.offsetHeight || 36;
          x = Math.max(8 + labelWidth / 2, Math.min(width - 8 - labelWidth / 2, x));
          var labelY = y;
          var aboveTop = y - labelHeight * 1.35;
          if (aboveTop < 46) {
            labelY = Math.min(height - 8 - labelHeight, y + labelHeight * 0.5);
            element.style.transform = "translate3d(" + x + "px," + labelY + "px,0) translate(-50%, 0)";
          } else {
            element.style.transform = "translate3d(" + x + "px," + labelY + "px,0) translate(-50%, -135%)";
          }
        }
        element.style.opacity = show ? String(nearSide ? 0.98 : 0.25) : "0";
        element.classList.toggle("is-selected", node.id === selectedId);
        element.classList.toggle("is-behind", !nearSide);
      }
    }

    function render() {
      if (fallback || destroyed) return;
      resize();
      time = performance.now() / 1000;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var aspect = width / height;
      mat4Perspective(proj, (38 * Math.PI) / 180, aspect, 0.1, 100);
      var eye = cameraEye();
      mat4LookAt(view, eye, [0, 0, 0], [0, 1, 0]);
      mat4Multiply(viewProj, proj, view);

      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      drawStars();
      drawRings();

      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      drawGlobe();

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      drawAtmosphere();
      drawNetwork(performance.now(), eye);
      updateLabels(eye);
      if (typeof options.onFrame === "function") {
        options.onFrame(projected.slice(), { paused: paused, yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance });
      }
    }

    function step(now) {
      raf = null;
      if (destroyed || fallback) return;
      var delta = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
      lastFrame = now;
      if (!paused) {
        if (camera.targetYaw !== null) {
          var yawEase = 1 - Math.exp(-delta * 4.2);
          camera.yaw += shortestAngle(camera.yaw, camera.targetYaw) * yawEase;
          camera.pitch = lerp(camera.pitch, camera.targetPitch, 1 - Math.exp(-delta * 4.2));
          if (camera.targetDistance !== null) {
            camera.distance = lerp(camera.distance, camera.targetDistance, 1 - Math.exp(-delta * 3.4));
          }
          if (Math.abs(shortestAngle(camera.yaw, camera.targetYaw)) < 0.006) {
            camera.yaw = camera.targetYaw;
            camera.pitch = camera.targetPitch;
            camera.distance = camera.targetDistance ?? camera.distance;
            camera.targetYaw = null;
            camera.targetPitch = null;
            camera.targetDistance = null;
          }
        } else if (options.autoRotate !== false && !reducedMotionQuery.matches) {
          camera.yaw += delta * (typeof options.autoRotateSpeed === "number" ? options.autoRotateSpeed : 0.055);
        }
      }
      render();
      if (!paused && visible) raf = requestAnimationFrame(step);
    }

    function start() {
      if (destroyed || fallback || paused || !visible || raf !== null) return;
      running = true;
      lastFrame = 0;
      raf = requestAnimationFrame(step);
    }

    function stop() {
      running = false;
      if (raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    }

    function setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused) {
        stop();
        render();
      } else {
        start();
      }
      return paused;
    }

    function pointerPosition(event) {
      var rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function hitTest(x, y) {
      var best = null;
      var bestDistance = 26;
      for (var i = 0; i < projected.length; i++) {
        var entry = projected[i];
        if (!entry.node.interactive) continue;
        var distance = Math.hypot(entry.x - x, entry.y - y);
        if (entry.nearSide) distance *= 0.82;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = entry.node;
        }
      }
      return best;
    }

    function handlePointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      pointer.down = true;
      pointer.id = event.pointerId;
      var position = pointerPosition(event);
      pointer.startX = pointer.lastX = position.x;
      pointer.startY = pointer.lastY = position.y;
      pointer.moved = 0;
      camera.targetYaw = null;
      camera.targetPitch = null;
      canvas.classList.add("is-dragging");
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === "mouse") event.preventDefault();
    }

    function handlePointerMove(event) {
      var position = pointerPosition(event);
      if (pointer.down && pointer.id === event.pointerId) {
        var deltaX = position.x - pointer.lastX;
        var deltaY = position.y - pointer.lastY;
        pointer.lastX = position.x;
        pointer.lastY = position.y;
        pointer.moved += Math.abs(deltaX) + Math.abs(deltaY);
        camera.yaw -= deltaX * 0.006;
        camera.pitch = clamp(camera.pitch + deltaY * 0.005, -1.15, 1.15);
        if (pointer.moved > 3 && paused) render();
      } else {
        var hit = hitTest(position.x, position.y);
        hoverId = hit ? hit.id : null;
        canvas.style.cursor = hit ? "pointer" : "grab";
        if (paused) render();
      }
    }

    function handlePointerUp(event) {
      if (!pointer.down || pointer.id !== event.pointerId) return;
      pointer.down = false;
      canvas.classList.remove("is-dragging");
      if (canvas.releasePointerCapture && canvas.hasPointerCapture && canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      if (pointer.moved < 6) {
        var position = pointerPosition(event);
        var hit = hitTest(position.x, position.y);
        if (hit) {
          selectedId = hit.id;
          if (typeof options.onSelect === "function") options.onSelect(hit, nodes.indexOf(hit));
          if (paused) render();
        }
      }
    }

    function handlePointerCancel() {
      pointer.down = false;
      canvas.classList.remove("is-dragging");
    }

    function handleWheel(event) {
      var isIntentional = event.ctrlKey || event.metaKey || document.activeElement === canvas;
      if (!isIntentional) return;
      event.preventDefault();
      zoom(event.deltaY > 0 ? 1.08 : 0.92);
    }

    function handleKeyDown(event) {
      var key = event.key;
      if (key === "ArrowLeft") {
        event.preventDefault();
        camera.yaw += 0.12;
        camera.targetYaw = null;
      } else if (key === "ArrowRight") {
        event.preventDefault();
        camera.yaw -= 0.12;
        camera.targetYaw = null;
      } else if (key === "ArrowUp") {
        event.preventDefault();
        camera.pitch = clamp(camera.pitch + 0.08, -1.15, 1.15);
        camera.targetPitch = null;
      } else if (key === "ArrowDown") {
        event.preventDefault();
        camera.pitch = clamp(camera.pitch - 0.08, -1.15, 1.15);
        camera.targetPitch = null;
      } else if (key === "+" || key === "=") {
        event.preventDefault();
        zoom(0.9);
      } else if (key === "-" || key === "_") {
        event.preventDefault();
        zoom(1.1);
      } else if (key === "Home") {
        event.preventDefault();
        resetView();
      } else if (key === " " || key === "p") {
        event.preventDefault();
        setPaused(!paused);
        if (shell) shell.dispatchEvent(new CustomEvent("atl3d:pausechange", { detail: { paused: paused }, bubbles: true }));
      }
      if (paused) render();
    }

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointercancel", handlePointerCancel);
    canvas.addEventListener("pointerleave", function () {
      if (!pointer.down) {
        hoverId = null;
        canvas.style.cursor = "grab";
        if (paused) render();
      }
    });
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    canvas.addEventListener("keydown", handleKeyDown);

    var resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(function () {
        if (paused) render();
      });
      resizeObserver.observe(canvas);
    }

    var intersectionObserver = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(function (entries) {
        visible = entries.some(function (entry) { return entry.isIntersecting; });
        if (visible) start();
        else stop();
      }, { threshold: 0.01 });
      intersectionObserver.observe(canvas);
    }

    function handleVisibilityChange() {
      if (document.hidden) stop();
      else if (visible && !paused) start();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    function handleReducedMotionChange(event) {
      if (event.matches && options.respectReducedMotion !== false) {
        setPaused(true);
        if (shell) shell.dispatchEvent(new CustomEvent("atl3d:pausechange", { detail: { paused: true }, bubbles: true }));
      }
    }
    if (reducedMotionQuery.addEventListener) reducedMotionQuery.addEventListener("change", handleReducedMotionChange);

    function createFallbackApi() {
      return {
        element: canvas,
        setPaused: function (value) { paused = Boolean(value); return paused; },
        isPaused: function () { return paused; },
        setNodes: function () {},
        setLinks: function () {},
        setSelected: function () {},
        select: function () {},
        focus: function () { return false; },
        resetView: function () {},
        zoom: function () {},
        getDebugState: function () { return { mode: "fallback", paused: paused, nodeCount: nodes.length, linkCount: links.length }; },
        destroy: function () { destroyed = true; }
      };
    }

    function destroy() {
      destroyed = true;
      stop();
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (reducedMotionQuery.removeEventListener) reducedMotionQuery.removeEventListener("change", handleReducedMotionChange);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerCancel);
      canvas.removeEventListener("wheel", handleWheel);
      canvas.removeEventListener("keydown", handleKeyDown);
      if (labels) {
        labelElements.forEach(function (element) { element.remove(); });
        labelElements.clear();
      }
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    }

    var api = {
      element: canvas,
      setNodes: setNodes,
      setLinks: setLinks,
      setSelected: setSelected,
      select: setSelected,
      focus: focusNode,
      resetView: resetView,
      zoom: zoom,
      setPaused: setPaused,
      isPaused: function () { return paused; },
      getDebugState: function () {
        return {
          mode: fallback ? "fallback" : "webgl",
          paused: paused,
          visible: visible,
          nodeCount: nodes.length,
          linkCount: links.length,
          selectedId: selectedId,
          yaw: camera.yaw,
          pitch: camera.pitch,
          distance: camera.distance
        };
      },
      destroy: destroy
    };

    setNodes(options.nodes || []);
    setLinks(options.links || []);
    canvas.style.cursor = "grab";
    resize();
    render();
    if (!paused) start();
    if (typeof options.onReady === "function") options.onReady(api);
    return api;
  }

  window.Atlas3D = {
    createGlobe: createGlobe,
    version: "1.0.0"
  };
})();
