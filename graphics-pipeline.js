export function createCinematicGraphics(THREE, renderer, scene, camera) {
  const state = {
    weather: 0,
    frame: 0,
    postFrames: 0,
    quality: 'medium',
    reflectionFrames: 0,
    reflectionDirty: false,
    width: 1,
    height: 1,
    density: 0.16,
    beams: [],
    fogLayers: [],
    puddleMaterial: null,
    renderStats: { calls: 0, triangles: 0, points: 0 }
  };

  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false
  });
  sceneTarget.texture.generateMipmaps = false;

  const reflectionTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false
  });
  reflectionTarget.texture.generateMipmaps = false;

  const mirrorCamera = camera.clone();
  const mirrorDirection = new THREE.Vector3();
  const mirrorLookAt = new THREE.Vector3();
  const reflectionMatrix = new THREE.Matrix4();
  const biasMatrix = new THREE.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1
  );

  const puddleMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uReflection: { value: reflectionTarget.texture },
      uReflectionMatrix: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uWetness: { value: 0 }
    },
    vertexShader: `
      uniform mat4 uReflectionMatrix;
      varying vec4 vReflectionCoord;
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        vReflectionCoord = uReflectionMatrix * worldPosition;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uReflection;
      uniform float uTime;
      uniform float uWetness;
      varying vec4 vReflectionCoord;
      varying vec3 vWorldPosition;
      void main() {
        vec2 uv = vReflectionCoord.xy / max(vReflectionCoord.w, 0.0001);
        uv += vec2(sin(uv.y * 74.0 + uTime * 1.8), cos(uv.x * 61.0 + uTime)) * 0.0015;
        vec3 reflected = texture2D(uReflection, uv).rgb;
        float edge = smoothstep(0.0, 0.09, uv.x) * (1.0 - smoothstep(0.91, 1.0, uv.x));
        edge *= smoothstep(0.0, 0.08, uv.y) * (1.0 - smoothstep(0.92, 1.0, uv.y));
        float ripple = 0.025 * sin(length(vWorldPosition.xz) * 18.0 - uTime * 2.4);
        vec3 waterTint = vec3(0.035, 0.075, 0.085);
        vec3 color = mix(waterTint, reflected + ripple, 0.78);
        gl_FragColor = vec4(color, (0.58 + edge * 0.25) * uWetness);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });

  const postMaterial = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: sceneTarget.texture },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uBloomStrength: { value: 0.42 },
      uContrast: { value: 1.055 },
      uSaturation: { value: 1.07 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uBloomStrength;
      uniform float uContrast;
      uniform float uSaturation;
      varying vec2 vUv;
      vec3 bright(vec3 c) { return max(c - vec3(0.72), vec3(0.0)); }
      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        vec3 bloom = bright(base) * 0.20;
        bloom += bright(texture2D(tDiffuse, vUv + vec2(px.x, 0.0) * 2.0).rgb) * 0.10;
        bloom += bright(texture2D(tDiffuse, vUv - vec2(px.x, 0.0) * 2.0).rgb) * 0.10;
        bloom += bright(texture2D(tDiffuse, vUv + vec2(0.0, px.y) * 2.0).rgb) * 0.10;
        bloom += bright(texture2D(tDiffuse, vUv - vec2(0.0, px.y) * 2.0).rgb) * 0.10;
        bloom += bright(texture2D(tDiffuse, vUv + px * 3.0).rgb) * 0.075;
        bloom += bright(texture2D(tDiffuse, vUv - px * 3.0).rgb) * 0.075;
        bloom += bright(texture2D(tDiffuse, vUv + vec2(px.x, -px.y) * 3.0).rgb) * 0.075;
        bloom += bright(texture2D(tDiffuse, vUv + vec2(-px.x, px.y) * 3.0).rgb) * 0.075;
        vec3 color = base + bloom * uBloomStrength;
        float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(vec3(luminance), color, uSaturation);
        color = (color - 0.5) * uContrast + 0.5;
        color *= vec3(1.018, 1.004, 0.982);
        float vignette = 1.0 - smoothstep(0.22, 0.92, length((vUv - 0.5) * vec2(1.0, 0.82)));
        color *= mix(0.91, 1.0, vignette);
        float grain = fract(sin(dot(vUv * uResolution + uTime, vec2(12.9898, 78.233))) * 43758.5453);
        color += (grain - 0.5) * 0.008;
        gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
  postScene.add(postQuad);

  const fogColors = [0x9bb9a6, 0xa7b9a4, 0xc1b3a0, 0xb87869, 0x6b879a, 0x8aa9bd];
  function makeFogLayer(z, opacity) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDensity: { value: opacity },
        uDepth: { value: Math.abs(z) },
        uColor: { value: new THREE.Color(0x9bb9a6) }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDensity;
        uniform float uDepth;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float wave = sin(vUv.x * 17.0 + uTime * 0.12) * 0.08
                     + sin(vUv.x * 31.0 - uTime * 0.08) * 0.035;
          float band = exp(-pow((vUv.y - 0.48 - wave) * 3.0, 2.0));
          float wisps = 0.72 + 0.28 * sin(vUv.x * 38.0 + uTime * 0.2);
          float depthBlend = smoothstep(12.0, 92.0, uDepth);
          float heightFade = 1.0 - smoothstep(0.68, 1.0, vUv.y);
          float alpha = band * wisps * heightFade * mix(0.18, 1.0, depthBlend) * uDensity * 0.22;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 10), material);
    mesh.position.set(0, 3.25, z);
    mesh.renderOrder = 2;
    scene.add(mesh);
    state.fogLayers.push(mesh);
  }
  makeFogLayer(-22, 0.9);
  makeFogLayer(-49, 0.72);
  makeFogLayer(-76, 0.56);

  function createVolumetricBeam(parent, x, y, z, color = 0xffd69a) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uIntensity: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float edge = pow(max(0.0, 1.0 - abs(vUv.x - 0.5) * 2.0), 2.0);
          float falloff = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
          float alpha = edge * falloff * uIntensity * 0.18;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.2, 18, 1, true), material);
    beam.position.set(x, y - 2.55, z);
    beam.renderOrder = 3;
    parent.add(beam);
    state.beams.push(beam);
    return beam;
  }

  function createPuddleMaterial() {
    state.puddleMaterial = puddleMaterial;
    return puddleMaterial;
  }

  function setWeather(weather) {
    const wasWet = state.weather === 5;
    state.weather = Math.max(0, Math.min(5, Number(weather) || 0));
    const wet = state.weather === 5;
    if (wet && !wasWet) state.reflectionDirty = true;
    if (!wet) state.reflectionDirty = false;
    if (wet !== wasWet) resize();
    const color = new THREE.Color(fogColors[state.weather]);
    for (const layer of state.fogLayers) {
      layer.material.uniforms.uColor.value.copy(color);
      layer.material.uniforms.uDensity.value = wet ? 1.25 : state.weather >= 3 ? 0.72 : 0.38;
    }
    for (const beam of state.beams) {
      beam.visible = state.weather >= 3;
      beam.material.uniforms.uIntensity.value = state.weather >= 3 ? (wet ? 0.95 : 0.68) : 0;
    }
    if (state.puddleMaterial) state.puddleMaterial.uniforms.uWetness.value = wet ? 1 : 0;
  }

  function setQuality(preset) {
    state.quality = ['low', 'medium', 'high'].includes(preset) ? preset : 'medium';
    // Keep the existing single-pass bright-neighbour bloom, but scale its
    // strength with the user's graphics preset rather than charging every tier
    // the same post-process cost.
    postMaterial.uniforms.uBloomStrength.value =
      state.quality === 'low' ? 0.14 : state.quality === 'high' ? 0.46 : 0.32;
    resize();
  }

  function resize() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    state.width = Math.max(1, size.x);
    state.height = Math.max(1, size.y);
    const baseScale = state.quality === 'low' ? 0.50 : state.quality === 'high' ? 0.74 : 0.66;
    const qualityScale = state.weather === 5 ? baseScale * 0.84 : baseScale;
    const width = Math.max(1, Math.floor(state.width * qualityScale));
    const height = Math.max(1, Math.floor(state.height * qualityScale));
    sceneTarget.setSize(width, height);
    reflectionTarget.setSize(Math.max(1, Math.floor(width * 0.52)), Math.max(1, Math.floor(height * 0.52)));
    postMaterial.uniforms.uResolution.value.set(width, height);
  }

  function updateReflectionCamera() {
    camera.updateMatrixWorld(true);
    mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
    camera.getWorldDirection(mirrorDirection);
    mirrorDirection.y *= -1;
    mirrorLookAt.copy(mirrorCamera.position).addScaledVector(mirrorDirection, 24);
    mirrorCamera.up.set(0, -1, 0);
    mirrorCamera.lookAt(mirrorLookAt);
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrorCamera.updateMatrixWorld(true);
    reflectionMatrix.copy(biasMatrix).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
    puddleMaterial.uniforms.uReflectionMatrix.value.copy(reflectionMatrix);
  }

  function render({ wet = false, elapsed = 0, reflectionObjects = [] } = {}) {
    state.frame++;
    state.renderStats = { calls: 0, triangles: 0, points: 0 };
    const captureRenderStats = () => { const stats = renderer.info.render; state.renderStats.calls += stats.calls; state.renderStats.triangles += stats.triangles; state.renderStats.points += stats.points; };
    const oldTarget = renderer.getRenderTarget();
    const wasVisible = reflectionObjects.map(object => object.visible);
    puddleMaterial.uniforms.uTime.value = elapsed;
    postMaterial.uniforms.uTime.value = elapsed;
    for (const layer of state.fogLayers) layer.material.uniforms.uTime.value = elapsed;

    try {
      if (wet && (state.reflectionDirty || state.frame % 3 === 0)) {
        updateReflectionCamera();
        for (const object of reflectionObjects) object.visible = false;
        renderer.setRenderTarget(reflectionTarget);
        renderer.clear();
        renderer.render(scene, mirrorCamera);
        captureRenderStats();
        state.reflectionFrames++;
        state.reflectionDirty = false;
      }

      renderer.setRenderTarget(sceneTarget);
      renderer.clear();
      renderer.render(scene, camera);
      captureRenderStats();
      renderer.setRenderTarget(oldTarget);
      renderer.render(postScene, postCamera);
      captureRenderStats();
      state.postFrames++;
    } finally {
      // Reflection-only meshes and the caller's render target must never leak
      // into later frames, even if a WebGL render pass throws.
      for (let i = 0; i < reflectionObjects.length; i++) {
        if (reflectionObjects[i]) reflectionObjects[i].visible = wasVisible[i];
      }
      renderer.setRenderTarget(oldTarget);
    }
  }

  function getDiagnostics() {
    return {
      ready: true,
      quality: state.quality,
      bloomStrength: postMaterial.uniforms.uBloomStrength.value,
      bloomEnabled: true,
      colorGradeEnabled: true,
      fogEnabled: true,
      reflectionEnabled: true,
      postFrames: state.postFrames,
      reflectionFrames: state.reflectionFrames,
      reflectionPending: state.reflectionDirty,
      fogLayers: state.fogLayers.length,
      fogDepths: state.fogLayers.map(layer => layer.material.uniforms.uDepth.value),
      volumetricBeams: state.beams.length,
      weather: state.weather,
      renderWidth: state.width,
      renderHeight: state.height,
      sceneTargetWidth: sceneTarget.width,
      sceneTargetHeight: sceneTarget.height,
      reflectionTargetWidth: reflectionTarget.width,
      reflectionTargetHeight: reflectionTarget.height,
      drawCalls: state.renderStats.calls,
      triangles: state.renderStats.triangles,
      points: state.renderStats.points,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    };
  }

  function dispose() {
    sceneTarget.dispose();
    reflectionTarget.dispose();
    puddleMaterial.dispose();
    postMaterial.dispose();
    postQuad.geometry.dispose();
    for (const layer of state.fogLayers) {
      scene.remove(layer);
      layer.geometry.dispose();
      layer.material.dispose();
    }
    for (const beam of state.beams) {
      beam.parent?.remove(beam);
      beam.geometry.dispose();
      beam.material.dispose();
    }
  }

  resize();
  return {
    createPuddleMaterial,
    setQuality,
    createVolumetricBeam,
    setWeather,
    resize,
    render,
    getDiagnostics,
    dispose
  };
}
